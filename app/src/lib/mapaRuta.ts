// Puntos del mapa de "Mi ruta": las paradas ya ordenadas, numeradas como en la lista.

import type { Punto } from "./ruta";

export interface ParadaMapa {
  numero: number;
  nombre: string;
  etiquetaFranja: string;
  lat: number | null;
  lng: number | null;
  ubicacionAproximada: boolean;
}

export interface MarcaMapa extends Punto {
  /** Paradas que caen en el mismo punto (por ejemplo, varias en el centro de un sector). */
  paradas: ParadaMapa[];
  aproximada: boolean;
}

/** Junta en una sola marca las paradas con el mismo punto; las que no tienen punto se cuentan aparte. */
export function marcasDelMapa(paradas: ParadaMapa[]): { marcas: MarcaMapa[]; sinPunto: number } {
  const porPunto = new Map<string, MarcaMapa>();
  let sinPunto = 0;
  for (const p of paradas) {
    if (p.lat === null || p.lng === null) {
      sinPunto += 1;
      continue;
    }
    const clave = `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
    const marca = porPunto.get(clave) ?? { lat: p.lat, lng: p.lng, paradas: [], aproximada: true };
    marca.paradas.push(p);
    // Basta una ubicación exacta para que la marca se pinte como exacta
    marca.aproximada = marca.aproximada && p.ubicacionAproximada;
    porPunto.set(clave, marca);
  }
  return { marcas: [...porPunto.values()], sinPunto };
}
