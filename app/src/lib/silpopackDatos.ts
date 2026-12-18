import "server-only";
import { adivinarRepartidor, type RepartidorAlias } from "./aliasListado";
import { leerAlias } from "./aliasListadoDatos";
import { planificar, unaPorGuia, type FilaSilpopack, type PaqueteActual } from "./silpopack";
import { createAdminClient } from "./supabase/admin";

// Guarda en Courier Local lo que dice Silpopack y deja un resumen de la última actualización
// (archivo pequeño en el depósito privado de los listados, como los demás ajustes).

const DEPOSITO = "listados";
const RUTA = "config/silpopack-ultima.json";
const LOTE = 150;

export interface DistintoVista {
  guia: string;
  cliente: string;
  aqui: string;
  alla: string;
}

export interface ResumenSilpopack {
  /** Cuándo se hizo (ISO). */
  fecha: string;
  origen: "automatico" | "excel";
  ok: boolean;
  mensaje?: string;
  leidas: number;
  encontrados: number;
  entregados: number;
  intentos: number;
  fallidos: number;
  distintos: DistintoVista[];
}

async function guardarResumen(resumen: ResumenSilpopack): Promise<void> {
  const { error } = await createAdminClient()
    .storage.from(DEPOSITO)
    // cacheControl corto: así la pantalla muestra enseguida la última actualización
    .upload(RUTA, new Blob([JSON.stringify(resumen, null, 2)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
      cacheControl: "1",
    });
  if (error) console.error("No se guardó el resumen de Silpopack:", error.message);
}

export async function leerResumenSilpopack(): Promise<ResumenSilpopack | null> {
  const { data } = await createAdminClient().storage.from(DEPOSITO).download(RUTA);
  if (!data) return null;
  try {
    return JSON.parse(await data.text()) as ResumenSilpopack;
  } catch {
    return null;
  }
}

/** La tarea automática no pudo entrar a Silpopack (la sesión venció): se avisa en la pantalla. */
export async function anotarSinSesion(mensaje: string): Promise<void> {
  const anterior = await leerResumenSilpopack();
  await guardarResumen({
    fecha: new Date().toISOString(),
    origen: "automatico",
    ok: false,
    mensaje,
    leidas: 0,
    encontrados: 0,
    entregados: 0,
    intentos: 0,
    fallidos: 0,
    distintos: anterior?.distintos ?? [],
  });
}

/** Pasa a los paquetes de Courier Local lo que dice Silpopack. */
export async function aplicarSilpopack(filas: FilaSilpopack[], origen: ResumenSilpopack["origen"]): Promise<ResumenSilpopack> {
  const admin = createAdminClient();
  const porGuia = unaPorGuia(filas);
  const guias = [...porGuia.keys()];

  const paquetes: (PaqueteActual & { destinatarios: { nombre: string } | null })[] = [];
  for (let i = 0; i < guias.length; i += LOTE) {
    const { data, error } = await admin
      .from("paquetes")
      .select("id, numero_guia, estado, repartidor_asignado_id, datos_listado, motivo_devolucion, destinatarios(nombre)")
      .in("numero_guia", guias.slice(i, i + LOTE));
    if (error) throw new Error("No se pudieron leer los paquetes.");
    paquetes.push(...((data ?? []) as unknown as typeof paquetes));
  }

  const [{ data: repartidoresBD }, alias] = await Promise.all([admin.from("repartidores").select("id, nombre, activo"), leerAlias()]);
  const todos = (repartidoresBD ?? []) as (RepartidorAlias & { activo: boolean })[];
  const activos = todos.filter((r) => r.activo);
  const nombre = new Map(todos.map((r) => [r.id, r.nombre]));
  const plan = planificar(paquetes, porGuia, (n) => adivinarRepartidor(n, activos, alias));

  const ahora = new Date().toISOString();
  const porId = new Map(paquetes.map((p) => [p.id, p]));
  for (const cambio of plan.cambios) {
    const actual = porId.get(cambio.id);
    const datos_listado = { ...(actual?.datos_listado ?? {}), ...cambio.silpopack };
    const fila: Record<string, unknown> = { datos_listado };
    if (cambio.estado) fila.estado = cambio.estado;
    if (cambio.estado === "devuelto") {
      fila.motivo_devolucion = "otro";
      fila.fecha_devolucion = ahora;
    }
    // Devuelto por el cierre automático que sí se entregó: deja de figurar como devuelto
    if (cambio.estado === "entregado" && actual?.estado === "devuelto") {
      fila.motivo_devolucion = null;
      fila.fecha_devolucion = null;
    }
    // Solo si sigue como se leyó (si alguien lo cambió mientras tanto, se respeta)
    const { error } = await admin.from("paquetes").update(fila).eq("id", cambio.id).eq("estado", actual?.estado ?? "");
    if (error) console.error("Silpopack: no se actualizó", cambio.guia, error.message);
  }

  const resumen: ResumenSilpopack = {
    fecha: ahora,
    origen,
    ok: true,
    leidas: porGuia.size,
    encontrados: plan.encontrados,
    entregados: plan.entregados,
    intentos: plan.intentos,
    fallidos: plan.fallidos,
    distintos: plan.distintos.map((d) => ({
      guia: d.guia,
      cliente: porId.get(d.id)?.destinatarios?.nombre ?? "",
      aqui: (d.aqui && nombre.get(d.aqui)) || "(nadie)",
      alla: (d.alla && nombre.get(d.alla)) || `${d.nombreSilpopack} (no reconocido)`,
    })),
  };
  await guardarResumen(resumen);
  return resumen;
}
