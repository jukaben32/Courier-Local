// Catálogo de plantillas de WhatsApp de Courier Local.
//
// Una plantilla es un mensaje con texto fijo y huecos {{1}}, {{2}}… que Meta revisa y aprueba UNA
// vez. Solo con plantillas aprobadas se puede escribirle primero a un cliente. Cuando el cliente
// responde, se abre una ventana de 24 horas donde ya se puede escribir con mensajes libres
// (botones de franjas, pedir ubicación, confirmaciones) sin plantilla.

import { DIRECCION_OFICINA, ENLACE_MAPA_OFICINA, TEXTO_HORARIO_OFICINA } from "../oficina";

export const ACCION_COORDINAR = "coordinar";
export const ACCION_RETIRO = "retiro";
export const ACCION_OTRA_PERSONA = "otra_persona";

export interface PlantillaDef {
  nombre: string;
  idioma: "es";
  categoria: "UTILITY";
  cuerpo: string;
  /** Un valor de ejemplo por cada {{n}}, en orden: Meta los exige para aprobar la plantilla. */
  ejemplos: string[];
  /** Botones de respuesta rápida (máximo 25 caracteres cada uno). */
  botones: { texto: string; accion: string }[];
}

export const PLANTILLAS = {
  // Primer mensaje: dice con qué repartidor está el paquete y pide ubicación y hora escrita.
  avisoLlegada: {
    nombre: "aviso_repartidor",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, tu paquete de Temu ({{2}}) ya llegó a San Pedro de Macorís y lo tiene tu repartidor de Silpopack, " +
      "teléfono {{3}}.\n\nPara llevártelo, respóndenos con tu ubicación 📍 (o tu dirección exacta) y la hora en que puedes " +
      "recibirlo, por ejemplo:\n• de 12 a 2\n• de 2 a 4\n• de 4 a 6\nSi te conviene otra hora, escríbela.\n\n" +
      "Cualquier pregunta, escríbele o llámale a tu repartidor.",
    ejemplos: ["María", "guía CR2026-48213", "809-555-0101"],
    botones: [],
  },
  // Primer mensaje (versión nueva): el cliente coordina la hora con su repartidor y solo nos manda su ubicación.
  // Mientras Meta no la apruebe se sigue usando avisoLlegada.
  avisoLlamar: {
    nombre: "aviso_llamar_repartidor",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, tu paquete de Temu ({{2}}) ya llegó a San Pedro de Macorís y lo tiene tu repartidor de Silpopack.\n\n" +
      "📞 Llámalo o escríbele al {{3}} para coordinar la entrega hoy, antes de las 7:00 p. m.\n\n" +
      "📍 Además, respóndenos por aquí con tu ubicación (o tu dirección exacta) para que tu repartidor llegue directo.\n\n" +
      "Ten a mano la cédula de la persona a cuyo nombre viene el paquete.",
    ejemplos: ["María", "guía CR2026-48213", "809-555-0101"],
    botones: [],
  },
  // El paquete ya avisado pasó a otro repartidor
  cambioRepartidor: {
    nombre: "cambio_repartidor",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, hubo un cambio: tu paquete de Temu ({{2}}) ahora lo lleva otro repartidor de Silpopack. " +
      "Su teléfono es {{3}}, escríbele o llámale para cualquier pregunta.",
    ejemplos: ["María", "guía CR2026-48213", "809-555-0102"],
    botones: [],
  },
  recordatorio: {
    nombre: "recordatorio_coordinar",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, todavía tienes un paquete de Temu esperando ({{2}}). " +
      "Respóndenos con tu ubicación y la hora en que puedes recibirlo, por ejemplo: de 12 a 2, de 2 a 4 o de 4 a 6.",
    ejemplos: ["María", "guía CR2026-48213"],
    botones: [{ texto: "Paso a buscarlo", accion: ACCION_RETIRO }],
  },
  ultimoDia: {
    nombre: "ultimo_dia_paquete",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "{{1}}, hoy es el último día para recibir tu paquete de Temu ({{2}}). " +
      "Si no lo coordinamos hoy, será devuelto al courier. Respóndenos con la hora en que puedes recibirlo.",
    ejemplos: ["María", "guía CR2026-48213"],
    botones: [{ texto: "Paso a buscarlo", accion: ACCION_RETIRO }],
  },
  enCamino: {
    nombre: "repartidor_en_camino",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, tu repartidor va en camino con tu paquete ({{2}}). " +
      "Ten lista la cédula de {{3}}.",
    ejemplos: ["María", "guía CR2026-48213", "María Altagracia Pérez"],
    botones: [],
  },
  entregado: {
    nombre: "paquete_entregado",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo: "Tu paquete de Temu ({{1}}) fue entregado. ¡Gracias por recibirlo!",
    ejemplos: ["guía CR2026-48213"],
    botones: [],
  },
  intentoFallido: {
    nombre: "intento_fallido_reprogramar",
    idioma: "es",
    categoria: "UTILITY",
    cuerpo:
      "Hola {{1}}, pasamos por tu paquete de Temu ({{2}}) pero no pudimos entregarlo. " +
      "Te quedan {{3}} intento(s). ¿Quieres reprogramar?",
    ejemplos: ["María", "guía CR2026-48213", "2"],
    botones: [
      { texto: "Reprogramar entrega", accion: ACCION_COORDINAR },
      { texto: "Paso a buscarlo", accion: ACCION_RETIRO },
    ],
  },
} as const satisfies Record<string, PlantillaDef>;

