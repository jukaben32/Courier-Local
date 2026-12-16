// Lee el rango de horas que el cliente escribe para recibir su paquete: "entre 2 y 4 de la tarde",
// "de 10 a 11", "a las 4", "por la tarde", "mañana en la mañana", "cualquier hora".
// Función pura (recibe la hora actual) para poder probarla sin reloj.

import { CONFIG_HORAS, interpretarHora, type ConfigHoras } from "./horas";
import { horaLocalRD } from "./mensajes";

export interface RangoHoras {
  /** Hora de inicio (24 h). */
  desde: number;
  /** Hora de fin (24 h). */
  hasta: number;
  /** "manana" si lo pidió así o si lo que pidió ya pasó hoy. */
  dia: "hoy" | "manana";
}

export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(\d{1,2})\s*[./]\s*(1[0-2]|[1-9])\b(?!\s*[./]?\d)/g, "$1 a $2")
    .replace(/\./g, "")
    .replace(/[–—_]/g, "-")
    // Habla dominicana: se comen letras ("toy en casa", "a la do", "depue de la sei", "pa la tre")
    .replace(/\btoy\b/g, "estoy")
    .replace(/\btamo\b/g, "estamos")
    .replace(/\bta\b/g, "esta")
    .replace(/\bpa\b/g, "para")
    .replace(/\bdepue\b/g, "despues")
    .replace(/\b(la|las|de|entre|y|a) do\b/g, "$1 2")
    .replace(/\b(la|las|de|entre|y|a) tre\b/g, "$1 3")
    .replace(/\b(la|las|de|entre|y|a) sei\b/g, "$1 6")
    // Errores de escritura frecuentes: "alas 2", "ala 2", "a eso de 6", "2de la tarde"
    .replace(/(\d)(de|a|y)\b/g, "$1 $2")
    .replace(/\balas\b/g, "a las")
    .replace(/\bala (?=\d)/g, "a las ")
    .replace(/\b(?:a |el |como a |como )?eso de (?:las? )?(?=\d)/g, "a las ")
    .replace(/\s+/g, " ")
    .trim();
}

// "Ahora mismo", "estoy en casa", "ya pueden venir": puede recibir YA (si no dice además otra hora)
const AHORA =
  /\b(ahora|ahoramismo|ya mismo|en este momento|de una vez|estoy en (?:la |mi )?casa|estoy disponible|disponible|los? espero|pueden venir|puede venir|ya pueden|pueden? traer\w*|lo puedo recibir|puedo recibirlo|lo puedo entregar|traiganlo|traiganmelo)\b/;
// …salvo que diga que NO está o que será más tarde
const NO_AHORA = /\b(no estoy|no estare|no puedo|no me encuentro|mas tarde|ahorita|horita|luego|despues|estare|cuando (?:este|llegue|vayan)|esa hora|manana)\b/;

// "de 1 a dos", "a las tres": la gente escribe las horas con letras
const NUMEROS_EN_LETRAS: Record<string, string> = {
  una: "1", uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6",
  siete: "7", ocho: "8", nueve: "9", diez: "10", once: "11", doce: "12",
};

