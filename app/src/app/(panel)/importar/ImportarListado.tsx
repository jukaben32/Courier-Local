"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { elegirRepartidor } from "@/lib/asignacion";
import type { SectorOpcion } from "../recibir/FormularioRecibir";
import { importarListado, revisarListado, type EstadoImportacion, type EstadoRevision, type FilaRevisada } from "./actions";

interface Ajuste {
  incluir: boolean;
  sectorId: string;
  voluminoso: boolean;
}

const ESTADO_INICIAL: EstadoRevision = {};

function ajustesIniciales(filas: FilaRevisada[]): Record<string, Ajuste> {
  return Object.fromEntries(filas.map((f) => [`${f.fila}`, { incluir: f.motivo === null, sectorId: f.sectorId, voluminoso: false }]));
}

export function ImportarListado({ sectores }: { sectores: SectorOpcion[] }) {
  const [revision, revisar, revisando] = useActionState(revisarListado, ESTADO_INICIAL);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ajustes, setAjustes] = useState<Record<string, Ajuste>>({});
  const [resultado, setResultado] = useState<EstadoImportacion | null>(null);
  const [importando, iniciar] = useTransition();
  // Quién lleva los paquetes: como los asignó Silpopack (si el listado lo trae), por sector, o uno para todo el archivo
  const [usarListado, setUsarListado] = useState(true);
  const [mapa, setMapa] = useState<Record<string, string>>({});
  const [todos, setTodos] = useState("");

  // Cada revisión nueva arranca con lo que se reconoció solo
  const [ultimaRevision, setUltimaRevision] = useState(revision);
  if (revision !== ultimaRevision) {
    setUltimaRevision(revision);
    setAjustes(ajustesIniciales((revision.filas ?? []).filter((f) => !f.repetida)));
    setMapa(Object.fromEntries((revision.nombresListado ?? []).map((n) => [n.nombre, n.sugerido ?? ""])));
    setUsarListado((revision.nombresListado ?? []).length > 0);
    setTodos("");
    setResultado(null);
  }

  const todas = revision.filas ?? [];
  const repetidas = todas.filter((f) => f.repetida);
  const filas = todas.filter((f) => !f.repetida);
  const cambiar = (fila: number, cambio: Partial<Ajuste>) =>
    setAjustes((actual) => ({ ...actual, [`${fila}`]: { ...actual[`${fila}`], ...cambio } }));

  const aImportar = filas.filter((f) => f.motivo === null && ajustes[`${f.fila}`]?.incluir);
  const sinSector = aImportar.filter((f) => !ajustes[`${f.fila}`]?.sectorId).length;
  const conError = filas.filter((f) => f.motivo !== null).length;
  const nombresListado = revision.nombresListado ?? [];
  const hayListado = nombresListado.length > 0;
  /** El repartidor ya decidido para la fila (Silpopack o "todos"); null = se reparte por sector. */
  const decidido = (f: FilaRevisada): string | null => todos || (hayListado && usarListado && f.repartidorListado ? mapa[f.repartidorListado] || null : null);
  const repetidasConRepartidor = repetidas.filter((f) => decidido(f) !== null).length;
  const sinElegir = hayListado && usarListado && !todos ? nombresListado.filter((n) => !mapa[n.nombre]) : [];

  // El mismo reparto que hará el servidor al importar (en el orden del listado), para verlo antes
  const reparto = (() => {
    const asignacion = revision.asignacion;
    const porFila: Record<string, string | null> = {};
    const conteo = new Map<string, number>();
    if (!asignacion) return { porFila, resumen: [] as { nombre: string; cantidad: number }[], sinRuta: 0, sectoresSinRuta: [] as string[] };

    const carga = { ...asignacion.carga };
    let sinRuta = 0;
    const sectoresSinRuta = new Set<string>();
    for (const f of aImportar) {
      const ajuste = ajustes[`${f.fila}`];
      const sector = ajuste.sectorId;
      const duenos = sector ? (asignacion.duenos[sector] ?? []) : [];
      const id = decidido(f) ?? elegirRepartidor({
        voluminoso: ajuste.voluminoso,
        administradorId: asignacion.administradorId,
        duenosDelSector: duenos,
        cargaActual: carga,
      });
      porFila[`${f.fila}`] = id;
      if (id) {
        carga[id] = (carga[id] ?? 0) + 1;
        conteo.set(id, (conteo.get(id) ?? 0) + 1);
      } else {
        sinRuta++;
        if (sector && !ajuste.voluminoso && !decidido(f)) sectoresSinRuta.add(sectores.find((s) => s.id === sector)?.nombre ?? sector);
      }
    }
    const resumen = [...conteo].map(([id, cantidad]) => ({ nombre: asignacion.nombres[id] ?? "—", cantidad })).sort((a, b) => b.cantidad - a.cantidad);
    return { porFila, resumen, sinRuta, sectoresSinRuta: [...sectoresSinRuta] };
  })();

  function confirmar() {
    if (!archivo) return;
    const datos = new FormData();
    datos.set("archivo", archivo);
    datos.set("ajustes", JSON.stringify(ajustes));
    datos.set("reparto", JSON.stringify({ todos, usarListado: hayListado && usarListado, mapa }));
    iniciar(async () => setResultado(await importarListado(datos)));
  }

  const zonas = [...new Set(sectores.map((s) => s.zona))];

  if (resultado && !resultado.error) {
    return (
      <div className="space-y-4 rounded-xl border border-linea bg-tarjeta p-5">
        <p className="text-xl font-semibold text-verde">{resultado.importadas} paquetes importados</p>
        {!!resultado.actualizadas && (
          <p className="text-sm font-medium text-verde">{resultado.actualizadas} que ya estaban registrados recibieron su repartidor.</p>
        )}
        {!!resultado.yaRegistradas && <p className="text-sm text-tinta-2">{resultado.yaRegistradas} ya estaban registrados.</p>}
        {!!resultado.avisadosConOtro?.length && (
          <div className="rounded-lg border border-ambar/50 bg-ambar/10 p-3 text-sm text-[#8a6200]">
            <p className="font-medium">
              {resultado.avisadosConOtro.length} ya tenían aviso con otro repartidor y no se cambiaron solos. Si de verdad cambian, pásalos en
              Revisar y avisar (el cliente recibe el número nuevo):
            </p>
            <ul className="mt-1 space-y-0.5">
              {resultado.avisadosConOtro.map((a) => (
                <li key={a.guia}>
                  <span className="font-mono text-xs">{a.guia}</span> · {a.nombre} → {a.repartidor}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!!resultado.sinRepartidor && (
          <p className="text-sm text-rojo">{resultado.sinRepartidor} quedaron sin repartidor (sin sector o sector sin ruta): asígnalos en Revisar y avisar.</p>
        )}
        {!!resultado.omitidas?.length && (
          <div>
            <p className="text-sm font-medium">No se importaron ({resultado.omitidas.length}):</p>
            <ul className="mt-1 space-y-1 text-sm text-tinta-2">
              {resultado.omitidas.map((o) => (
                <li key={o.fila}>
                  Fila {o.fila} · <span className="font-mono text-xs">{o.guia || "—"}</span> · {o.motivo}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <Link href="/reparto" className="rounded-lg bg-tinta px-4 py-2.5 font-semibold text-white hover:bg-tinta/90">
            Revisar el reparto y enviar avisos
          </Link>
          <button type="button" onClick={() => setResultado(null)} className="rounded-lg border border-linea px-4 py-2.5 font-semibold">
            Ver la vista previa otra vez
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form action={revisar} className="flex flex-wrap items-end gap-3 rounded-xl border border-linea bg-tarjeta p-5">
        <div className="min-w-0 flex-1">
          <label htmlFor="archivo" className="mb-1 block text-sm font-medium">Archivo del listado (.xlsx)</label>
          <input
            id="archivo"
            name="archivo"
            type="file"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            className="w-full rounded-lg border border-linea bg-tarjeta px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" disabled={revisando} className="rounded-lg bg-tinta px-4 py-2.5 font-semibold text-white hover:bg-tinta/90 disabled:opacity-60">
          {revisando ? "Leyendo…" : "Revisar listado"}
        </button>
      </form>

      {revision.error && <p role="alert" className="text-sm font-medium text-rojo">{revision.error}</p>}
      {resultado?.error && <p role="alert" className="text-sm font-medium text-rojo">{resultado.error}</p>}

      {todas.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <span className="font-semibold">{aImportar.length}</span> nuevos listos para importar
              {sinSector > 0 && <span className="text-tinta-2"> · {sinSector} sin sector</span>}
              {conError > 0 && <span className="text-rojo"> · {conError} con problemas</span>}
              {repetidas.length > 0 && <span className="text-tinta-2"> · {repetidas.length} ya registrados</span>}
            </p>
            <button
              type="button"
              onClick={confirmar}
              disabled={importando || (aImportar.length === 0 && repetidasConRepartidor === 0) || !archivo || sinElegir.length > 0}
              className="rounded-lg bg-acento px-4 py-2.5 font-semibold text-[#1a0900] hover:bg-acento/90 disabled:opacity-50"
            >
              {importando
                ? "Importando…"
                : aImportar.length > 0
                  ? `Importar ${aImportar.length} paquetes`
                  : `Poner repartidor a ${repetidasConRepartidor} paquetes`}
            </button>
          </div>

          <section className="space-y-3 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Quién lleva los paquetes">
            <h2 className="text-lg font-semibold">¿Quién lleva estos paquetes?</h2>
            {hayListado ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={usarListado}
                  onClick={() => setUsarListado(true)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${usarListado ? "bg-tinta text-white" : "border border-linea"}`}
                >
                  Como los asignó Silpopack
                </button>
                <button
                  type="button"
                  aria-pressed={!usarListado}
                  onClick={() => setUsarListado(false)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold ${!usarListado ? "bg-tinta text-white" : "border border-linea"}`}
                >
                  Por sectores
                </button>
              </div>
            ) : (
              <p className="text-sm text-tinta-2">
                Este listado todavía no trae el repartidor de Silpopack: se reparte por sectores. Cuando ya los hayan asignado allá, descárgalo otra vez e impórtalo: cada paquete tomará su repartidor.
              </p>
            )}

            {hayListado && usarListado && !todos && (
              <div className="space-y-2">
                <p className="text-sm text-tinta-2">Confirma una vez a quién corresponde cada nombre de Silpopack. La próxima vez se recuerda solo.</p>
                <ul className="divide-y divide-linea rounded-lg border border-linea">
                  {nombresListado.map((n) => (
                    <li key={n.nombre} className="grid items-center gap-2 px-3 py-2 sm:grid-cols-[1fr_16rem]">
                      <span>
                        <span className="font-medium">{n.nombre}</span> <span className="text-sm text-tinta-2">({n.cantidad} paquetes)</span>
                      </span>
                      <select
                        aria-label={`Repartidor para ${n.nombre}`}
                        value={mapa[n.nombre] ?? ""}
                        onChange={(e) => setMapa((m) => ({ ...m, [n.nombre]: e.target.value }))}
                        className={`rounded-lg border bg-tarjeta px-2 py-2 text-sm ${mapa[n.nombre] ? "border-linea" : "border-rojo/60"}`}
                      >
                        <option value="">— Elige el repartidor —</option>
                        {(revision.repartidores ?? []).map((r) => (
                          <option key={r.id} value={r.id}>{r.nombre}</option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
                {sinElegir.length > 0 && (
                  <p role="alert" className="rounded-lg bg-rojo/10 px-3 py-2 text-sm font-semibold text-rojo">
                    Falta elegir a quién corresponde: {sinElegir.map((n) => n.nombre).join(", ")}. Sin eso no se puede importar (los clientes recibirían el teléfono de otro repartidor).
                  </p>
                )}
              </div>
            )}

            <label className="block max-w-md text-sm font-medium">
              O todo este archivo es de un solo repartidor:
              <select value={todos} onChange={(e) => setTodos(e.target.value)} className="mt-1 w-full rounded-lg border border-linea bg-tarjeta px-2 py-2 text-sm">
                <option value="">— No, cada uno el suyo —</option>
                {(revision.repartidores ?? []).map((r) => (
                  <option key={r.id} value={r.id}>{r.nombre}</option>
                ))}
              </select>
            </label>
            {repetidasConRepartidor > 0 && (
              <p className="text-sm font-medium text-verde">
                {repetidasConRepartidor} paquetes que ya estaban registrados recibirán su repartidor (los ya avisados no se cambian solos).
              </p>
            )}
          </section>

          {aImportar.length > 0 && (
            <section className="space-y-2 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Reparto previsto">
              <h2 className="text-sm font-semibold">Así se repartirían</h2>
              <ul className="flex flex-wrap gap-2 text-sm">
                {reparto.resumen.map((r) => (
                  <li key={r.nombre} className="rounded-full bg-verde/10 px-3 py-1 text-verde">
                    <b className="tabular-nums">{r.cantidad}</b> {r.nombre}
                  </li>
                ))}
                {reparto.sinRuta > 0 && (
                  <li className="rounded-full bg-rojo/10 px-3 py-1 font-medium text-rojo">
                    <b className="tabular-nums">{reparto.sinRuta}</b> sin repartidor
                  </li>
                )}
              </ul>
              {reparto.sectoresSinRuta.length > 0 && (
                <p className="text-sm text-rojo">
                  Estos sectores no tienen repartidor asignado: {reparto.sectoresSinRuta.join(", ")}. Asígnalos en Repartidores o
                  elige otro sector abajo.
                </p>
              )}
            </section>
          )}

          {filas.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-linea bg-tarjeta">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-linea text-xs uppercase text-tinta-2">
                  <tr>
                    <th className="px-3 py-2">Incluir</th>
                    <th className="px-3 py-2">Fila</th>
                    <th className="px-3 py-2">Guía</th>
                    <th className="px-3 py-2">Cliente</th>
                    <th className="px-3 py-2">Dirección</th>
                    <th className="px-3 py-2">Sector</th>
                    <th className="px-3 py-2">Repartidor</th>
                    <th className="px-3 py-2">Grande</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {filas.map((f) => {
                    const ajuste = ajustes[`${f.fila}`];
                    if (!ajuste) return null;
                    const bloqueada = f.motivo !== null;
                    const repartidorId = reparto.porFila[`${f.fila}`];
                    return (
                      <tr key={f.fila} className={bloqueada ? "bg-rojo/5" : ajuste.incluir ? "" : "opacity-50"}>
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Incluir fila ${f.fila}`}
                            checked={ajuste.incluir}
                            disabled={bloqueada}
                            onChange={(e) => cambiar(f.fila, { incluir: e.target.checked })}
                            className="size-4 accent-[#f26a1b]"
                          />
                        </td>
                        <td className="px-3 py-2 text-tinta-2">{f.fila}</td>
                        <td className="px-3 py-2 font-mono text-xs">{f.guia || "—"}</td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{f.nombre || "—"}</div>
                          <div className="text-xs text-tinta-2">{f.telefono}</div>
                          {f.cedula && <div className="text-xs text-tinta-2">Cédula {f.cedula}</div>}
                          {f.motivo && <div className="text-xs font-medium text-rojo">{f.motivo}</div>}
                        </td>
                        <td className="max-w-64 px-3 py-2 text-xs">{f.direccion || "—"}</td>
                        <td className="px-3 py-2">
                          <select
                            aria-label={`Sector de la fila ${f.fila}`}
                            value={ajuste.sectorId}
                            disabled={bloqueada}
                            onChange={(e) => cambiar(f.fila, { sectorId: e.target.value })}
                            className={`w-48 rounded-md border bg-tarjeta px-2 py-1.5 text-xs ${ajuste.sectorId ? "border-linea" : "border-rojo/60"}`}
                          >
                            <option value="">Sin sector</option>
                            {zonas.map((zona) => (
                              <optgroup key={zona} label={zona}>
                                {sectores.filter((s) => s.zona === zona).map((s) => (
                                  <option key={s.id} value={s.id}>{s.nombre}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          {f.sectorListado && <div className="mt-0.5 text-xs text-tinta-2">Listado: {f.sectorListado}</div>}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {bloqueada || !ajuste.incluir ? (
                            "—"
                          ) : repartidorId ? (
                            <span className="font-medium">{revision.asignacion?.nombres[repartidorId] ?? "—"}</span>
                          ) : (
                            <span className="font-medium text-rojo">Sin repartidor</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Paquete grande, fila ${f.fila}`}
                            checked={ajuste.voluminoso}
                            disabled={bloqueada}
                            onChange={(e) => cambiar(f.fila, { voluminoso: e.target.checked })}
                            className="size-4 accent-[#f26a1b]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {repetidas.length > 0 && (
            <details className="rounded-xl border border-linea bg-tarjeta px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-tinta-2">
                {repetidas.length} ya registrados (el listado de la oficina es acumulado)
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-tinta-2">
                {repetidas.map((f) => (
                  <li key={f.fila}>
                    <span className="font-mono">{f.guia}</span> · {f.nombre}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
