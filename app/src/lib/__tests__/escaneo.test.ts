import { describe, expect, it } from "vitest";
import { clasificarEscaneo, esCambioDeRepartidor, normalizarCodigo } from "../escaneo";

const paquete = (estado: string, repartidor: string | null = null, escaneado: string | null = null) => ({
  estado,
  repartidor_asignado_id: repartidor,
  escaneado_en: escaneado,
});
const AYER = "2026-11-28T14:00:00Z";

describe("normalizarCodigo", () => {
  it("quita espacios y guiones y pone mayúsculas", () => expect(normalizarCodigo(" cr-2026 48213\n")).toBe("CR202648213"));
});

describe("clasificarEscaneo", () => {
  it("no está en el listado", () => expect(clasificarEscaneo(null, "r1")).toBe("desconocido"));
  it("paquete ya entregado o devuelto: no se reasigna", () => {
    expect(clasificarEscaneo(paquete("entregado"), "r1")).toBe("cerrado");
    expect(clasificarEscaneo(paquete("devuelto"), "r1")).toBe("cerrado");
  });
  it("nuevo, aunque el sector ya sugiriera otro repartidor", () => expect(clasificarEscaneo(paquete("recibido", "r2"), "r1")).toBe("ok"));
  it("ya avisado con el mismo repartidor es duplicado", () => expect(clasificarEscaneo(paquete("notificado", "r1", AYER), "r1")).toBe("duplicado"));
  it("escaneado pero sin aviso: escanear otra vez reintenta", () => expect(clasificarEscaneo(paquete("recibido", "r1", AYER), "r1")).toBe("ok"));
  it("pasa a otro repartidor", () => expect(clasificarEscaneo(paquete("notificado", "r1", AYER), "r2")).toBe("ok"));
});

describe("esCambioDeRepartidor", () => {
  it("solo si el cliente ya tenía el número de otro", () => {
    expect(esCambioDeRepartidor(paquete("notificado", "r1"), "r2")).toBe(true);
    expect(esCambioDeRepartidor(paquete("confirmado", "r1"), "r2")).toBe(true);
    expect(esCambioDeRepartidor(paquete("recibido", "r1"), "r2")).toBe(false);
    expect(esCambioDeRepartidor(paquete("notificado", "r1"), "r1")).toBe(false);
    expect(esCambioDeRepartidor(paquete("notificado", null), "r1")).toBe(false);
  });
});
