// Seguimiento con Silpopack: lo que dice el programa del courier (entregado, intento, con repartidor…)
// se pasa a los paquetes de Courier Local, para no tener que borrar y empezar de cero cada día.
// Funciones puras, sin base de datos.

export interface FilaSilpopack {
  guia: string;
  /** Texto del estado tal como lo muestra Silpopack ("Entregado con éxito"). */
  estado: string;
  /** Quién hizo el último movimiento (en los entregados, quien entregó). */
  empleado: string;
  /** Repartidor que lo tiene ahora ("" o "-" si nadie). */
  repartidorActual: string;
  /** Fecha y hora en que terminó ("2026-12-15 15:13"), o "". */
  terminado: string;
}

export type EstadoSilpopack = "entregado" | "fallido" | "intento" | "en_entrega" | "en_oficina" | "otro";

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function clasificarEstado(texto: string): EstadoSilpopack {
  const t = sinTildes(texto);
  if (/entregado con exito|^entregado\b/.test(t)) return "entregado";
  if (/intento de entrega/.test(t)) return "intento";
  if (/fallid|devuelt|rechazad/.test(t)) return "fallido";
  if (/paquete en entrega|con repartidor|en ruta/.test(t)) return "en_entrega";
  if (/recibio la mercancia|en oficina|esperando al cliente|ir a recoger/.test(t)) return "en_oficina";
  return "otro";
}

// Si la misma guía aparece varias veces (en varias pestañas), vale la más avanzada
const PESO: Record<EstadoSilpopack, number> = { entregado: 6, fallido: 5, intento: 4, en_entrega: 3, en_oficina: 2, otro: 1 };

/** Una fila por guía: la más avanzada. */
export function unaPorGuia(filas: FilaSilpopack[]): Map<string, FilaSilpopack> {
  const mapa = new Map<string, FilaSilpopack>();
  for (const f of filas) {
    const guia = f.guia.trim().toUpperCase();
    if (!guia) continue;
    const previa = mapa.get(guia);
    if (!previa || PESO[clasificarEstado(f.estado)] > PESO[clasificarEstado(previa.estado)]) mapa.set(guia, { ...f, guia });
  }
  return mapa;
}

const clave = (t: string) => sinTildes(t).toUpperCase();

/** Lee las filas de un Excel descargado de Silpopack (cualquier pestaña: Todos, Entregados…). */
export function filasDesdeTabla(tabla: string[][]): FilaSilpopack[] | { error: string } {
  const indice = tabla.slice(0, 10).findIndex((fila) => {
    const t = fila.map(clave);
    return t.includes("CODIGO") && t.includes("ESTADO");
  });
  if (indice < 0) return { error: "Ese Excel no trae las columnas CÓDIGO y ESTADO. Descárguelo de Silpopack (Envíos → Todos → Página actual)." };
  const titulos = tabla[indice].map(clave);
  const col = (nombre: string) => titulos.indexOf(nombre);
  const [cGuia, cEstado, cEmpleado, cRepartidor, cTerminado] = ["CODIGO", "ESTADO", "EMPLEADO", "REPARTIDOR ACTUAL", "TERMINADO"].map(col);
  const valor = (fila: string[], c: number) => (c < 0 ? "" : String(fila[c] ?? "").trim());
  return tabla
    .slice(indice + 1)
    .map((fila) => ({
      guia: valor(fila, cGuia),
      estado: valor(fila, cEstado),
      empleado: valor(fila, cEmpleado),
      repartidorActual: valor(fila, cRepartidor),
      terminado: valor(fila, cTerminado),
    }))
    .filter((f) => f.guia && f.estado);
}

export interface PaqueteActual {
  id: string;
  numero_guia: string;
  estado: string;
  repartidor_asignado_id: string | null;
  datos_listado: Record<string, unknown> | null;
  /** Por qué se devolvió (solo si está devuelto). */
  motivo_devolucion?: string | null;
}

export type EstadoNuevo = "entregado" | "intento_fallido" | "devuelto";

