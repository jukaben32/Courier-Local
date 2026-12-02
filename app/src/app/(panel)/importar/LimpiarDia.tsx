"use client";

import { useState, useTransition } from "react";
import { limpiarDia, type EstadoLimpieza } from "./limpiar-actions";

/** Botón "Empezar de cero": pide confirmación antes de borrar los paquetes del día. */
export function LimpiarDia({ paquetes }: { paquetes: number }) {
  const [preguntando, setPreguntando] = useState(false);
  const [resultado, setResultado] = useState<EstadoLimpieza>({});
  const [trabajando, iniciar] = useTransition();

  return (
    <section className="space-y-3 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Empezar de cero">
      <div>
        <h2 className="text-lg font-semibold">Empezar de cero</h2>
        <p className="text-sm text-tinta-2">
          Borra los {paquetes} paquetes que hay ahora y sus mensajes, para importar el listado nuevo sin mezclar. Se guarda una copia primero. No
          se tocan las listas importadas, los clientes, los repartidores, los sectores ni los usuarios.
        </p>
      </div>

      {preguntando ? (
        <div role="alertdialog" aria-label="Confirmar limpieza" className="space-y-2 rounded-xl border-2 border-rojo/50 bg-rojo/5 p-3">
          <p className="font-semibold">¿Seguro que quieres borrar los {paquetes} paquetes de ahora? Esto no se puede deshacer desde la pantalla.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={trabajando}
              onClick={() =>
                iniciar(async () => {
                  setResultado(await limpiarDia());
                  setPreguntando(false);
                })
              }
              className="rounded-lg bg-rojo px-5 py-2.5 font-bold text-white disabled:opacity-60"
            >
              {trabajando ? "Limpiando…" : "Sí, borrar"}
            </button>
            <button type="button" onClick={() => setPreguntando(false)} disabled={trabajando} className="rounded-lg border border-linea bg-tarjeta px-5 py-2.5 font-semibold">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setResultado({});
            setPreguntando(true);
          }}
          disabled={paquetes === 0}
          className="rounded-lg border border-rojo/60 px-5 py-2.5 font-semibold text-rojo disabled:opacity-40"
        >
          🧹 Limpiar los paquetes de ahora
        </button>
      )}

      {resultado.error && <p role="alert" className="text-sm font-medium text-rojo">{resultado.error}</p>}
      {resultado.mensaje && <p role="status" className="text-sm font-medium text-verde">{resultado.mensaje}</p>}
    </section>
  );
}
