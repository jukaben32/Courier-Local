// "Revisar y avisar": los paquetes pendientes agrupados por repartidor y, dentro, por sector.

export interface PaqueteReparto {
  id: string;
  numero_guia: string;
  nombre_etiqueta: string;
  estado: string;
  repartidor_asignado_id: string | null;
  sector: string | null;
}

export interface RepartidorReparto {
  id: string;
  nombre: string;
  telefono: string | null;
}

export interface SectorDelGrupo {
  nombre: string;
  paquetes: PaqueteReparto[];
}

export interface GrupoReparto {
  /** null = sin repartidor. */
  repartidor: RepartidorReparto | null;
  sectores: SectorDelGrupo[];
  porAvisar: number;
  avisados: number;
  confirmados: number;
  total: number;
}

const SIN_SECTOR = "Sin sector";

/** "Sin repartidor" va primero (es lo que hay que resolver); luego los repartidores por nombre. */
export function agruparReparto(paquetes: PaqueteReparto[], repartidores: RepartidorReparto[]): GrupoReparto[] {
  const porId = new Map(repartidores.map((r) => [r.id, r]));
  const grupos = new Map<string, { repartidor: RepartidorReparto | null; paquetes: PaqueteReparto[] }>();
  for (const p of paquetes) {
    // Un repartidor dado de baja cuenta como sin repartidor: hay que pasarlo a otro
    const repartidor = p.repartidor_asignado_id ? porId.get(p.repartidor_asignado_id) ?? null : null;
    const clave = repartidor?.id ?? "";
    const grupo = grupos.get(clave) ?? { repartidor, paquetes: [] };
    grupo.paquetes.push(p);
    grupos.set(clave, grupo);
  }

  return [...grupos.values()]
    .map(({ repartidor, paquetes: lista }) => {
      const sectores = new Map<string, PaqueteReparto[]>();
      for (const p of lista) {
        const nombre = p.sector ?? SIN_SECTOR;
        sectores.set(nombre, [...(sectores.get(nombre) ?? []), p]);
      }
      return {
        repartidor,
        sectores: [...sectores]
          .map(([nombre, ps]) => ({ nombre, paquetes: ps.sort((a, b) => a.nombre_etiqueta.localeCompare(b.nombre_etiqueta)) }))
          .sort((a, b) => (a.nombre === SIN_SECTOR ? -1 : b.nombre === SIN_SECTOR ? 1 : a.nombre.localeCompare(b.nombre))),
        porAvisar: lista.filter((p) => p.estado === "recibido").length,
        avisados: lista.filter((p) => p.estado === "notificado").length,
        confirmados: lista.filter((p) => p.estado === "confirmado").length,
        total: lista.length,
      };
    })
    .sort((a, b) => (!a.repartidor ? -1 : !b.repartidor ? 1 : a.repartidor.nombre.localeCompare(b.repartidor.nombre)));
}
