import { leerAjustes } from "@/lib/ajustesDatos";
import { leerEstadoEnvio } from "@/lib/estadoEnvioDatos";
import { obtenerUsuarioActual } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import type { SectorOpcion } from "../recibir/FormularioRecibir";
import { EstadoEnvio } from "./EstadoEnvio";
import { FormaDeTrabajo } from "./FormaDeTrabajo";
import { ImportarListado } from "./ImportarListado";
import { LimpiarDia } from "./LimpiarDia";
import { SeguimientoSilpopack } from "./SeguimientoSilpopack";
import { leerResumenSilpopack } from "@/lib/silpopackDatos";

interface Importacion {
  id: string;
  archivo: string;
  total_filas: number;
  importadas: number;
  omitidas: number;
  created_at: string;
}

// Importar 200 o más envíos y guardarlos uno por uno puede pasar de un minuto
export const maxDuration = 120;

export default async function PaginaImportar() {
  const supabase = await createClient();
  const usuario = await obtenerUsuarioActual();
  const ajustes = await leerAjustes();
  const [{ count: totalPaquetes }, { data: sectoresBD }, { data: historial, error: errorHistorial }, estadoEnvio] = await Promise.all([
    supabase.from("paquetes").select("id", { count: "exact", head: true }),
    supabase.from("sectores").select("id, nombre, zonas(nombre)").order("nombre"),
    supabase.from("importaciones").select("id, archivo, total_filas, importadas, omitidas, created_at").order("created_at", { ascending: false }).limit(10),
    leerEstadoEnvio(supabase),
  ]);

  const filas = (sectoresBD ?? []) as unknown as { id: string; nombre: string; zonas: { nombre: string } | null }[];
  const sectores: SectorOpcion[] = filas.map((s) => ({ id: s.id, nombre: s.nombre, zona: s.zonas?.nombre ?? "" }));
  const importaciones = (historial ?? []) as Importacion[];
  const fecha = new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santo_Domingo" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Importar listado</h1>
        <p className="text-sm text-tinta-2">
          Sube el Excel «Listado de envíos en la oficina». Revisa la vista previa y confirma: cada paquete se asigna solo al
          repartidor de su sector. Después envía los avisos desde Paquetes.
        </p>
      </div>

      {errorHistorial && (
        <p role="alert" className="rounded-lg border border-rojo/40 bg-rojo/5 px-4 py-3 text-sm text-rojo">
          Falta preparar la base de datos: aplica <span className="font-mono">base-de-datos/009-importar-listado.sql</span> en Supabase.
        </p>
      )}

      {usuario?.rol === "dueno" && <FormaDeTrabajo escaner={ajustes.escaner} />}

      {estadoEnvio && <EstadoEnvio datos={estadoEnvio} />}

      <ImportarListado sectores={sectores} />

      <SeguimientoSilpopack resumen={await leerResumenSilpopack()} ahora={new Date().getTime()} />

      {usuario?.rol === "dueno" && <LimpiarDia paquetes={totalPaquetes ?? 0} />}

      {importaciones.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Últimas importaciones</h2>
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-tarjeta text-sm">
            {importaciones.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <div className="font-medium">{i.archivo}</div>
                  <div className="text-xs text-tinta-2">{fecha.format(new Date(i.created_at))}</div>
                </div>
                <div className="text-right">
                  <span className="font-semibold text-verde">{i.importadas} importados</span>
                  {i.omitidas > 0 && <span className="ml-2 text-tinta-2">· {i.omitidas} omitidos</span>}
                  <span className="ml-2 text-tinta-2">de {i.total_filas}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
