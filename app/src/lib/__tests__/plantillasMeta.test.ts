import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { motivoNoAprobada } = await import("../whatsapp/plantillasMeta");

describe("motivoNoAprobada", () => {
  const estados = new Map([["aviso_repartidor", "PENDING"], ["cambio_repartidor", "APPROVED"]]);
  it("aprobada o sin datos: no frena", () => {
    expect(motivoNoAprobada(estados, "cambio_repartidor")).toBeNull();
    expect(motivoNoAprobada(null, "aviso_repartidor")).toBeNull();
  });
  it("en revisión o inexistente: explica que no se envió", () => {
    expect(motivoNoAprobada(estados, "aviso_repartidor")).toContain("en revisión");
    expect(motivoNoAprobada(estados, "otra")).toContain("no está creado");
  });
});
