"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { elegirFormaDeTrabajo } from "./ajustes-actions";

/** Elige cómo trabaja la oficina: solo con la lista de Silpopack (como hoy) o con la lista y además el escáner. */
export function FormaDeTrabajo({ escaner: inicial }: { escaner: boolean }) {
  const [escaner, setEscaner] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const elegir = (valor: boolean) => {
    if (valor === escaner) return;
    setError(null);
    iniciar(async () => {
      const r = await elegirFormaDeTrabajo(valor);
      if (r.error) setError(r.error);
      else setEscaner(valor);
    });
  };

  const opcion = (activa: boolean) =>
    `rounded-xl border-2 p-4 text-left disabled:opacity-60 ${activa ? "border-tinta bg-tinta text-white" : "border-linea bg-tarjeta"}`;

  return (
    <section className="space-y-3 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Forma de trabajo">
      <div>
        <h2 className="text-lg font-semibold">Forma de trabajo</h2>
        <p className="text-sm text-tinta-2">Cómo entran los paquetes y salen los avisos. Se puede cambiar cuando quieras, sin perder nada.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={guardando} aria-pressed={!escaner} onClick={() => elegir(false)} className={opcion(!escaner)}>
          <span className="block text-lg font-semibold">Lista de Silpopack</span>
          <span className="block text-sm opacity-80">Importas la lista, la revisas en «Revisar y avisar» y envías los avisos con confirmación.</span>
        </button>
        <button type="button" disabled={guardando} aria-pressed={escaner} onClick={() => elegir(true)} className={opcion(escaner)}>
          <span className="block text-lg font-semibold">Lista + escáner</span>
          <span className="block text-sm opacity-80">Además aparece el Escáner: al escanear cada paquete ves a qué repartidor va y, si quieres, se avisa al cliente al momento.</span>
        </button>
      </div>
      {escaner && (
        <p className="text-sm">
          El escáner está activo. <Link href="/escanear" className="font-semibold underline">Abrir el escáner</Link>
        </p>
      )}
      {error && <p role="alert" className="text-sm font-medium text-rojo">{error}</p>}
    </section>
  );
}
