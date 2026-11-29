import { describe, expect, it } from "vitest";
import { evaluarEstadoEnvio, type EntradaEstadoEnvio } from "../estadoEnvio";

const base: EntradaEstadoEnvio = {
  simulado: false,
  pendientes: 0,
  avisados24h: 0,
  fallidosHoy: 0,
  ahora: new Date("2026-11-29T14:00:00Z"), // 10:00 am en RD
  ritmo: { horaDesde: 8, horaHasta: 19, topeDiario: 250 },
};
const textos = (e: Partial<EntradaEstadoEnvio>) => evaluarEstadoEnvio({ ...base, ...e }).alertas.map((a) => `${a.nivel}: ${a.texto}`).join(" | ");

describe("evaluarEstadoEnvio", () => {
  it("todo al día", () => expect(textos({})).toBe("verde: Todo al día."));
  it("modo de prueba", () => expect(textos({ simulado: true })).toContain("no sale ningún mensaje real"));
  it("cerca y en el límite de 250", () => {
    expect(textos({ avisados24h: 210 })).toContain("ambar: Quedan 40 avisos");
    expect(textos({ avisados24h: 250 })).toContain("rojo: Se llegó al límite");
  });
  it("pendientes dentro y fuera de horario", () => {
    expect(textos({ pendientes: 3 })).toContain("3 paquetes con repartidor sin aviso");
    expect(textos({ pendientes: 3, ahora: new Date("2026-11-30T01:00:00Z") })).toContain("Fuera del horario");
  });
  it("fallidos", () => expect(textos({ fallidosHoy: 2 })).toContain("2 personas con aviso fallido"));
});
