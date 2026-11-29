import { describe, expect, it } from "vitest";
import { marcasDelMapa, type ParadaMapa } from "../mapaRuta";

const parada = (numero: number, lat: number | null, aproximada = false): ParadaMapa => ({
  numero,
  nombre: `C${numero}`,
  etiquetaFranja: "2 a 4",
  lat,
  lng: lat === null ? null : -69.3,
  ubicacionAproximada: aproximada,
});

describe("marcasDelMapa", () => {
  it("conserva el orden y cuenta aparte las que no tienen punto", () => {
    const r = marcasDelMapa([parada(1, 18.45), parada(2, null), parada(3, 18.46)]);
    expect(r.marcas.map((m) => m.paradas[0].numero)).toEqual([1, 3]);
    expect(r.sinPunto).toBe(1);
  });

  it("junta las del mismo punto; es aproximada solo si todas lo son", () => {
    const [juntas] = marcasDelMapa([parada(1, 18.45, true), parada(2, 18.45, true)]).marcas;
    expect(juntas.paradas).toHaveLength(2);
    expect(juntas.aproximada).toBe(true);
    expect(marcasDelMapa([parada(1, 18.45, true), parada(2, 18.45)]).marcas[0].aproximada).toBe(false);
  });
});
