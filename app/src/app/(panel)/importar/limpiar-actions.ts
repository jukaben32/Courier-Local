"use server";

import { revalidatePath } from "next/cache";
import { diaDeRD } from "@/lib/periodoPago";
import { obtenerUsuarioActual } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";

export interface EstadoLimpieza {
  mensaje?: string;
  error?: string;
}

const LOTE = 150;
const trozos = <T,>(lista: T[]): T[][] => Array.from({ length: Math.ceil(lista.length / LOTE) }, (_, i) => lista.slice(i * LOTE, (i + 1) * LOTE));

/**
 * "Empezar de cero": borra los paquetes del día y sus mensajes. Primero guarda una copia (queda en el
 * depósito privado de los listados). NO toca listas importadas, clientes, repartidores, sectores ni usuarios,
 * y conserva los paquetes con entregas o excepciones registradas (de ahí sale lo que se paga a los repartidores).
 */
export async function limpiarDia(): Promise<EstadoLimpieza> {
  const usuario = await obtenerUsuarioActual();
  if (usuario?.rol !== "dueno") return { error: "Solo el dueño puede limpiar." };

  const admin = createAdminClient();
  const { data: paquetes, error } = await admin.from("paquetes").select("*").limit(5000);
  if (error) return { error: "No se pudo leer los paquetes. No se borró nada." };
  if (!paquetes || paquetes.length === 0) return { mensaje: "No hay paquetes que limpiar." };

  const ids = paquetes.map((p) => p.id as string);
  const mensajes: Record<string, unknown>[] = [];
  for (const parte of trozos(ids)) {
    const { data } = await admin.from("mensajes_whatsapp").select("*").in("paquete_id", parte);
    mensajes.push(...(data ?? []));
  }

  // Sin copia no se borra nada
  const ahora = new Date();
  const hora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santo_Domingo", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(ahora)
    .replace(":", "");
  const ruta = `respaldos/${diaDeRD(ahora)}-${hora}-paquetes.json`;
  const { error: errorCopia } = await admin.storage
    .from("listados")
    .upload(ruta, new Blob([JSON.stringify({ guardado: ahora.toISOString(), paquetes, mensajes })], { type: "application/json" }), {
      contentType: "application/json",
      upsert: true,
    });
  if (errorCopia) return { error: "No se pudo guardar la copia de seguridad. No se borró nada." };

  // Con entregas o excepciones registradas no se tocan: de ahí salen los pagos
  const protegidos = new Set<string>();
  for (const parte of trozos(ids)) {
    const [{ data: entregas }, { data: excepciones }] = await Promise.all([
      admin.from("entregas").select("paquete_id").in("paquete_id", parte),
      admin.from("solicitudes_excepcion").select("paquete_id").in("paquete_id", parte),
    ]);
    for (const f of [...(entregas ?? []), ...(excepciones ?? [])]) protegidos.add(f.paquete_id as string);
  }
  const borrables = ids.filter((id) => !protegidos.has(id));
  if (borrables.length === 0) return { mensaje: `Los ${protegidos.size} paquetes tienen entregas registradas y se conservaron.` };

  const telefonos = new Set<string>();
  for (const parte of trozos(borrables)) {
    const { data: destinatarios } = await admin.from("paquetes").select("destinatarios(telefono)").in("id", parte);
    for (const d of (destinatarios ?? []) as unknown as { destinatarios: { telefono: string } | null }[]) {
      if (d.destinatarios?.telefono) telefonos.add(d.destinatarios.telefono);
    }
    // Quien respondió "NO" sigue sin recibir mensajes: esa fila se conserva, suelta del paquete
    await admin.from("mensajes_whatsapp").update({ paquete_id: null }).in("paquete_id", parte).eq("direccion", "entrante").eq("contenido", "NO");
    const { error: e1 } = await admin.from("mensajes_whatsapp").delete().in("paquete_id", parte);
    const { error: e2 } = await admin.from("listado_filas").update({ paquete_id: null }).in("paquete_id", parte);
    const { error: e3 } = await admin.from("paquetes").delete().in("id", parte);
    if (e1 || e2 || e3) return { error: "Se detuvo a la mitad. Tu copia está guardada; avísame para revisarlo." };
  }
  for (const parte of trozos([...telefonos])) await admin.from("menus_whatsapp").delete().in("telefono", parte);

  revalidatePath("/importar");
  revalidatePath("/reparto");
  revalidatePath("/paquetes");
  const aparte = protegidos.size > 0 ? ` ${protegidos.size} con entregas registradas se conservaron.` : "";
  return { mensaje: `Listo: se borraron ${borrables.length} paquetes (copia guardada).${aparte} Ya puedes importar el listado de hoy.` };
}
