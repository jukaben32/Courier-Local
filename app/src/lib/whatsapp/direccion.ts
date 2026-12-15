import { normalizar } from "./rango";

// Palabras que delatan una dirección o una referencia de cómo llegar
const PISTAS =
  /\b(calle|avenida|av|frente|esquina|residencial(?:es)?|edificios?|apto|apartamentos?|sector|barrio|detras|entrando|urbanizacion|carretera|km|colmado|iglesia|escuela|colegio|callejon|manzana|torres?|ferreteria|farmacia|supermercado|gasolinera|parque|cancha|porton|verja|al lado|cerca de|club|country|ensanche|reparto|batey|paraje|colina|proyecto|bloque|piso)\b|\b(?:casa|numero|nro|no)\s*#?\s*\d|#\s*\d|\bcasa\s+(?:de\s+)?color\b|\bcasa\s+(?:azul|verde|blanca|amarilla|rosada|gris|naranja|roja)\b/;
// Con una de estas basta aunque sea corto: "Urbanización Mallén", "Colina #1"
const PISTAS_FUERTES = /\b(calle|avenida|urbanizacion|residencial|edificio|torre|manzana|colina|apartamentos?|ensanche|reparto|batey|paraje|club)\b|#\s*\d/;
const HORA = /\b(\d{1,2}\s*(am|pm)|\d{1,2}:\d{2}|a las|entre las|cualquier hora)\b/;

/** ¿Lo escrito parece una dirección con la que el repartidor pueda llegar? (no una hora, un saludo ni un "ok") */
export function pareceDireccion(texto: string): boolean {
  const t = normalizar(texto);
  const palabras = t.split(/\s+/).filter(Boolean).length;
  return (palabras >= 4 && PISTAS.test(t)) || (palabras >= 2 && PISTAS_FUERTES.test(t));
}

const PALABRA_ACUSE =
  "(?:(?:muchas |mil |muy )?gracias|ok(?:ay|ey|i|is)?|okey|vale|listo|dale|perfecto|bien|bueno|buenas|entendido|de acuerdo|esta bien|excelente|genial|gracias a ti|dios (?:le |te )?bendiga|bendiciones|igual(?:mente)?|amen|si|claro|correcto)";
const ACUSES = new RegExp("^" + PALABRA_ACUSE + "(?:\\s+" + PALABRA_ACUSE + ")*$");
// "Ok gracias, ya le escribí al número", "ya se la envié": ya se comunicó, no hace falta responder
const YA_SE_COMUNICO = /^(?:\w+\s+){0,3}(?:ya\s+)?(?:le|se la|se lo|la|lo)?\s*(?:escribi|envie|mande|llame|comunique)\b/;

/** "ok", "gracias", "perfecto", "👍🏾"…: un acuse de recibo, que no necesita respuesta. */
export function esAcuse(texto: string): boolean {
  const t = normalizar(texto)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Solo emojis ("👍🏾", "🙏") también es un acuse
  if (!t) return /\p{Extended_Pictographic}/u.test(texto);
  return ACUSES.test(t) || YA_SE_COMUNICO.test(t);
}

/** ¿El texto, además de la dirección, trae una hora explícita? Entonces también se interpreta como hora. */
export function traeHoraExplicita(texto: string): boolean {
  return HORA.test(normalizar(texto));
}