function conNumeros(texto: string): string {
  return texto.replace(/\b(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, (palabra) => NUMEROS_EN_LETRAS[palabra]);
}

const PARTE_MANANA = /\b(?:por|en|de|durante|a) la manana\b/g;
const DESDE = /\b(?:despues de|a partir de|desde)\s+(?:las?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/;
const TOPE = /\b(?:hasta|antes de)\s+(?:las?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/;
const RANGO =/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:a|y|hasta|-)\s*(?:las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/;

/**
 * Devuelve el rango pedido, ya recortado al horario de entrega, o null si no se entiende
 * (o si queda fuera del horario). Si lo pedido ya pasó hoy, se pasa a mañana.
 */
export function interpretarRango(texto: string, ahora: Date, config: ConfigHoras = CONFIG_HORAS): RangoHoras | null {
  // "por la mañana" es una parte del día; "mañana" suelta es el día siguiente
  const original = conNumeros(normalizar(texto));
  const t = original.replace(PARTE_MANANA, " enlamanana ");
  const enLaManana = t !== original;
  let dia: RangoHoras["dia"] = /\bmanana\b/.test(t) ? "manana" : "hoy";
  const esTarde = /\b(?:por|en|de|durante|a) la (?:tarde|noche)\b/.test(t);

  const resolver = (hora: number, marca: string | undefined): number => {
    if (marca === "pm") return hora < 12 ? hora + 12 : hora;
    if (marca === "am") return hora === 12 ? 0 : hora;
    if (esTarde && hora < 12) return hora + 12;
    if (enLaManana) return hora;
    return hora >= 1 && hora <= 8 ? hora + 12 : hora; // "de 3 a 5" = tarde
  };

  let desde: number | null = null;
  let hasta: number | null = null;

  // Si escribe dos rangos ("12-2 am 4-6 pm") vale el primero que cae en el horario de entrega
  const rangos = [...t.matchAll(new RegExp(RANGO.source, "g"))].map((rango) => {
    const [, h1, , marca1, h2, min2, marca2] = rango;
    const fin = resolver(Number(h2), marca2);
    // "10 a 2 pm": el inicio toma la marca del final solo si queda antes que el final
    const conMarcaDelFinal = !marca1 && marca2 ? resolver(Number(h1), marca2) : null;
    const inicio = conMarcaDelFinal !== null && conMarcaDelFinal < fin ? conMarcaDelFinal : resolver(Number(h1), marca1);
    return { inicio, fin: Number(min2 ?? 0) > 0 ? fin + 1 : fin };
  });
  const rango = rangos.find((r) => Math.min(r.fin, config.hasta) > Math.max(r.inicio, config.desde)) ?? rangos[0];
  if (rango) {
    desde = rango.inicio;
    hasta = rango.fin;
  } else if (/\b(?:cualquier hora|cualquier momento|todo el dia|cuando sea|a cualquier hora|a la hora que (?:el |ella )?(?:pueda|puedan|quieran|quiera|sea|gusten|guste)|tiene que ser hoy|(?:el )?dia de hoy)\b/.test(t) && !/\bno (?:puedo|podre|estoy|estare)\b/.test(t)) {
    desde = config.desde;
    hasta = config.hasta;
  } else if (DESDE.test(t)) {
    const [, h, min, marca] = t.match(DESDE)!;
    desde = resolver(Number(h), marca) + (Number(min ?? 0) > 0 ? 1 : 0);
    hasta = config.hasta;
  } else if (TOPE.test(t)) {
    // "hasta las 2 de la tarde" / "antes de las 3": disponible desde el inicio del horario hasta esa hora
    const [, h, min, marca] = t.match(TOPE)!;
    const fin = resolver(Number(h), marca);
    desde = config.desde;
    hasta = Number(min ?? 0) > 0 ? fin + 1 : fin;
  } else if (/\bmediodia\b/.test(t)) {
    desde = 12;
    hasta = 14;
  } else {
    const unica = interpretarHora(conNumeros(normalizar(texto)), config);
    if (unica.hora !== null && !unica.fuera) {
      desde = unica.hora;
      hasta = unica.hora + 1;
    } else if (enLaManana) {
      desde = config.desde;
      hasta = 12;
    } else if (/\b(?:por|en|de|durante|a) la tarde\b/.test(t)) {
      desde = 12;
      hasta = 18;
    } else if (/\b(?:por|en|de|durante|a) la noche\b/.test(t)) {
      desde = 17;
      hasta = config.hasta;
    } else if (AHORA.test(t) && !NO_AHORA.test(t)) {
      // Puede recibir ya: desde esta hora y por dos horas (solo dentro del horario de entrega)
      const h = Number(horaLocalRD(ahora).split(":")[0]);
      if (h >= config.hasta) return null;
      const inicio = Math.max(h, config.desde);
      const fin = Math.min(inicio + 2, config.hasta);
      return fin > inicio ? { desde: inicio, hasta: fin, dia: "hoy" } : null;
    }
  }
  if (desde === null || hasta === null) return null;

  desde = Math.max(desde, config.desde);
  hasta = Math.min(hasta, config.hasta);
  if (hasta <= desde) return null;

  if (dia === "hoy") {
    // Lo que ya pasó (o queda a menos del margen) no se puede cumplir hoy: se pasa a mañana
    const [h, m] = horaLocalRD(ahora).split(":").map(Number);
    if (hasta * 60 < h * 60 + m + config.margenMinutos) dia = "manana";
    // El inicio solo se mueve si ya pasó: "12 a 2" a las 11:49 sigue siendo de 12 a 2 (no de 1 a 2)
    else desde = Math.min(Math.max(desde, Math.ceil((h * 60 + m) / 60)), hasta - 1);
  }
  return { desde, hasta, dia };
}
