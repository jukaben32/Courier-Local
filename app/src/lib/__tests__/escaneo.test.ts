import { describe, expect, it } from "vitest";
import { clasificarEscaneo, esCambioDeRepartidor, hayQueAvisar, normalizarCodigo, repartidorDelEscaneo } from "../escaneo";

const paquete = (estado: string, repartidor: string | null = null, escaneado: string | null = null) => ({
  estado,
  repartidor_asignado_id: repartidor,
  escaneado_en: escaneado,
});
const AYER = "2026-12-14T14:00:00Z";

describe("normalizarCodigo", () => {
  it("quita espacios y guiones y pone mayúsculas", () => expect(normalizarCodigo(" cr-2026 48213\n")).toBe("CR202648213"));
});

describe("repartidorDelEscaneo", () => {
  it("el elegido manda; si no, el que ya tiene el paquete", () => {
    expect(repartidorDelEscaneo(paquete("recibido", "r2"), "r1")).toBe("r1");
    expect(repartidorDelEscaneo(paquete("recibido", "r2"), "")).toBe("r2");
    expect(repartidorDelEscaneo(paquete("recibido", null), "")).toBeNull();
  });
});

describe("clasificarEscaneo", () => {
  it("no está en el listado", () => expect(clasificarEscaneo(null, "")).toBe("desconocido"));
  it("paquete ya entregado o devuelto: no se toca", () => {
    expect(clasificarEscaneo(paquete("entregado", "r1"), "")).toBe("cerrado");
    expect(clasificarEscaneo(paquete("devuelto"), "r1")).toBe("cerrado");
  });
  it("sin repartidor ni elegido: hay que elegir", () => expect(clasificarEscaneo(paquete("recibido"), "")).toBe("sin_repartidor"));
  it("usa el repartidor que ya trae el paquete", () => expect(clasificarEscaneo(paquete("recibido", "r1"), "")).toBe("ok"));
  it("con repartidor elegido, aunque el sector sugiriera otro", () => expect(clasificarEscaneo(paquete("recibido", "r2"), "r1")).toBe("ok"));
  it("ya avisado con el mismo repartidor es duplicado", () => {
    expect(clasificarEscaneo(paquete("notificado", "r1", AYER), "")).toBe("duplicado");
    expect(clasificarEscaneo(paquete("notificado", "r1", AYER), "r1")).toBe("duplicado");
  });
  it("escaneado sin aviso: escanear otra vez deja pasar", () => expect(clasificarEscaneo(paquete("recibido", "r1", AYER), "")).toBe("ok"));
  it("pasa a otro repartidor", () => expect(clasificarEscaneo(paquete("notificado", "r1", AYER), "r2")).toBe("ok"));
});

describe("avisos al escanear", () => {
  it("cambio de repartidor solo si el cliente ya tenía el número de otro", () => {
    expect(esCambioDeRepartidor(paquete("notificado", "r1"), "r2")).toBe(true);
    expect(esCambioDeRepartidor(paquete("confirmado", "r1"), "r2")).toBe(true);
    expect(esCambioDeRepartidor(paquete("recibido", "r1"), "r2")).toBe(false);
    expect(esCambioDeRepartidor(paquete("notificado", "r1"), "r1")).toBe(false);
    expect(esCambioDeRepartidor(paquete("notificado", null), "r1")).toBe(false);
  });

  it("se avisa lo nuevo y los cambios; lo ya avisado con el mismo repartidor, no", () => {
    expect(hayQueAvisar(paquete("recibido", "r1"), "r1")).toBe(true);
    expect(hayQueAvisar(paquete("notificado", "r1"), "r2")).toBe(true);
    expect(hayQueAvisar(paquete("notificado", "r1"), "r1")).toBe(false);
    expect(hayQueAvisar(paquete("confirmado", "r1"), "r1")).toBe(false);
  });
});
