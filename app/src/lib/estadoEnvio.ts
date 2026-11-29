// "Estado del envío": dice de un vistazo cómo van los avisos de WhatsApp. Función pura para probarla.

import { horaLocalRD } from "./whatsapp/mensajes";
import type { ConfigRitmo } from "./whatsapp/proveedor";

export interface EntradaEstadoEnvio {
  /** true mientras falten las claves de Meta. */
  simulado: boolean;
  /** Paquetes con repartidor que aún no tienen aviso. */
  pendientes: number;
  avisados24h: number;
  fallidosHoy: number;
  ahora: Date;
  ritmo: ConfigRitmo;
}

export type NivelAlerta = "rojo" | "ambar" | "verde";

export interface EstadoEnvio {
  alertas: { nivel: NivelAlerta; texto: string }[];
}

export function evaluarEstadoEnvio(e: EntradaEstadoEnvio): EstadoEnvio {
  const alertas: EstadoEnvio["alertas"] = [];
  const hora = Number(horaLocalRD(e.ahora).split(":")[0]);
  const { horaDesde, horaHasta, topeDiario } = e.ritmo;

  if (e.simulado) alertas.push({ nivel: "ambar", texto: "Modo de prueba: no sale ningún mensaje real." });
  if (topeDiario > 0 && e.avisados24h >= topeDiario) {
    alertas.push({ nivel: "rojo", texto: `Se llegó al límite de ${topeDiario} personas en 24 horas.` });
  } else if (topeDiario > 0 && e.avisados24h >= topeDiario * 0.8) {
    alertas.push({ nivel: "ambar", texto: `Quedan ${topeDiario - e.avisados24h} avisos antes del límite de 24 horas.` });
  }
  if (e.pendientes > 0 && (hora < horaDesde || hora >= horaHasta)) {
    alertas.push({ nivel: "ambar", texto: `Fuera del horario de envío (de ${horaDesde}:00 a ${horaHasta}:00).` });
  } else if (e.pendientes > 0) {
    alertas.push({ nivel: "ambar", texto: `Hay ${e.pendientes} paquetes con repartidor sin aviso: revísalos y envíalos en "Revisar y avisar".` });
  }
  if (e.fallidosHoy > 0) alertas.push({ nivel: "ambar", texto: `${e.fallidosHoy} personas con aviso fallido hoy.` });
  if (alertas.length === 0) alertas.push({ nivel: "verde", texto: "Todo al día." });

  return { alertas };
}
