import { describe, expect, it } from "vitest";
import { adivinarRepartidor, normalizarAlias } from "../aliasListado";

const repartidores = [
  { id: "julius", nombre: "Julius Manuel Perez" },
  { id: "edwin", nombre: "Edwin" },
  { id: "heimi", nombre: "Heimi" },
  { id: "carlito", nombre: "Carlito" },
  { id: "jaime", nombre: "Jaime Ernesto Tolentino Alvarado" },
];

describe("adivinarRepartidor", () => {
  it("reconoce por nombre aunque Silpopack agregue palabras", () => {
    expect(adivinarRepartidor("EDWIN REPARTIDOR SPM", repartidores, {})).toBe("edwin");
    expect(adivinarRepartidor("HEIMI SANTANA 1", repartidores, {})).toBe("heimi");
    expect(adivinarRepartidor("Carlito Repartidor", repartidores, {})).toBe("carlito");
    expect(adivinarRepartidor("JAIME MUNICIPIOS", repartidores, {})).toBe("jaime");
  });

  it("si no hay pista, no adivina; lo confirmado por la oficina manda", () => {
    expect(adivinarRepartidor("JOEL P1", repartidores, {})).toBeNull();
    expect(adivinarRepartidor("JOEL P1", repartidores, { [normalizarAlias("joel p1")]: "julius" })).toBe("julius");
    expect(adivinarRepartidor("", repartidores, {})).toBeNull();
  });

  it("una equivalencia a un repartidor que ya no existe no vale", () => {
    expect(adivinarRepartidor("JOEL P1", repartidores, { "JOEL P1": "borrado" })).toBeNull();
  });
});