/** "guía A1" para un paquete; "3 paquetes (A1, A2, A3)" para varios; sin lista si son muchos. */
export function textoGuias(guias: string[]): string {
  if (guias.length === 1) return `guía ${guias[0]}`;
  if (guias.length <= 3) return `${guias.length} paquetes: ${guias.join(", ")}`;
  return `${guias.length} paquetes`;
}

export function primerNombre(nombreCompleto: string): string {
  return nombreCompleto.trim().split(/\s+/)[0];
}

/** Valores de los huecos del aviso y del cambio de repartidor. */
export function parametrosAvisoLlegada(nombreEtiqueta: string, guias: string[], telefonoRepartidor: string): string[] {
  return [primerNombre(nombreEtiqueta), textoGuias(guias), telefonoRepartidor];
}

/** Las plantillas con botones rápidos devuelven el texto del botón; se traduce a una acción. */
export function accionDeBoton(textoBoton: string): string | null {
  const limpio = textoBoton
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
  for (const plantilla of Object.values(PLANTILLAS)) {
    for (const boton of plantilla.botones) {
      const textoAccion = boton.texto
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
      if (textoAccion === limpio) return boton.accion;
    }
  }
  return null;
}

// Textos libres (solo se pueden enviar dentro de la ventana de 24 h abierta por el cliente)
export const TEXTOS = {
  pedirFranja: "¿En qué horario te lo llevamos?",
  franjaPasada: "Ese horario ya pasó. Elige otro de los disponibles:",
  sinFranjas: "Hoy ya no quedan horarios de entrega. Mañana a primera hora te escribimos para coordinar. ¡Gracias!",
  sinPaquetes: "No tengo paquetes tuyos pendientes por coordinar. Si crees que es un error, llama a la oficina.",
  // Un solo mensaje con todo lo que necesita saber quien pasa por la oficina
  retiro:
    `Perfecto 👍 Te esperamos en la oficina: ${DIRECCION_OFICINA}, ${TEXTO_HORARIO_OFICINA}.\n📍 ${ENLACE_MAPA_OFICINA}\n` +
    "Para dejarlo listo, envíanos por aquí una foto de tu cédula (la de la persona a nombre de quien viene el paquete).",
  usarBotones: "Para coordinar tu entrega respóndenos con tu ubicación y la hora en que puedes recibir.",
} as const;

/** Respuesta a "otra persona lo recibe": una sola vez, y pide solo lo que todavía falta. */
export function textoOtraPersona(faltaUbicacion: boolean, faltaHora: boolean): string {
  const base =
    "Sin problema 👍 Quien reciba debe tener la cédula de la persona a nombre de quien viene el paquete " +
    "(la física, o una captura o foto de ella). Sin esa cédula no podemos entregarlo.";
  if (faltaUbicacion && faltaHora) return `${base} Respóndenos además con tu ubicación 📍 (o tu dirección exacta) y la hora que te viene bien.`;
  if (faltaUbicacion) return `${base} Solo nos falta tu ubicación 📍 (o tu dirección exacta).`;
  if (faltaHora) return `${base} Solo nos falta la hora que te viene bien.`;
  return base;
}

