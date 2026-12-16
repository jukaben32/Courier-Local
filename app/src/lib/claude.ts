import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Una sola forma de llegar a Claude para todo el programa (mensajes, cédulas y etiquetas):
// con OPENROUTER_API_KEY se va por OpenRouter; si no, directo con ANTHROPIC_API_KEY.

export function hayClaveClaude(entorno: Record<string, string | undefined> = process.env): boolean {
  return Boolean(entorno.OPENROUTER_API_KEY?.trim() || entorno.ANTHROPIC_API_KEY?.trim());
}

/** Nombre del modelo en OpenRouter: "claude-haiku-5-5" -> "anthropic/claude-haiku-5.5". */
export function modeloEnOpenRouter(modelo: string): string {
  return `anthropic/${modelo.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
}

/**
 * Cliente, nombre de modelo y ajustes extra para una llamada. `privado` (fotos de cédulas y etiquetas)
 * pide a OpenRouter usar solo proveedores que no guardan ni entrenan con los datos.
 */
export function conexionClaude(modelo: string, opciones: { timeout?: number; privado?: boolean } = {}) {
  const comunes = { timeout: opciones.timeout ?? 60_000, maxRetries: 1 };
  const openrouter = process.env.OPENROUTER_API_KEY?.trim();
  if (!openrouter) return { client: new Anthropic(comunes), model: modelo, extra: {} };
  return {
    client: new Anthropic({ ...comunes, baseURL: "https://openrouter.ai/api", authToken: openrouter, apiKey: null }),
    model: modeloEnOpenRouter(modelo),
    // Ajuste propio de OpenRouter: se envía junto con la petición
    extra: opciones.privado ? { provider: { data_collection: "deny" } } : {},
  };
}
