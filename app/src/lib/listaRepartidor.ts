// Lista del día de un repartidor, para descargarla o mandársela por WhatsApp desde la oficina.

import type { Columna } from "./csv";
import { formatearTelefono } from "./telefono";

export interface PaqueteLista {
  numero_guia: string;
  nombre_etiqueta: string;
  estado: string;
  telefono: string | null;
  sector: string | null;
  direccion: string | null;
  /** "2 a 4 pm" si el cliente ya dio su hora. */
  hora: string | null;
}

const TEXTO_ESTADO: Record<string, string> = {
  recibido: "SIN AVISO: llamar",
  notificado: "Avisado, sin respuesta",
  confirmado: "Confirmó",
  en_ruta: "En ruta",
  intento_fallido: "Intento fallido",
};

/** Primero los que hay que llamar, luego los avisados y al final los que ya confirmaron; dentro, por sector. */
export function ordenarLista(paquetes: PaqueteLista[]): PaqueteLista[] {
  const peso = (e: string) => (e === "recibido" ? 0 : e === "confirmado" ? 2 : 1);
  return [...paquetes].sort(
    (a, b) => peso(a.estado) - peso(b.estado) || (a.sector ?? "").localeCompare(b.sector ?? "") || a.nombre_etiqueta.localeCompare(b.nombre_etiqueta)
  );
}

export const COLUMNAS_LISTA: Columna[] = [
  { clave: "estado", titulo: "Qué hacer" },
  { clave: "cliente", titulo: "Cliente" },
  { clave: "telefono", titulo: "Teléfono" },
  { clave: "sector", titulo: "Sector" },
  { clave: "direccion", titulo: "Dirección" },
  { clave: "hora", titulo: "Hora que pidió" },
  { clave: "guia", titulo: "Guía" },
];

export function filasLista(paquetes: PaqueteLista[]): Record<string, unknown>[] {
  return ordenarLista(paquetes).map((p) => ({
    estado: TEXTO_ESTADO[p.estado] ?? p.estado,
    cliente: p.nombre_etiqueta,
    telefono: p.telefono ? formatearTelefono(p.telefono) : "",
    sector: p.sector ?? "",
    direccion: p.direccion ?? "",
    hora: p.hora ?? "",
    guia: p.numero_guia,
  }));
}

const MAX_LINEAS_WHATSAPP = 60;

/** Mensaje corto para el repartidor: cuántos tiene y, uno por uno, a quién debe llamar él. */
export function textoWhatsAppRepartidor(nombre: string, paquetes: PaqueteLista[]): string {
  const llamar = ordenarLista(paquetes).filter((p) => p.estado === "recibido");
  const confirmados = paquetes.filter((p) => p.estado === "confirmado").length;
  const lineas = [
    `Hola ${nombre.split(" ")[0]}, tu ruta de hoy: ${paquetes.length} paquetes.`,
    `✅ ${confirmados} ya confirmaron hora · 📨 ${paquetes.length - confirmados - llamar.length} avisados por el sistema.`,
  ];
  if (llamar.length === 0) {
    lineas.push("Todos recibieron el aviso por WhatsApp. Las respuestas las ves en tu app, en Mi ruta.");
  } else {
    lineas.push("", `📞 Estos ${llamar.length} NO recibieron aviso, comunícate tú:`);
    llamar.slice(0, MAX_LINEAS_WHATSAPP).forEach((p, i) => {
      lineas.push(`${i + 1}. ${p.nombre_etiqueta} · ${p.telefono ? formatearTelefono(p.telefono) : "sin teléfono"} · ${p.sector ?? "sin sector"}`);
    });
    if (llamar.length > MAX_LINEAS_WHATSAPP) lineas.push(`…y ${llamar.length - MAX_LINEAS_WHATSAPP} más: mira la lista completa en tu app.`);
  }
  return lineas.join("\n");
}
