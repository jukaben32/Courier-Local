// Menú numerado de horas, para cuando hay que preguntar otro horario por texto.

import { bloquesDisponibles, textoBloque, type ConfigHoras } from "./horas";
import type { OpcionMenu } from "./menu";

export function menuSoloHoras(introduccion: string, ctx: { ahora: Date; config: ConfigHoras }): { texto: string; opciones: OpcionMenu[] } {
  const horas = bloquesDisponibles(ctx.ahora, ctx.config);
  const opciones = horas.map((hora, i) => ({ tipo: "hora" as const, hora, numero: i + 1 }));
  const lineas = horas.map((hora, i) => `${i + 1} - Llévenmelo ${textoBloque(hora)}`).join("\n");
  return { texto: `${introduccion}\n${lineas}\nTambién puedes escribir la hora, por ejemplo "4:30 pm".`, opciones };
}
