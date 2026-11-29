import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { alternarSector } from "./actions";
import { AgregarSector } from "./AgregarSector";

export const dynamic = "force-dynamic";

interface FilaSector {
  id: string;
  nombre: string;
  zonas: { id: string; nombre: string } | null;
  repartidor_sectores: { repartidor_id: string }[];
}

export default async function PaginaSectores({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const soloSin = ver === "sin";
  const supabase = await createClient();
  const [{ data: sectoresDb }, { data: repartidoresDb }, { data: zonasDb }] = await Promise.all([
    supabase.from("sectores").select("id, nombre, zonas(id, nombre), repartidor_sectores(repartidor_id)").order("nombre"),
    supabase.from("repartidores").select("id, nombre").eq("activo", true).eq("rol", "repartidor").order("nombre"),
    supabase.from("zonas").select("id, nombre").order("nombre"),
  ]);

  const repartidores = (repartidoresDb ?? []) as { id: string; nombre: string }[];
  const activos = new Set(repartidores.map((r) => r.id));
  // En los botones va el primer nombre; si dos lo comparten, el nombre completo
  const primero = (n: string) => n.split(" ")[0];
  const repetidos = new Set(repartidores.map((r) => primero(r.nombre)).filter((n, i, t) => t.indexOf(n) !== i));
  const corto = (n: string) => (repetidos.has(primero(n)) ? n : primero(n));
  const todos = (sectoresDb ?? []) as unknown as FilaSector[];
  const llevaAlguien = (s: FilaSector) => s.repartidor_sectores.some((r) => activos.has(r.repartidor_id));
  const sinNadie = todos.filter((s) => !llevaAlguien(s)).length;
  const visibles = soloSin ? todos.filter((s) => !llevaAlguien(s)) : todos;

  const porZona = new Map<string, FilaSector[]>();
  for (const s of visibles) {
    const zona = s.zonas?.nombre ?? "Sin zona";
    porZona.set(zona, [...(porZona.get(zona) ?? []), s]);
  }

  const pestana = (activa: boolean) =>
    `rounded-lg px-4 py-2 text-sm font-semibold ${activa ? "bg-tinta text-white" : "border border-linea bg-tarjeta"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Sectores</h1>
        <p className="max-w-2xl text-sm text-tinta-2">
          Toca el nombre de un repartidor para que lleve ese sector (otra vez para quitarlo). Al importar el listado, cada paquete va solo a quien lleva su sector. Si lo llevan varios, se reparte entre ellos.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/sectores" className={pestana(!soloSin)}>Todos ({todos.length})</Link>
        <Link href="/sectores?ver=sin" className={pestana(soloSin)}>Sin repartidor ({sinNadie})</Link>
      </div>

      {repartidores.length === 0 && (
        <p className="rounded-lg border border-ambar/50 bg-ambar/10 px-3 py-2 text-sm font-medium text-[#8a6200]">
          No hay repartidores activos. Agrégalos primero en <Link href="/repartidores" className="underline">Repartidores</Link>.
        </p>
      )}

      {[...porZona].map(([zona, sectores]) => (
        <section key={zona} className="space-y-2">
          <h2 className="text-lg font-semibold">{zona}</h2>
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-tarjeta">
            {sectores.map((s) => {
              const lleva = new Set(s.repartidor_sectores.map((r) => r.repartidor_id));
              return (
                <li key={s.id} className="grid items-center gap-2 px-4 py-3 md:grid-cols-[14rem_1fr]">
                  <span className="font-medium">
                    {s.nombre}
                    {!llevaAlguien(s) && <span className="ml-2 rounded-full bg-rojo/15 px-2 py-0.5 text-xs font-semibold text-rojo">sin repartidor</span>}
                  </span>
                  <form action={alternarSector} className="flex flex-wrap gap-2">
                    <input type="hidden" name="sectorId" value={s.id} />
                    {repartidores.map((r) => {
                      const si = lleva.has(r.id);
                      return (
                        <button
                          key={r.id}
                          name="repartidorId"
                          value={r.id}
                          aria-pressed={si}
                          className={`rounded-full border px-3 py-1.5 text-sm font-medium ${si ? "border-tinta bg-tinta text-white" : "border-linea text-tinta-2 hover:border-tinta"}`}
                        >
                          {si ? "✓ " : ""}
                          {corto(r.nombre)}
                        </button>
                      );
                    })}
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <AgregarSector zonas={(zonasDb ?? []) as { id: string; nombre: string }[]} />
    </div>
  );
}
