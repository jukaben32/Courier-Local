import { normalizarTelefonoRD } from "@/lib/telefono";
import { accionDeBoton } from "./plantillas";

export interface Franja {
  codigo: string;
  hora_inicio: string; // "HH:MM:SS"
  hora_fin: string;
}

export interface Opcion {
  id: string;
  titulo: string;
}

const PREFIJO_FRANJA = "franja:";

/** Hora local de RD como "HH:MM", para comparar con el fin de cada franja. */
export function horaLocalRD(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Santo_Domingo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(ahora);
}

/** Solo se ofrecen las franjas que todavía no terminaron (el día que llega el camión no hay mañana). */
export function franjasDisponibles(franjas: Franja[], horaActual: string): Franja[] {
  return franjas.filter((f) => f.hora_fin.slice(0, 5) > horaActual);
}

function hora12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const sufijo = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${sufijo}`;
}

/** "9:00 am a 12:00 pm": cabe en los 20 caracteres que permite un botón de WhatsApp. */
export function tituloFranja(franja: Franja): string {
  return `${hora12(franja.hora_inicio)} a ${hora12(franja.hora_fin)}`;
}

/** Botones del mensaje de franjas (WhatsApp admite 3 como máximo). */
export function opcionesFranjas(franjas: Franja[]): Opcion[] {
  return franjas.slice(0, 3).map((f) => ({ id: `${PREFIJO_FRANJA}${f.codigo}`, titulo: tituloFranja(f) }));
}

export function codigoDeFranja(opcionId: string): string | null {
  return opcionId.startsWith(PREFIJO_FRANJA) ? opcionId.slice(PREFIJO_FRANJA.length) : null;
}

// ---- Lo que escribe el cliente, ya interpretado ----

export type Entrante =
  | { telefono: string; tipo: "accion"; accion: string }
  | { telefono: string; tipo: "franja"; codigo: string }
  // El cliente elige de un menú una hora exacta (inicio del bloque, 24 h)
  | { telefono: string; tipo: "hora"; hora: number }
  // El cliente escribe entre qué hora y qué hora le viene bien (24 h)
  | { telefono: string; tipo: "rango"; desde: number; hasta: number; dia: "hoy" | "manana" }
  | { telefono: string; tipo: "ubicacion"; lat: number; lng: number }
  // El cliente escribe su dirección en vez de mandar el pin
  | { telefono: string; tipo: "direccion"; texto: string }
  | { telefono: string; tipo: "texto"; texto: string };

export interface MensajeMeta {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  button?: { payload?: string; text?: string };
  interactive?: { button_reply?: { id?: string }; list_reply?: { id?: string } };
  location?: { latitude?: number; longitude?: number };
  image?: { id?: string };
  video?: { id?: string };
}

/** Interpreta un mensaje entrante de Meta. Devuelve null si no es de un número de RD o no se entiende. */
export function interpretarEntrante(mensaje: MensajeMeta): Entrante | null {
  const telefono = mensaje.from ? normalizarTelefonoRD(mensaje.from) : null;
  if (!telefono) return null;

  if (mensaje.type === "location") {
    const { latitude, longitude } = mensaje.location ?? {};
    if (typeof latitude === "number" && typeof longitude === "number") {
      return { telefono, tipo: "ubicacion", lat: latitude, lng: longitude };
    }
    return null;
  }

  if (mensaje.type === "interactive") {
    const id = mensaje.interactive?.button_reply?.id ?? mensaje.interactive?.list_reply?.id;
    if (!id) return null;
    const codigo = codigoDeFranja(id);
    return codigo ? { telefono, tipo: "franja", codigo } : { telefono, tipo: "accion", accion: id };
  }

  if (mensaje.type === "button") {
    const accion = accionDeBoton(mensaje.button?.text ?? "") ?? mensaje.button?.payload ?? null;
    if (!accion) return null;
    const codigo = codigoDeFranja(accion);
    return codigo ? { telefono, tipo: "franja", codigo } : { telefono, tipo: "accion", accion };
  }

  if (mensaje.type === "text" && mensaje.text?.body) {
    return { telefono, tipo: "texto", texto: mensaje.text.body };
  }
  return null;
}

export type EstadoMensaje = "enviado" | "entregado" | "leido" | "fallido";

const ESTADOS_META: Record<string, EstadoMensaje> = {
  sent: "enviado",
  delivered: "entregado",
  read: "leido",
  failed: "fallido",
};

export type EventoMeta =
  | {
      eventoId: string;
      clase: "entrante";
      telefono: string;
      texto?: string;
      ubicacion?: { lat: number; lng: number };
      /** Botón o lista que tocó el cliente. */
      boton?: Entrante;
      /** "foto", "video" u otro tipo de archivo. */
      adjunto?: string;
      /** Id del archivo en Meta, para verlo después. */
      archivoId?: string;
    }
  | { eventoId: string; clase: "estado"; mensajeId: string; estado: EstadoMensaje; error: string | null };

interface AvisoMeta {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: MensajeMeta[];
        statuses?: { id?: string; status?: string; errors?: { code?: number; title?: string }[] }[];
      };
    }[];
  }[];
}

const NOMBRE_ADJUNTO: Record<string, string> = { image: "foto", video: "video", audio: "audio", document: "documento", sticker: "sticker" };

/**
 * Convierte un webhook de Meta en eventos propios. Si se da `phoneNumberId`, solo se atiende lo de
 * ese número (la app de Meta puede tener otros).
 */
export function interpretarAvisoMeta(cuerpo: unknown, phoneNumberId?: string): EventoMeta[] {
  const eventos: EventoMeta[] = [];
  for (const entrada of (cuerpo as AvisoMeta | null)?.entry ?? []) {
    for (const cambio of entrada.changes ?? []) {
      const valor = cambio.value;
      if (cambio.field !== "messages" || !valor) continue;
      if (phoneNumberId && valor.metadata?.phone_number_id !== phoneNumberId) continue;

      for (const s of valor.statuses ?? []) {
        const estado = ESTADOS_META[s.status ?? ""];
        if (!s.id || !estado) continue;
        const e = s.errors?.[0];
        eventos.push({
          eventoId: `${s.id}:${estado}`,
          clase: "estado",
          mensajeId: s.id,
          estado,
          error: e ? `${e.title ?? "Error"} (código ${e.code ?? "?"})` : null,
        });
      }

      for (const m of valor.messages ?? []) {
        const telefono = m.from ? normalizarTelefonoRD(m.from) : null;
        if (!m.id || !telefono || !m.type) continue;
        const base = { eventoId: m.id, clase: "entrante" as const, telefono };
        const interpretado = interpretarEntrante(m);

        if (m.type === "text" && m.text?.body) eventos.push({ ...base, texto: m.text.body });
        else if (interpretado?.tipo === "ubicacion") eventos.push({ ...base, ubicacion: { lat: interpretado.lat, lng: interpretado.lng } });
        else if (interpretado) eventos.push({ ...base, boton: interpretado });
        else if (NOMBRE_ADJUNTO[m.type]) eventos.push({ ...base, adjunto: NOMBRE_ADJUNTO[m.type], archivoId: m.image?.id ?? m.video?.id });
      }
    }
  }
  return eventos;
}
