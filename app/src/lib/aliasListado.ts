// Nombres con los que Silpopack llama a cada repartidor ("JOEL P1", "EDWIN REPARTIDOR SPM") y a quién
// corresponden en Courier Local. La oficina confirma la equivalencia una vez y queda recordada.

export interface RepartidorAlias {
  id: string;
  nombre: string;
}

/** Equivalencias guardadas: nombre de Silpopack (normalizado) -> id del repartidor. */
export type MapaAlias = Record<string, string>;

/** "Edwin Repartidor SPM " -> "EDWIN REPARTIDOR SPM" (sin tildes ni espacios de más). */
export function normalizarAlias(nombre: string): string {
  return nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
}

// Palabras que Silpopack agrega y no dicen quién es
const RELLENO = new Set(["REPARTIDOR", "REPARTIDORA", "SPM", "MUNICIPIOS", "SAN", "PEDRO", "LOMA", "P1", "P2", "DE", "DEL"]);

const palabras = (texto: string) =>
  normalizarAlias(texto)
    .split(/[^A-Z0-9]+/)
    .filter((p) => p.length > 1 && !RELLENO.has(p) && !/^\d+$/.test(p));

/**
 * A quién corresponde un nombre de Silpopack: primero lo que la oficina ya confirmó; si no, el único
 * repartidor cuyo nombre comparte una palabra (HEIMI SANTANA 1 -> Heimi). null si no se sabe o hay dudas.
 */
export function adivinarRepartidor(nombreListado: string, repartidores: RepartidorAlias[], alias: MapaAlias): string | null {
  const clave = normalizarAlias(nombreListado);
  if (!clave) return null;
  const guardado = alias[clave];
  if (guardado && repartidores.some((r) => r.id === guardado)) return guardado;

  const delListado = new Set(palabras(nombreListado));
  const candidatos = repartidores.filter((r) => palabras(r.nombre).some((p) => delListado.has(p)));
  return candidatos.length === 1 ? candidatos[0].id : null;
}
