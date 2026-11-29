import "server-only";
import type { PaqueteLista } from "./listaRepartidor";
import type { createClient } from "./supabase/server";
import { etiquetaRango, horaDeColumna } from "./whatsapp/horas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const ESTADOS = ["recibido", "notificado", "confirmado", "en_ruta", "intento_fallido"];

interface Fila {
  numero_guia: string;
  nombre_etiqueta: string;
  estado: string;
  repartidor_asignado_id: string;
  direccion_entrega_texto: string | null;
  hora_preferida: string | null;
  hora_hasta: string | null;
  destinatarios: { telefono: string | null; direccion_texto: string | null } | null;
  sectores: { nombre: string } | null;
}

/** Paquetes pendientes de cada repartidor pedido, listos para la lista del día. */
export async function cargarListasRepartidores(supabase: Supabase, repartidorIds: string[]): Promise<Map<string, PaqueteLista[]>> {
  const listas = new Map<string, PaqueteLista[]>();
  if (repartidorIds.length === 0) return listas;
  const { data } = await supabase
    .from("paquetes")
    .select("numero_guia, nombre_etiqueta, estado, repartidor_asignado_id, direccion_entrega_texto, hora_preferida, hora_hasta, destinatarios(telefono, direccion_texto), sectores(nombre)")
    .in("repartidor_asignado_id", repartidorIds)
    .in("estado", ESTADOS)
    .limit(3000);
  for (const f of (data ?? []) as unknown as Fila[]) {
    const desde = horaDeColumna(f.hora_preferida);
    const paquete: PaqueteLista = {
      numero_guia: f.numero_guia,
      nombre_etiqueta: f.nombre_etiqueta,
      estado: f.estado,
      telefono: f.destinatarios?.telefono ?? null,
      sector: f.sectores?.nombre ?? null,
      direccion: f.direccion_entrega_texto ?? f.destinatarios?.direccion_texto ?? null,
      hora: desde !== null ? etiquetaRango(desde, horaDeColumna(f.hora_hasta) ?? desde + 1) : null,
    };
    listas.set(f.repartidor_asignado_id, [...(listas.get(f.repartidor_asignado_id) ?? []), paquete]);
  }
  return listas;
}
