"use server";

import { revalidatePath } from "next/cache";
import { clasificarEscaneo, esCambioDeRepartidor, hayQueAvisar, normalizarCodigo, repartidorDelEscaneo, type ResultadoEscaneo } from "@/lib/escaneo";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { avisarPaquete } from "@/lib/whatsapp/enviarAvisos";

export interface RespuestaEscaneo {
  resultado: ResultadoEscaneo | "error";
  guia: string;
  nombre?: string;
  sector?: string;
  repartidor?: string;
  /** Qué pasó con el WhatsApp al cliente (solo si el interruptor "Avisar al escanear" está en SÍ). */
  aviso?: { enviado: boolean; texto: string };
  /** Hora (RD) a la que ya se había escaneado, si es duplicado. */
  horaPrevia?: string;
  error?: string;
}

const horaRD = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-DO", { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit", hour12: true });

/**
 * Escanea un paquete. El repartidor es el que se eligió arriba o, si no se eligió, el que el paquete ya tiene
 * (por la lista de Silpopack o por sector). Si `avisar` es true, el cliente recibe su aviso de WhatsApp al momento.
 */
export async function escanearGuia(codigoCrudo: string, repartidorElegidoId: string, avisar: boolean): Promise<RespuestaEscaneo> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { resultado: "error", guia: "", error: "No tienes permiso para escanear." };

  const guia = normalizarCodigo(codigoCrudo);
  if (guia.length < 6) return { resultado: "error", guia, error: "No se leyó bien el código. Escanea otra vez." };

  const supabase = await createClient();
  const [{ data: elegido }, { data, error }, { data: activos }] = await Promise.all([
    repartidorElegidoId
      ? supabase.from("repartidores").select("id, nombre").eq("id", repartidorElegidoId).eq("activo", true).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("paquetes")
      .select("id, estado, nombre_etiqueta, destinatario_id, repartidor_asignado_id, escaneado_en, sectores(nombre), repartidores:repartidor_asignado_id(nombre, activo)")
      .eq("numero_guia", guia)
      .order("fecha_recibido", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("repartidores").select("id").eq("activo", true),
  ]);
  if (error) return { resultado: "error", guia, error: "No se pudo consultar. Intenta de nuevo." };
  if (repartidorElegidoId && !elegido) return { resultado: "error", guia, error: "Ese repartidor ya no está activo. Elige otro." };

  const paquete = data as unknown as {
    id: string;
    estado: string;
    nombre_etiqueta: string;
    destinatario_id: string;
    repartidor_asignado_id: string | null;
    escaneado_en: string | null;
    sectores: { nombre: string } | null;
    repartidores: { nombre: string; activo: boolean } | null;
  } | null;

  // Un repartidor dado de baja cuenta como "sin repartidor": hay que elegir otro
  const activo = new Set((activos ?? []).map((r: { id: string }) => r.id));
  const escaneable = paquete && paquete.repartidor_asignado_id && !activo.has(paquete.repartidor_asignado_id) ? { ...paquete, repartidor_asignado_id: null } : paquete;

  const resultado = clasificarEscaneo(escaneable, repartidorElegidoId);
  if (!paquete || !escaneable) return { resultado, guia };

  const repartidorId = repartidorDelEscaneo(escaneable, repartidorElegidoId);
  const nombreRepartidor = elegido?.nombre ?? (escaneable.repartidor_asignado_id ? paquete.repartidores?.nombre : undefined);
  const base: RespuestaEscaneo = {
    resultado,
    guia,
    nombre: paquete.nombre_etiqueta,
    sector: paquete.sectores?.nombre ?? "Sin sector",
    repartidor: nombreRepartidor,
    horaPrevia: paquete.escaneado_en ? horaRD(paquete.escaneado_en) : undefined,
  };
  if (resultado !== "ok" || !repartidorId) return base;

  const cambio = esCambioDeRepartidor(escaneable, repartidorId);
  const { error: errorMarca } = await supabase
    .from("paquetes")
    .update({
      repartidor_asignado_id: repartidorId,
      escaneado_en: new Date().toISOString(),
      escaneado_por: (await supabase.auth.getUser()).data.user?.id ?? null,
    })
    .eq("id", paquete.id);
  if (errorMarca) return { resultado: "error", guia, error: "No se pudo marcar el paquete. Intenta de nuevo." };
  revalidatePath("/escanear");
  revalidatePath("/reparto");

  if (!avisar) return base;
  if (!hayQueAvisar(escaneable, repartidorId)) return { ...base, aviso: { enviado: true, texto: "Ya estaba avisado" } };

  // Un aviso por cliente: si otro paquete suyo ya se avisó con este mismo repartidor, no se le repite
  const admin = createAdminClient();
  const { count: yaAvisado } = await admin
    .from("paquetes")
    .select("id", { count: "exact", head: true })
    .eq("destinatario_id", paquete.destinatario_id)
    .eq("repartidor_asignado_id", repartidorId)
    .in("estado", ["notificado", "confirmado", "en_ruta"])
    .neq("id", paquete.id);
  if (yaAvisado) {
    await admin.from("paquetes").update({ estado: "notificado" }).eq("id", paquete.id).eq("estado", "recibido");
    return { ...base, aviso: { enviado: true, texto: "Ya estaba avisado por otro paquete suyo" } };
  }

  const envio = await avisarPaquete(paquete.id, cambio);
  return {
    ...base,
    aviso:
      envio.enviados > 0
        ? { enviado: true, texto: cambio ? "Se le avisó el cambio de repartidor" : "Aviso enviado" }
        : { enviado: false, texto: envio.motivo ?? "No se pudo enviar el aviso" },
  };
}
