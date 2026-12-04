import "server-only";
import { PLANTILLAS } from "./plantillas";
import { configMeta, VERSION_GRAPH } from "./proveedor";

/** Estado de cada plantilla en Meta ("APPROVED", "PENDING", "REJECTED"…). */
export type EstadosPlantillas = Map<string, string>;

/**
 * Pregunta a Meta en qué va la revisión de las plantillas. null = modo de prueba (sin claves) o
 * Meta no respondió: en ese caso no se frena nada y el envío dirá su propio error.
 */
export async function estadosPlantillas(): Promise<EstadosPlantillas | null> {
  const config = configMeta();
  const waba = process.env.META_WABA_ID?.trim();
  if (!config || !waba) return null;
  try {
    const respuesta = await fetch(`https://graph.facebook.com/${VERSION_GRAPH}/${waba}/message_templates?fields=name,status&limit=100`, {
      headers: { Authorization: `Bearer ${config.token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!respuesta.ok) return null;
    const datos = (await respuesta.json()) as { data?: { name?: string; status?: string }[] };
    return new Map((datos.data ?? []).filter((p) => p.name).map((p) => [p.name!, p.status ?? "?"]));
  } catch {
    return null;
  }
}

const TEXTO_ESTADO: Record<string, string> = {
  PENDING: "en revisión",
  REJECTED: "rechazado",
  PAUSED: "pausado",
  DISABLED: "desactivado",
};

/** null si la plantilla está aprobada (o no se pudo saber); si no, la explicación para la pantalla. */
export function motivoNoAprobada(estados: EstadosPlantillas | null, nombre: string): string | null {
  if (!estados) return null;
  const estado = estados.get(nombre);
  if (estado === "APPROVED") return null;
  return estado
    ? `Meta todavía no aprueba el mensaje "${nombre}" (${TEXTO_ESTADO[estado] ?? estado.toLowerCase()}). No se envió nada.`
    : `El mensaje "${nombre}" no está creado en Meta. No se envió nada.`;
}

/** El aviso que toca mandar: el nuevo ("llama a tu repartidor") en cuanto Meta lo aprueba; mientras tanto, el de antes. */
export function plantillaDeAviso(estados: EstadosPlantillas | null): string {
  return estados?.get(PLANTILLAS.avisoLlamar.nombre) === "APPROVED" ? PLANTILLAS.avisoLlamar.nombre : PLANTILLAS.avisoLlegada.nombre;
}
