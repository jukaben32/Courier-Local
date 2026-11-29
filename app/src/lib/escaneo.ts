export type ResultadoEscaneo = "ok" | "duplicado" | "desconocido" | "cerrado";

/** Lo que escribe el lector puede traer espacios, saltos de línea o minúsculas. */
export function normalizarCodigo(crudo: string): string {
  return crudo.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export interface PaqueteEscaneable {
  estado: string;
  repartidor_asignado_id: string | null;
  escaneado_en: string | null;
}

/** Estados en los que todavía tiene sentido entregar el paquete a un repartidor. */
const ESTADOS_ESCANEABLES = ["recibido", "notificado", "confirmado", "en_ruta", "intento_fallido"];

/**
 * "duplicado": ya se escaneó para ese mismo repartidor y el cliente ya fue avisado. Si quedó sin
 * avisar (estado "recibido"), escanearlo otra vez reintenta el aviso.
 */
export function clasificarEscaneo(paquete: PaqueteEscaneable | null, repartidorId: string): ResultadoEscaneo {
  if (!paquete) return "desconocido";
  if (!ESTADOS_ESCANEABLES.includes(paquete.estado)) return "cerrado";
  if (paquete.escaneado_en && paquete.repartidor_asignado_id === repartidorId && paquete.estado !== "recibido") return "duplicado";
  return "ok";
}

/** Hay que avisar el CAMBIO si el cliente ya recibió el número de otro repartidor. */
export function esCambioDeRepartidor(paquete: PaqueteEscaneable, repartidorId: string): boolean {
  return paquete.estado !== "recibido" && paquete.repartidor_asignado_id !== null && paquete.repartidor_asignado_id !== repartidorId;
}
