// Configuración del WhatsApp: API oficial de Meta (Cloud API), sin intermediarios.

import { configHorasDesdeEntorno } from "./horas";

type Entorno = Record<string, string | undefined>;

export interface ConfigMeta {
  token: string;
  /** Id del número del negocio en Meta (no es el número de teléfono). */
  phoneNumberId: string;
}

export const VERSION_GRAPH = "v27.0";

/** null si falta alguna variable: entonces queda en modo simulado y no sale ningún mensaje. */
export function configMeta(env: Entorno = process.env): ConfigMeta | null {
  const token = env.META_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.META_PHONE_NUMBER_ID?.trim();
  return token && phoneNumberId ? { token, phoneNumberId } : null;
}

export { configHorasDesdeEntorno };

function numero(valor: string | undefined, porDefecto: number): number {
  const n = Number(valor);
  return valor?.trim() && Number.isFinite(n) && n >= 0 ? n : porDefecto;
}

/** Reglas de envío: variables ENVIO_* (ver .env.local.ejemplo). */
export interface ConfigRitmo {
  horaDesde: number;
  horaHasta: number;
  /** Clientes a los que se les puede escribir primero en 24 h (límite de Meta). 0 = sin tope. */
  topeDiario: number;
}

export function ritmoDesdeEntorno(env: Entorno = process.env): ConfigRitmo {
  return {
    horaDesde: numero(env.ENVIO_HORA_DESDE, 8),
    horaHasta: numero(env.ENVIO_HORA_HASTA, 19),
    topeDiario: numero(env.ENVIO_TOPE_DIARIO, 250),
  };
}
