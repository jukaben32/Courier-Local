"use client";

import { useActionState, useState } from "react";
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

/**
 * Botón que manda los avisos: primero pregunta, porque son mensajes reales que no se pueden deshacer.
 * Con repartidor, solo los de él; sin repartidor, los de todos.
 */
export function BotonEnviarAvisos({
  listos,
  bloqueo,
  repartidorId,
  nombre,
}: {
  listos: number;
  bloqueo: string | null;
  repartidorId?: string;
  nombre?: string;
}) {
  const [estado, enviar, pendiente] = useActionState<EstadoReparto, FormData>(enviarAvisosReparto, {});
  const [preguntando, setPreguntando] = useState(false);
  const de = nombre ? ` de ${nombre.split(" ")[0]}` : "";
  const grande = !repartidorId;
  const clase = grande ? "rounded-xl px-6 py-4 text-lg font-bold" : "rounded-lg px-4 py-2 text-sm font-semibold";

  return (
    <form
      action={(datos) => {
        setPreguntando(false);
        enviar(datos);
      }}
      className="space-y-2"
    >
      {repartidorId && <input type="hidden" name="repartidorId" value={repartidorId} />}
      {preguntando ? (
        <div role="alertdialog" aria-label="Confirmar envío" className="space-y-2 rounded-xl border-2 border-acento bg-acento/10 p-3">
          <p className="font-semibold">
            Se enviarán {listos} {listos === 1 ? "mensaje real" : "mensajes reales"} de WhatsApp a los clientes{de}. No se puede deshacer. ¿Enviar?
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="rounded-lg bg-acento px-5 py-2.5 font-bold text-[#1a0900]">Sí, enviar</button>
            <button type="button" onClick={() => setPreguntando(false)} className="rounded-lg border border-linea bg-tarjeta px-5 py-2.5 font-semibold">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPreguntando(true)}
          disabled={pendiente || listos === 0 || bloqueo !== null}
          className={`${clase} bg-acento text-[#1a0900] disabled:opacity-50 ${grande ? "w-full sm:w-auto" : ""}`}
        >
          {pendiente ? "Enviando…" : grande ? `Enviar avisos a todos (${listos})` : `Enviar avisos${de} (${listos})`}
        </button>
      )}
      {grande && bloqueo && <p className="text-sm font-medium text-[#8a6200]">{bloqueo}</p>}
      {estado.error && <p role="alert" className="text-sm font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && <p role="status" className="text-sm font-medium text-verde">{estado.mensaje}</p>}
    </form>
  );
}
