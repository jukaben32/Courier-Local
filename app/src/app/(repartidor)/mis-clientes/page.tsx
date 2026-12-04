import Link from "next/link";
import { RefrescarAuto } from "@/components/RefrescarAuto";
import { FilaCliente, VISTAS } from "@/components/ConversacionesEnVivo";
import type { EstadoConversacion } from "@/lib/enVivo";
import { cargarEnVivoRepartidor } from "@/lib/enVivoDatos";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lo que han respondido los clientes de la ruta de este repartidor, igual que "En vivo" de la oficina. */
export default async function PaginaEnVivoRepartidor({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver = "todos" } = await searchParams;
  const supabase = await createClient();
  const filas = await cargarEnVivoRepartidor(supabase);
  const cuenta = (e: EstadoConversacion) => filas.filter((f) => f.estado === e).length;
  const visibles = ver === "todos" ? filas : filas.filter((f) => f.estado === ver);

  return (
    <div className="space-y-4">
      <RefrescarAuto cadaSegundos={10} />
      <div>
        <h1 className="text-2xl font-semibold">En vivo</h1>
        <p className="text-sm text-tinta-2">Lo que te han respondido tus clientes por WhatsApp hoy. Toca uno para ver la conversación.</p>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-linea bg-tarjeta px-2 py-3">
          <div className="text-2xl font-semibold">{filas.filter((f) => f.ultimoDelCliente).length}</div>
          <div className="text-xs text-tinta-2">Respondieron</div>
        </div>
        <div className="rounded-xl border border-linea bg-tarjeta px-2 py-3">
          <div className="text-2xl font-semibold text-verde">{cuenta("confirmado")}</div>
          <div className="text-xs text-tinta-2">Confirmados</div>
        </div>
        <div className={`rounded-xl border bg-tarjeta px-2 py-3 ${cuenta("atencion") > 0 ? "border-rojo" : "border-linea"}`}>
          <div className={`text-2xl font-semibold ${cuenta("atencion") > 0 ? "text-rojo" : ""}`}>{cuenta("atencion")}</div>
          <div className="text-xs text-tinta-2">Necesitan atención</div>
        </div>
      </div>

      <nav aria-label="Filtrar" className="deslizable flex gap-1">
        {VISTAS.map((v) => {
          const n = v.clave === "todos" ? filas.length : cuenta(v.clave);
          return (
            <Link
              key={v.clave}
              href={v.clave === "todos" ? "/mis-clientes" : `/mis-clientes?ver=${v.clave}`}
              aria-current={ver === v.clave ? "page" : undefined}
              className={`shrink-0 rounded-md px-3 py-2 text-sm font-medium ${ver === v.clave ? "bg-tinta text-white" : "border border-linea bg-tarjeta"}`}
            >
              {v.texto} ({n})
            </Link>
          );
        })}
      </nav>

      {visibles.length === 0 ? (
        <p className="rounded-xl border border-linea bg-tarjeta px-4 py-6 text-center text-sm text-tinta-2">
          {filas.length === 0 ? "Todavía no hay conversaciones de tu ruta hoy." : "Nadie en este grupo."}
        </p>
      ) : (
        <ul className="space-y-2">
          {visibles.map((f) => (
            <FilaCliente key={f.telefono} fila={f} />
          ))}
        </ul>
      )}
    </div>
  );
}
