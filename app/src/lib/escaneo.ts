export type ResultadoEscaneo = "ok" | "sin_repartidor" | "duplicado" | "desconocido" | "cerrado";

/** Lo que escribe el lector puede traer espacios, saltos de línea o minúsculas. */
export function normalizarCodigo(crudo: string): string {
  return crudo.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export interface PaqueteEscaneable {
  estado: string;
  repartidor_asignado_id: string | null;
  escaneado_en: string | null;
}

/** Estados en los que todavía tiene sentido escanear el paquete. */
const ESTADOS_ESCANEABLES = ["recibido", "notificado", "confirmado", "en_ruta", "intento_fallido"];

/** El repartidor de este escaneo: el que se eligió arriba o, si no, el que el paquete ya tiene (lista de Silpopack o sector). */
export function repartidorDelEscaneo(paquete: PaqueteEscaneable, elegidoId: string): string | null {
  return elegidoId || paquete.repartidor_asignado_id;
}

/**
 * "duplicado": ya se escaneó para ese mismo repartidor y el cliente ya fue avisado. Si quedó sin avisar
 * (estado "recibido"), escanearlo otra vez lo deja pasar (y avisa si el interruptor está encendido).
 * "sin_repartidor": ni lo trae el paquete ni se eligió uno.
 */
export function clasificarEscaneo(paquete: PaqueteEscaneable | null, elegidoId: string): ResultadoEscaneo {
  if (!paquete) return "desconocido";
  if (!ESTADOS_ESCANEABLES.includes(paquete.estado)) return "cerrado";
  const repartidor = repartidorDelEscaneo(paquete, elegidoId);
  if (!repartidor) return "sin_repartidor";
  if (paquete.escaneado_en && paquete.repartidor_asignado_id === repartidor && paquete.estado !== "recibido") return "duplicado";
  return "ok";
}

/** Hay que avisar el CAMBIO si el cliente ya recibió el número de otro repartidor. */
export function esCambioDeRepartidor(paquete: PaqueteEscaneable, repartidorId: string): boolean {
  return paquete.estado !== "recibido" && paquete.repartidor_asignado_id !== null && paquete.repartidor_asignado_id !== repartidorId;
}

/** ¿Hay que mandar un aviso? Solo si nunca se avisó (recibido) o si el cliente tiene el número de otro repartidor. */
export function hayQueAvisar(paquete: PaqueteEscaneable, repartidorId: string): boolean {
  return paquete.estado === "recibido" || esCambioDeRepartidor(paquete, repartidorId);
}
