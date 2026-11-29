"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { agregarRepartidor, type EstadoAgregar } from "./agregar-actions";

const campo = "w-full rounded-lg border border-linea bg-tarjeta px-3 py-3 text-base";

/** Botón "Agregar repartidor": abre un formulario corto con nombre y teléfono. */
export function AgregarRepartidor({ esDueno }: { esDueno: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, pendiente] = useActionState<EstadoAgregar, FormData>(agregarRepartidor, {});

  return (
    <section className="rounded-xl border border-linea bg-tarjeta p-4">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="rounded-lg bg-acento px-5 py-3 text-base font-semibold text-[#1a0900]"
      >
        {abierto ? "Cerrar" : "➕ Agregar repartidor"}
      </button>

      {abierto && (
        <form action={enviar} className="mt-4 grid items-end gap-3 sm:grid-cols-[1.2fr_1fr_auto]">
          <label className="text-sm font-medium">
            Nombre
            <input name="nombre" required maxLength={80} autoFocus className={`${campo} mt-1`} />
          </label>
          <label className="text-sm font-medium">
            Teléfono
            <input name="telefono" required inputMode="tel" placeholder="809-000-0000" className={`${campo} mt-1`} />
          </label>
          <button disabled={pendiente} className="rounded-lg bg-tinta px-5 py-3 font-semibold text-white disabled:opacity-60">
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
        </form>
      )}

      {estado.error && <p role="alert" className="mt-3 text-sm font-medium text-rojo">{estado.error}</p>}
      {estado.mensaje && (
        <p role="status" className="mt-3 text-sm font-medium text-verde">
          {estado.mensaje}{" "}
          {esDueno && (
            <Link href="/usuarios" className="underline">
              Crear su usuario para que entre a ver su ruta
            </Link>
          )}
        </p>
      )}
    </section>
  );
}
