import { describe, expect, it } from "vitest";
import { agruparReparto, type PaqueteReparto } from "../repartoDelDia";

const p = (id: string, estado: string, repartidor: string | null, sector: string | null): PaqueteReparto => ({
  id, numero_guia: id, nombre_etiqueta: `Cliente ${id}`, estado, repartidor_asignado_id: repartidor, sector,
});
const repartidores = [
  { id: "r1", nombre: "Julius", telefono: "8495818850" },
  { id: "r2", nombre: "Edwin", telefono: null },
];

describe("agruparReparto", () => {
  const grupos = agruparReparto(
    [p("1", "recibido", "r1", "Colina I"), p("2", "notificado", "r1", "Barrio Azul"), p("3", "confirmado", "r1", null), p("4", "recibido", null, "Batey 8"), p("5", "recibido", "baja", "Lindo"), p("6", "recibido", "r2", "Buenos Aires")],
    repartidores
  );

  it("sin repartidor primero (incluye repartidores dados de baja); luego por nombre", () => {
    expect(grupos.map((g) => g.repartidor?.nombre ?? "—")).toEqual(["—", "Edwin", "Julius"]);
    expect(grupos[0].total).toBe(2);
  });

  it("cuenta por estado y ordena los sectores con 'Sin sector' primero", () => {
    const julius = grupos[2];
    expect([julius.porAvisar, julius.avisados, julius.confirmados, julius.total]).toEqual([1, 1, 1, 3]);
    expect(julius.sectores.map((s) => s.nombre)).toEqual(["Sin sector", "Barrio Azul", "Colina I"]);
  });
});
