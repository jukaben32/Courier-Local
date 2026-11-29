"use client";

import { useActionState } from "react";
import { enviarAvisosReparto, moverPaquetes, type EstadoReparto } from "./actions";

export interface OpcionRepartidor {
  id: string;
  nombre: string;
}

/** Lista para pasar paquetes a otro repartidor: al elegir, se guarda sola. */
export function MoverA({
  ids,
  actual,
  repartidores,
  texto,
  grande = false,
}: {
  ids: string[];
  actual: string | null;
  repartidores: OpcionRepartidor[];
  texto: string;
  grande?: boolean;
}) {
  const [estado, enviar, pendiente] = useActionState<EstadoReparto, FormData>(moverPaquetes, {});
  return (
    <form action={enviar} className="min-w-0">
      <input type="hidden" name="ids" value={ids.join(",")} />
      <select
        name="repartidorId"
        defaultValue=""
        disabled={pendiente}
        aria-label={texto}
        onChange={(e) => {
          if (e.currentTarget.value) e.currentTarget.form?.requestSubmit();
        }}
        className={`w-full rounded-lg border border-linea bg-tarjeta px-2 disabled:opacity-60 ${grande ? "py-2 text-sm font-semibold" : "py-1.5 text-sm"}`}
      >
        <option value="" disabled>
          {pendiente ? "Guardando…" : texto}
        </option>
        {repartidores
          .filter((r) => r.id !== actual)
          .map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
      </select>
      {estado.error && <p role="alert" className="mt-1 text-xs font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && <p role="status" className="mt-1 text-xs font-medium text-verde">{estado.mensaje}</p>}
    </form>
  );
}

/** El botón grande que manda los avisos de todos los que están listos. */
export function BotonEnviarAvisos({ listos, bloqueo }: { listos: number; bloqueo: string | null }) {
  const [estado, enviar, pendiente] = useActionState<EstadoReparto>(enviarAvisosReparto, {});
  return (
    <form action={enviar} className="space-y-2">
      <button
        disabled={pendiente || listos === 0 || bloqueo !== null}
        className="w-full rounded-xl bg-acento px-6 py-4 text-lg font-bold text-[#1a0900] disabled:opacity-50 sm:w-auto"
      >
        {pendiente ? "Enviando…" : `Enviar avisos (${listos})`}
      </button>
      {bloqueo && <p className="text-sm font-medium text-[#8a6200]">{bloqueo}</p>}
      {estado.error && <p role="alert" className="text-sm font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && <p role="status" className="text-sm font-medium text-verde">{estado.mensaje}</p>}
    </form>
  );
}
