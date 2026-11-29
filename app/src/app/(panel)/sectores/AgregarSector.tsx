"use client";

import { useActionState } from "react";
import { agregarSector, type EstadoSector } from "./actions";

const campo = "w-full rounded-lg border border-linea bg-tarjeta px-3 py-3 text-base";

export function AgregarSector({ zonas }: { zonas: { id: string; nombre: string }[] }) {
  const [estado, enviar, pendiente] = useActionState<EstadoSector, FormData>(agregarSector, {});
  return (
    <details className="rounded-xl border border-linea bg-tarjeta p-4">
      <summary className="cursor-pointer font-semibold">➕ Agregar un sector que falta</summary>
      <form action={enviar} className="mt-3 grid items-end gap-3 sm:grid-cols-[1.4fr_1fr_auto]">
        <label className="text-sm font-medium">
          Nombre (como viene en el listado)
          <input name="nombre" required maxLength={80} className={`${campo} mt-1`} />
        </label>
        <label className="text-sm font-medium">
          Zona
          <select name="zonaId" required defaultValue="" className={`${campo} mt-1`}>
            <option value="" disabled>Elige…</option>
            {zonas.map((z) => (
              <option key={z.id} value={z.id}>{z.nombre}</option>
            ))}
          </select>
        </label>
        <button disabled={pendiente} className="rounded-lg bg-tinta px-5 py-3 font-semibold text-white disabled:opacity-60">
          {pendiente ? "Guardando…" : "Guardar"}
        </button>
      </form>
      {estado.error && <p role="alert" className="mt-2 text-sm font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && <p role="status" className="mt-2 text-sm font-medium text-verde">{estado.mensaje}</p>}
    </details>
  );
}
