import Link from "next/link";
import { FilaCliente, VISTAS } from "@/components/ConversacionesEnVivo";
import type { EstadoConversacion } from "@/lib/enVivo";
import { cargarEnVivo } from "@/lib/enVivoDatos";
import { createClient } from "@/lib/supabase/server";
import { Refrescar } from "./Refrescar";

export default async function PaginaEnVivo({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver = "todos" } = await searchParams;
  const supabase = await createClient();
  const { filas, enCola } = await cargarEnVivo(supabase);
  const cuenta = (e: EstadoConversacion) => filas.filter((f) => f.estado === e).length;
  const visibles = ver === "todos" ? filas : filas.filter((f) => f.estado === ver);

  const tarjetas = [
    { texto: "Avisados hoy", valor: filas.length },
    { texto: "Respondieron", valor: filas.filter((f) => f.ultimoDelCliente).length },
    { texto: "Confirmados", valor: cuenta("confirmado") },
    { texto: "Con ubicación", valor: filas.filter((f) => f.ubicacion).length },
    { texto: "Necesitan atención", valor: cuenta("atencion"), alerta: true },
    { texto: "En cola por avisar", valor: enCola },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">En vivo</h1>
          <p className="text-sm text-tinta-2">Las conversaciones de WhatsApp de hoy, cliente por cliente, con lo que respondió cada uno.</p>
        </div>
        <Refrescar />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tarjetas.map((t) => (
          <div key={t.texto} className={`rounded-xl border bg-tarjeta px-4 py-3 ${t.alerta && t.valor > 0 ? "border-rojo" : "border-linea"}`}>
            <div className={`text-2xl font-semibold ${t.alerta && t.valor > 0 ? "text-rojo" : ""}`}>{t.valor}</div>
            <div className="text-xs text-tinta-2">{t.texto}</div>
          </div>
        ))}
      </div>

      <nav aria-label="Filtrar" className="deslizable flex gap-1">
        {VISTAS.map((v) => {
          const n = v.clave === "todos" ? filas.length : cuenta(v.clave);
          return (
            <Link
              key={v.clave}
              href={v.clave === "todos" ? "/en-vivo" : `/en-vivo?ver=${v.clave}`}
              aria-current={ver === v.clave ? "page" : undefined}
              className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium ${ver === v.clave ? "bg-tinta text-white" : "border border-linea bg-tarjeta hover:bg-linea/50"}`}
            >
              {v.texto} ({n})
            </Link>
          );
        })}
      </nav>

      {visibles.length === 0 ? (
        <p className="rounded-xl border border-linea bg-tarjeta px-4 py-6 text-center text-sm text-tinta-2">
          {filas.length === 0 ? "Hoy todavía no se ha avisado a nadie." : "Nadie en este grupo."}
        </p>
      ) : (
        <ul className="space-y-2">
          {visibles.map((f) => (
            <FilaCliente key={f.telefono} fila={f} mostrarRepartidor />
          ))}
        </ul>
      )}
    </div>
  );
}
