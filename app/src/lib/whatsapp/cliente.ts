import "server-only";
import { randomUUID } from "node:crypto";
import { enviarMensajes, type MensajeSaliente, type ResultadoEnvio } from "./envio";
import { configMeta } from "./proveedor";

/**
 * Modo simulado: no sale ningún mensaje real. Se activa solo mientras falten META_ACCESS_TOKEN y
 * META_PHONE_NUMBER_ID; el Simulador sirve para probar el flujo.
 */
export function whatsappSimulado(): boolean {
  return configMeta() === null;
}

/** Envía por Meta (o simula el envío). El resultado va en el mismo orden que los mensajes. */
export async function enviarPorWhatsApp(mensajes: MensajeSaliente[]): Promise<ResultadoEnvio[]> {
  if (mensajes.length === 0) return [];
  const config = configMeta();
  if (!config) return mensajes.map(() => ({ ok: true, id: `sim-${randomUUID()}` }));
  return enviarMensajes(mensajes, config);
}
