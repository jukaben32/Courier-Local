import { describe, expect, it } from "vitest";
import { configHorasDesdeEntorno } from "../whatsapp/horas";
import { interpretarRespuestaTexto } from "../whatsapp/menu";

// Los ejemplos que ofrece el aviso tienen que entenderse tal como los copie el cliente
describe("horas de ejemplo del aviso", () => {
  const casos: [string, number, number][] = [
    ["de 12 a 2", 12, 14],
    ["de 2 a 4", 14, 16],
    ["de 4 a 6", 16, 18],
  ];
  it.each(casos)("%s", (texto, desde, hasta) => {
    const manana = new Date("2026-11-30T13:00:00Z"); // 9:00 am en RD
    const r = interpretarRespuestaTexto(texto, [], configHorasDesdeEntorno({}), manana);
    expect(r).toMatchObject({ entrante: { tipo: "rango", desde, hasta, dia: "hoy" } });
  });
});
