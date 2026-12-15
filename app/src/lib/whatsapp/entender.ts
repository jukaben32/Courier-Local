// Cosas que escriben los clientes y que no son una hora: saludos, preguntas, respuestas automáticas
// de otros negocios y enlaces de Google Maps. Funciones puras, sin base de datos.

import { leerCoordenadas } from "@/lib/coordenadas";
import type { Punto } from "@/lib/ruta";

const SALUDO =
  /^[^\p{L}\p{N}]*(?:(?:hola+|holi|buenas+|buenos|buen|tardes|noches|d[ií]as?|saludos|klk|qu[eé] tal|hey|dios|te|le|bendiga|bendiciones|m[aá]s|c[oó]mo|est[aá]s?|est[aá]n|eata|qu[eé] hubo|se[nñ]or(?:a|ita)?|amigo|amiga|joven|mi (?:amor|hermano|hermana))(?:[^\p{L}\p{N}]+|$))+/iu;

/**
 * Separa el saludo del resto: "Hola buenas tardes, estoy disponible" -> resto "estoy disponible".
 * `soloSaludo` es true si no escribió nada más ("Hola", "Buenas tardes 🙏", "Hola cómo estás").
 */
export function separarSaludo(texto: string): { soloSaludo: boolean; resto: string } {
  const coincidencia = texto.match(SALUDO);
  if (!coincidencia) return { soloSaludo: false, resto: texto.trim() };
  const resto = texto.slice(coincidencia[0].length).trim();
  // Que haya un saludo de verdad (no solo "te" o "mas")
  const conSaludo = /hola|buen|tardes|noches|d[ií]a|saludos|klk|qu[eé] tal|hey|bendig|c[oó]mo/i.test(coincidencia[0]);
  if (!conSaludo) return { soloSaludo: false, resto: texto.trim() };
  return { soloSaludo: !/[\p{L}\p{N}]/u.test(resto), resto };
}

const AUTOMATICA =
  /gracias por (?:comunicarte|comunicarse|contactar|contactarnos|escribir|escribirnos)|te responderemos|le responderemos|responderemos (?:lo antes|en breve)|en breve (?:te|le) (?:atenderemos|responderemos)|mensaje autom[aá]tico|horario de atenci[oó]n|no estamos disponibles en este momento/i;

/** Respuesta automática de un negocio de WhatsApp Business: no se le contesta nunca (evita conversaciones entre dos robots). */
export function esRespuestaAutomatica(texto: string): boolean {
  return AUTOMATICA.test(texto);
}

const INICIO_PREGUNTA =
  /^[^\p{L}\p{N}]*(?:qu[eé]|d[oó]nde|por d[oó]nde|a qu[eé] hora|en qu[eé]|cu[aá]l|cu[aá]nto|hay que|hay q|tengo que|ser[aá] que|me pueden decir|me puede decir)(?![\p{L}\p{N}])/iu;
const RECLAMO =
  /no me (?:ha|han) (?:escrito|llamado|contactado|llegado)|nadie me (?:respondi[oó]|contest[oó]|ha (?:respondido|contestado))|me qued[eé] esperando|qu[eé] pas[oó]/i;

/** Una pregunta o un reclamo: lo atiende su repartidor (no se le vuelve a pedir la hora). */
export function esPregunta(texto: string): boolean {
  return texto.includes("?") || texto.includes("¿") || INICIO_PREGUNTA.test(texto) || RECLAMO.test(texto);
}

const ENLACE_MAPA = /(?:maps\.google\.|google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i;

/**
 * Enlace de Google Maps pegado como texto. Si trae las coordenadas, es la ubicación exacta;
 * si es un enlace corto (no las trae), se guarda tal cual como dirección para que el repartidor lo abra.
 */
export function enlaceDeMapa(texto: string): { punto: Punto } | { enlace: string } | null {
  if (!ENLACE_MAPA.test(texto)) return null;
  const punto = leerCoordenadas(texto);
  return punto ? { punto } : { enlace: texto.trim() };
}
