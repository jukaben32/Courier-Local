import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  LECTURA_DESCONOCIDA,
  LecturaIA,
  MODELO_OPENROUTER,
  MODELO_RESPALDO,
  contextoDelMensaje,
  iaRespaldoActiva,
  instruccionesRespaldo,
  interpretarSalida,
} from "./ia-respaldo-logica";
import { horaLocalRD } from "./mensajes";
import { configHorasDesdeEntorno } from "./proveedor";

/** Con OPENROUTER_API_KEY se llega a Claude a través de OpenRouter; si no, directo con ANTHROPIC_API_KEY. */
function conexion() {
  const opciones = { timeout: 15_000, maxRetries: 1 };
  const openrouter = process.env.OPENROUTER_API_KEY?.trim();
  return openrouter
    ? { client: new Anthropic({ ...opciones, baseURL: "https://openrouter.ai/api", authToken: openrouter, apiKey: null }), model: MODELO_OPENROUTER }
    : { client: new Anthropic(opciones), model: MODELO_RESPALDO };
}

/** Pregunta a Claude qué quiso decir el cliente. Lanza si la llamada falla. */
export async function preguntarALaIA(mensaje: string, programado: string | null, horaActual: string = horaLocalRD()): Promise<LecturaIA> {
  const { client, model } = conexion();
  const respuesta = await client.messages.parse({
    model,
    max_tokens: 500,
    thinking: { type: "disabled" }, // clasificar no necesita razonar: más rápido y más barato
    system: instruccionesRespaldo(configHorasDesdeEntorno(process.env)),
    messages: [{ role: "user", content: contextoDelMensaje(horaActual, programado, mensaje) }],
    output_config: { effort: "low", format: zodOutputFormat(LecturaIA) },
  });
  return interpretarSalida(respuesta.parsed_output);
}

/**
 * Para los mensajes que las reglas no entienden. Con la IA apagada o si falla devuelve "otra"
 * y el sistema sigue como siempre.
 */
export async function leerConIA(mensaje: string, programado: string | null): Promise<LecturaIA> {
  if (!iaRespaldoActiva()) return LECTURA_DESCONOCIDA;
  try {
    return await preguntarALaIA(mensaje, programado);
  } catch (error) {
    // Se registra sin datos del cliente
    console.error("Respaldo IA falló:", error instanceof Error ? error.message : "desconocido");
    return LECTURA_DESCONOCIDA;
  }
}
