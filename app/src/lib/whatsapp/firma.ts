import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifica la cabecera `X-Hub-Signature-256` de Meta ("sha256=<firma>"): HMAC-SHA256 del cuerpo
 * crudo con la clave secreta de la app. El cuerpo debe ser exactamente el que llegó.
 */
export function firmaMetaValida(cuerpoCrudo: string, cabecera: string | null, secreto: string): boolean {
  if (!cabecera || !secreto) return false;
  const esperada = Buffer.from("sha256=" + createHmac("sha256", secreto).update(cuerpoCrudo).digest("hex"));
  const recibida = Buffer.from(cabecera);
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}
