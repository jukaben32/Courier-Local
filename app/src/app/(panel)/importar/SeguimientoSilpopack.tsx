import type { ResumenSilpopack } from "@/lib/silpopackDatos";
import { ActualizarConExcel } from "./ActualizarConExcel";

const HORAS_SIN_ACTUALIZAR = 3;

function haceCuanto(fecha: string, ahora: number): string {
  const minutos = Math.max(0, Math.round((ahora - new Date(fecha).getTime()) / 60000));
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.round(minutos / 60);
  return horas < 24 ? `hace ${horas} h` : `hace ${Math.round(horas / 24)} días`;
}

const hora = (fecha: string) =>
  new Intl.DateTimeFormat("es-DO", { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(fecha));

/** Cuándo se leyó Silpopack por última vez, qué se cerró y qué paquetes tiene otro repartidor allá. */
/** `ahora` en milisegundos (lo pone la página al cargar). */
export function SeguimientoSilpopack({ resumen, ahora }: { resumen: ResumenSilpopack | null; ahora: number }) {
  const viejo = !resumen || ahora - new Date(resumen.fecha).getTime() > HORAS_SIN_ACTUALIZAR * 3600e3;
  return (
    <section className="space-y-3 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Seguimiento con Silpopack">
      <h2 className="text-lg font-semibold">Seguimiento con Silpopack</h2>
      <p className="text-sm text-tinta-2">
        Cada 2 horas (de 10 am a 10 pm) se lee Silpopack: los paquetes entregados allá se cierran aquí solos. No hay que borrar nada: cada día se suma al anterior.
      </p>

      {!resumen ? (
        <p className="text-sm font-medium text-rojo">Todavía no se ha leído Silpopack.</p>
      ) : !resumen.ok ? (
        <p role="alert" className="rounded-lg bg-rojo/10 px-3 py-2 text-sm font-semibold text-rojo">
          {hora(resumen.fecha)}: {resumen.mensaje ?? "No se pudo leer Silpopack."}
        </p>
      ) : (
        <p className={`text-sm ${viejo ? "font-semibold text-rojo" : ""}`}>
          Última lectura: <b>{hora(resumen.fecha)}</b> ({haceCuanto(resumen.fecha, ahora)}{resumen.origen === "excel" ? ", con Excel" : ""}) ·{" "}
          {resumen.encontrados} paquetes revisados · <b>{resumen.entregados}</b> entregados · {resumen.intentos} intentos · {resumen.fallidos} devueltos
          {viejo && " · Hace rato que no se actualiza."}
        </p>
      )}

      {resumen && resumen.distintos.length > 0 && (
        <div className="rounded-lg border border-ambar/50 bg-ambar/10 p-3">
          <p className="text-sm font-semibold">
            {resumen.distintos.length} {resumen.distintos.length === 1 ? "paquete lo tiene" : "paquetes los tiene"} otro repartidor en Silpopack
          </p>
          <p className="mb-2 text-sm text-tinta-2">Al cliente se le dio el teléfono del de aquí. Revise y muévalo en «Revisar y avisar» si hace falta.</p>
          <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
            {resumen.distintos.map((d) => (
              <li key={d.guia}>
                <span className="font-mono">{d.guia}</span> {d.cliente && `· ${d.cliente}`} · aquí: <b>{d.aqui}</b> · Silpopack: <b>{d.alla}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ActualizarConExcel />
    </section>
  );
}