export interface CambioPaquete {
  id: string;
  guia: string;
  /** Estado nuevo en Courier Local; undefined = solo se anota lo que dice Silpopack. */
  estado?: EstadoNuevo;
  /** Lo que dice Silpopack, para guardarlo en datos_listado. */
  silpopack: { SILPOPACK_ESTADO: string; SILPOPACK_EMPLEADO: string; SILPOPACK_REPARTIDOR: string; SILPOPACK_TERMINADO: string };
}

export interface RepartidorDistinto {
  id: string;
  guia: string;
  /** Repartidor asignado en Courier Local. */
  aqui: string | null;
  /** Repartidor que lo tiene en Silpopack (ya traducido a Courier Local), o null si no se reconoce el nombre. */
  alla: string | null;
  /** Nombre tal como lo pone Silpopack. */
  nombreSilpopack: string;
}

export interface PlanSilpopack {
  cambios: CambioPaquete[];
  distintos: RepartidorDistinto[];
  entregados: number;
  intentos: number;
  fallidos: number;
  /** Guías de Silpopack que están en Courier Local. */
  encontrados: number;
}

const CERRADOS = new Set(["entregado", "devuelto", "rechazado"]);
const EN_CAMINO = new Set(["recibido", "notificado", "confirmado", "en_ruta"]);
const vacio = (t: string) => !t || t === "-";

/**
 * Qué cambiar en cada paquete según Silpopack. No reabre un paquete cerrado y no cambia el
 * repartidor (eso lo decide la oficina): solo avisa cuando el de Silpopack es otro.
 * Única excepción: un paquete que el cierre automático de medianoche devolvió "por falta de respuesta"
 * (sin_respuesta_destinatario) y que Silpopack dice que SÍ se entregó, pasa a entregado: se entregó
 * después de la última lectura y antes del cierre.
 */
export function planificar(
  paquetes: PaqueteActual[],
  filas: Map<string, FilaSilpopack>,
  resolverRepartidor: (nombreSilpopack: string) => string | null
): PlanSilpopack {
  const plan: PlanSilpopack = { cambios: [], distintos: [], entregados: 0, intentos: 0, fallidos: 0, encontrados: 0 };
  for (const p of paquetes) {
    const fila = filas.get(p.numero_guia.trim().toUpperCase());
    if (!fila) continue;
    plan.encontrados++;
    const tipo = clasificarEstado(fila.estado);

    let estado: EstadoNuevo | undefined;
    if (p.estado === "devuelto" && p.motivo_devolucion === "sin_respuesta_destinatario") {
      if (tipo === "entregado") estado = "entregado";
    } else if (!CERRADOS.has(p.estado)) {
      if (tipo === "entregado") estado = "entregado";
      else if (tipo === "fallido") estado = "devuelto";
      else if (tipo === "intento" && EN_CAMINO.has(p.estado)) estado = "intento_fallido";
    }
    if (estado === "entregado") plan.entregados++;
    if (estado === "devuelto") plan.fallidos++;
    if (estado === "intento_fallido") plan.intentos++;

    const silpopack = {
      SILPOPACK_ESTADO: fila.estado,
      SILPOPACK_EMPLEADO: vacio(fila.empleado) ? "" : fila.empleado,
      SILPOPACK_REPARTIDOR: vacio(fila.repartidorActual) ? "" : fila.repartidorActual,
      SILPOPACK_TERMINADO: vacio(fila.terminado) ? "" : fila.terminado,
    };
    const antes = p.datos_listado ?? {};
    const cambiaAnotacion = (Object.keys(silpopack) as (keyof typeof silpopack)[]).some((k) => (antes[k] ?? "") !== silpopack[k]);
    if (estado || cambiaAnotacion) plan.cambios.push({ id: p.id, guia: p.numero_guia, estado, silpopack });

    // Lo tiene otro repartidor en Silpopack: el cliente puede tener el teléfono equivocado
    if (!CERRADOS.has(p.estado) && !estado && !vacio(fila.repartidorActual)) {
      const alla = resolverRepartidor(fila.repartidorActual);
      if (alla !== p.repartidor_asignado_id) {
        plan.distintos.push({ id: p.id, guia: p.numero_guia, aqui: p.repartidor_asignado_id, alla, nombreSilpopack: fila.repartidorActual });
      }
    }
  }
  return plan;
}
