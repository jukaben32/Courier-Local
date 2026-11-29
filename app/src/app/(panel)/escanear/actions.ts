"use server";

import { revalidatePath } from "next/cache";
import { clasificarEscaneo, esCambioDeRepartidor, normalizarCodigo, type ResultadoEscaneo } from "@/lib/escaneo";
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
  /** Qué pasó con el WhatsApp al cliente. */
  aviso?: { enviado: boolean; texto: string };
  /** Hora (RD) a la que ya se había escaneado, si es duplicado. */
  horaPrevia?: string;
  error?: string;
}

const horaRD = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-DO", { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit", hour12: true });

export async function escanearGuia(codigoCrudo: string, repartidorId: string): Promise<RespuestaEscaneo> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { resultado: "error", guia: "", error: "No tienes permiso para recibir paquetes." };

  const guia = normalizarCodigo(codigoCrudo);
  if (guia.length < 6) return { resultado: "error", guia, error: "No se leyó bien el código. Escanea otra vez." };

  const supabase = await createClient();
  const [{ data: repartidor }, { data, error }] = await Promise.all([
    supabase.from("repartidores").select("id, nombre").eq("id", repartidorId).eq("activo", true).maybeSingle(),
    supabase
      .from("paquetes")
      .select("id, estado, nombre_etiqueta, destinatario_id, repartidor_asignado_id, escaneado_en, sectores(nombre)")
      .eq("numero_guia", guia)
      .order("fecha_recibido", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (error) return { resultado: "error", guia, error: "No se pudo consultar. Intenta de nuevo." };
  if (!repartidor) return { resultado: "error", guia, error: "Elige primero el repartidor." };

  const paquete = data as unknown as {
    id: string;
    estado: string;
    nombre_etiqueta: string;
    destinatario_id: string;
    repartidor_asignado_id: string | null;
    escaneado_en: string | null;
    sectores: { nombre: string } | null;
  } | null;

  const resultado = clasificarEscaneo(paquete, repartidor.id);
  if (!paquete) return { resultado, guia };

  const base: RespuestaEscaneo = {
    resultado,
    guia,
    nombre: paquete.nombre_etiqueta,
    sector: paquete.sectores?.nombre ?? "Sin sector",
    repartidor: repartidor.nombre,
    horaPrevia: paquete.escaneado_en ? horaRD(paquete.escaneado_en) : undefined,
  };
  if (resultado !== "ok") return base;

  const cambio = esCambioDeRepartidor(paquete, repartidor.id);
  const { error: errorMarca } = await supabase
    .from("paquetes")
    .update({
      repartidor_asignado_id: repartidor.id,
      escaneado_en: new Date().toISOString(),
      escaneado_por: (await supabase.auth.getUser()).data.user?.id ?? null,
    })
    .eq("id", paquete.id);
  if (errorMarca) return { resultado: "error", guia, error: "No se pudo marcar el paquete. Intenta de nuevo." };
  revalidatePath("/escanear");

  // Un aviso por cliente: si otro paquete suyo ya se avisó con este mismo repartidor, no se le repite
  const admin = createAdminClient();
  const { count: yaAvisado } = await admin
    .from("paquetes")
    .select("id", { count: "exact", head: true })
    .eq("destinatario_id", paquete.destinatario_id)
    .eq("repartidor_asignado_id", repartidor.id)
    .in("estado", ["notificado", "confirmado", "en_ruta"])
    .not("escaneado_en", "is", null)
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
