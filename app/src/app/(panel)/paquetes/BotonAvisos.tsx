import Link from "next/link";

/** Los avisos se envían en "Revisar y avisar" (por repartidor y con confirmación). Aquí solo se lleva allá. */
export function BotonAvisos({ pendientes, simulado }: { pendientes: number; simulado: boolean }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <Link
        href="/reparto"
        className="rounded-lg border border-tinta bg-tarjeta px-4 py-2.5 text-sm font-semibold hover:bg-tinta hover:text-white"
      >
        Enviar avisos ({pendientes}) en Revisar y avisar →
      </Link>
      {simulado && <span className="text-xs text-tinta-2">Modo prueba: no sale ningún mensaje real.</span>}
    </div>
  );
}
