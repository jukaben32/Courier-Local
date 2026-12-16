"use client";

import { useActionState } from "react";
import { actualizarConExcel, type EstadoSilpopackExcel } from "./silpopack-actions";

export function ActualizarConExcel() {
  const [estado, enviar, pendiente] = useActionState<EstadoSilpopackExcel, FormData>(actualizarConExcel, {});
  return (
    <details className="rounded-lg border border-linea p-3">
      <summary className="cursor-pointer text-sm font-semibold">Actualizar a mano con un Excel de Silpopack</summary>
      <p className="mt-2 text-sm text-tinta-2">
        En Silpopack: <b>Envíos → Todos</b>, «Mostrar 250» y el botón <b>Página actual</b>. Suba aquí ese Excel.
      </p>
      <form action={enviar} className="mt-2 flex flex-wrap items-center gap-3">
        <input type="file" name="archivo" accept=".xlsx" required className="text-sm" />
        <button disabled={pendiente} className="rounded-lg bg-tinta px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pendiente ? "Actualizando…" : "Actualizar"}
        </button>
      </form>
      {estado.error && <p role="alert" className="mt-2 text-sm font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && <p role="status" className="mt-2 text-sm font-medium text-verde">{estado.mensaje}</p>}
    </details>
  );
}
