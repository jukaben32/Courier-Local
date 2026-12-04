import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { plantillaDeAviso } = await import("../whatsapp/plantillasMeta");

describe("plantillaDeAviso", () => {
  it("usa el aviso nuevo solo cuando Meta lo aprobó", () => {
    expect(plantillaDeAviso(new Map([["aviso_llamar_repartidor", "PENDING"], ["aviso_repartidor", "APPROVED"]]))).toBe("aviso_repartidor");
    expect(plantillaDeAviso(new Map([["aviso_llamar_repartidor", "APPROVED"]]))).toBe("aviso_llamar_repartidor");
    expect(plantillaDeAviso(null)).toBe("aviso_repartidor");
  });
});
