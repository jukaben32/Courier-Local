import type { DatosEstadoEnvio } from "@/lib/estadoEnvioDatos";

const COLOR = {
  rojo: "border-rojo/40 bg-rojo/10 text-rojo",
  ambar: "border-ambar/50 bg-ambar/10 text-[#8a6200]",
  verde: "border-verde/40 bg-verde/10 text-verde",
} as const;

/** Cómo van los avisos de WhatsApp: cuántos salieron, cuántos faltan y si algo los frena. */
export function EstadoEnvio({ datos }: { datos: DatosEstadoEnvio }) {
  return (
    <section className="space-y-3 rounded-xl border border-linea bg-tarjeta p-4" aria-label="Estado del envío">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Estado del envío</h2>
        <p className="text-sm text-tinta-2">
          <b className="text-tinta tabular-nums">{datos.avisados24h}</b>
          {datos.tope > 0 && ` de ${datos.tope}`} personas avisadas en 24 h ·{" "}
          <b className="text-tinta tabular-nums">{datos.pendientes}</b> por avisar
        </p>
      </div>
      <ul className="space-y-1.5">
        {datos.estado.alertas.map((a) => (
          <li key={a.texto} role={a.nivel === "rojo" ? "alert" : undefined} className={`rounded-lg border px-3 py-2 text-sm font-medium ${COLOR[a.nivel]}`}>
            {a.texto}
          </li>
        ))}
      </ul>
    </section>
  );
}