/** Cuando no se entiende la hora: una sola aclaración, con un ejemplo, y se acabó. */
export function textoAclararHora(horario: string): string {
  return `No te entendí 🙏 Escríbenos la hora así: *entre 2 y 4 de la tarde*. Entregamos de ${horario}.`;
}

/**
 * Único mensaje de cierre: se manda cuando ya tenemos hora y ubicación.
 * Lleva el contacto del repartidor para que arreglen cualquier detalle directamente.
 */
export function textoConfirmacionFinal(
  horario: string | null,
  nombreEtiqueta: string,
  repartidor: { nombre: string; telefono: string | null } | null,
  paraManana = false
): string {
  const cuando = horario ? ` ${paraManana ? "mañana " : ""}en el horario de ${horario}` : paraManana ? " mañana" : "";
  // Nunca se nombra al repartidor: siempre "tu repartidor asignado" (con su teléfono si lo hay).
  const quien = `Tu repartidor asignado${repartidor?.telefono ? ` (${repartidor.telefono})` : ""} pasará`;
  const contacto = repartidor?.telefono ? " Cualquier cambio, escríbele directo." : "";
  return `Listo ✅ ${quien}${cuando}.\nTen a mano la cédula de ${nombreEtiqueta.trim()}.${contacto}`;
}

/** "Unos 20 minutos", redondeado de 5 en 5 (nunca promete menos de 10). */
export function describirEspera(minutos: number): string {
  const m = Math.max(10, Math.round(minutos / 5) * 5);
  if (m < 60) return `unos ${m} minutos`;
  const h = Math.floor(m / 60);
  const resto = m % 60;
  if (resto === 0) return h === 1 ? "aproximadamente 1 hora" : `aproximadamente ${h} horas`;
  return `aproximadamente ${h} h ${resto} min`;
}

/** Aviso único cuando el repartidor sale hacia la casa del cliente. */
export function textoVoyEnCamino(_repartidor: string | null, minutos: number, nombreEtiqueta: string): string {
  // Nunca se nombra al repartidor (el parámetro se conserva por compatibilidad con quien llama).
  return `Tu repartidor asignado va en camino a tu casa 🛵 Llegará en ${describirEspera(minutos)}.\nTen a mano la cédula de ${nombreEtiqueta.trim()} y que alguien pueda recibir.`;
}

/** Cuando ya no hay nada que pedirle (o no se entiende): se le manda con su repartidor o a la oficina. */
export function textoDerivar(telefonoRepartidor: string | null, telefonoOficina: string): string {
  return telefonoRepartidor
    ? `Este número solo envía avisos 🙏 Para cualquier pregunta o cambio, escríbele o llámale a tu repartidor al ${telefonoRepartidor}.`
    : `Este número solo envía avisos 🙏 Para cualquier pregunta, llama a la oficina al ${telefonoOficina}.`;
}

/** Respuesta cuando el cliente manda su ubicación y todavía no acordó hora: la hora la arregla con su repartidor. */
export function textoUbicacionRecibida(telefonoRepartidor: string | null): string {
  return telefonoRepartidor
    ? `Ubicación recibida ✅ Recuerda llamar o escribir a tu repartidor al ${telefonoRepartidor} para acordar la hora, hoy antes de las 7:00 p. m.`
    : "Ubicación recibida ✅ Tu repartidor te contactará para acordar la hora, hoy antes de las 7:00 p. m.";
}

/** Cuando no se entiende lo que escribió y aún falta su ubicación (una sola vez). */
export function textoPedirUbicacion(telefonoRepartidor: string | null): string {
  const hora = telefonoRepartidor ? ` Para acordar la hora, llama o escribe a tu repartidor al ${telefonoRepartidor}.` : "";
  return `No te entendí 🙏 Mándanos tu ubicación 📍 (o tu dirección exacta con una referencia).${hora}`;
}
