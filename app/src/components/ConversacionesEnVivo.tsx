import { esArchivoVisible, type EstadoConversacion, type FilaEnVivo } from "@/lib/enVivo";
import { formatearTelefono } from "@/lib/telefono";

export const ETIQUETA: Record<EstadoConversacion, { texto: string; clase: string }> = {
  atencion: { texto: "Necesita atención", clase: "bg-rojo text-white" },
  confirmado: { texto: "Confirmado", clase: "bg-verde/15 text-verde" },
  respondio: { texto: "Respondió", clase: "bg-acento/15 text-acento-oscuro" },
  esperando: { texto: "Esperando respuesta", clase: "bg-linea text-tinta-2" },
  fallido: { texto: "Aviso no salió", clase: "bg-rojo/10 text-rojo" },
};

export const TEXTO_AVISO: Record<string, string> = { enviado: "✓ enviado", entregado: "✓✓ entregado", leido: "✓✓ leído", fallido: "✗ falló" };

export const VISTAS = [
  { clave: "todos", texto: "Todos" },
  { clave: "atencion", texto: "Necesitan atención" },
  { clave: "confirmado", texto: "Confirmados" },
  { clave: "respondio", texto: "Respondieron" },
  { clave: "esperando", texto: "Sin respuesta" },
] as const;

const hora = new Intl.DateTimeFormat("es-DO", { timeStyle: "short", timeZone: "America/Santo_Domingo" });

export function FilaCliente({ fila: f, mostrarRepartidor = false }: { fila: FilaEnVivo; mostrarRepartidor?: boolean }) {
  const etiqueta = ETIQUETA[f.estado];
  return (
    <li className={`rounded-xl border bg-tarjeta ${f.estado === "atencion" ? "border-rojo" : "border-linea"}`}>
      <details>
        <summary className="grid cursor-pointer list-none gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[1.3fr_1fr_1.6fr]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{f.nombre}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${etiqueta.clase}`}>{etiqueta.texto}</span>
            </div>
            <div className="text-xs text-tinta-2">
              {formatearTelefono(f.telefono)} · {f.sector ?? "Sin sector"}
            </div>
            <div className="text-xs text-tinta-2">
              <span className="font-mono">{f.guias.join(", ") || "—"}</span>
              {mostrarRepartidor && (
                <>
                  {" · "}
                  <span className="font-semibold text-tinta">🛵 {f.repartidor ?? "Sin repartidor"}</span>
                </>
              )}
            </div>
          </div>
          <div className="text-sm">
            <div>
              {f.eligio ? <span className="font-semibold text-verde">🕐 {f.eligio}</span> : <span className="text-tinta-2">Sin horario</span>}
              {f.ubicacion && <span className="ml-2 text-verde">📍 ubicación</span>}
              {f.fotos > 0 && <span className="ml-2 text-verde">📸 {f.fotos === 1 ? "foto de la casa" : `${f.fotos} fotos/videos`}</span>}
            </div>
            <div className="text-xs text-tinta-2">Aviso: {f.aviso ? TEXTO_AVISO[f.aviso] ?? f.aviso : "—"}</div>
          </div>
          <div className="min-w-0 text-sm">
            {f.ultimoDelCliente ? (
              <>
                <div className="truncate">«{f.ultimoDelCliente.texto}»</div>
                <div className="text-xs text-tinta-2">Escribió a las {hora.format(new Date(f.ultimoDelCliente.hora))}</div>
              </>
            ) : (
              <span className="text-tinta-2">Todavía no ha escrito</span>
            )}
          </div>
        </summary>
        <ol className="space-y-1.5 border-t border-linea px-4 py-3 text-sm">
          {f.mensajes.map((m) => (
            <li key={m.id} className={`flex gap-2 ${m.direccion === "entrante" ? "" : "justify-end text-right"}`}>
              <span
                className={`max-w-[85%] rounded-lg px-3 py-1.5 ${m.direccion === "entrante" ? "bg-linea/60" : "bg-acento/10"}`}
              >
                <span className="block text-xs text-tinta-2">
                  {m.direccion === "entrante" ? "Cliente" : `Courier · ${m.tipo}`} · {hora.format(new Date(m.creado_en))}
                  {m.direccion === "saliente" && ` · ${TEXTO_AVISO[m.estado] ?? m.estado}`}
                </span>
                {esArchivoVisible(m) ? (
                  m.contenido === "[video]" ? (
                    <video src={`/api/whatsapp-archivo/${m.id}`} controls preload="none" className="mt-1 max-h-72 rounded-md" />
                  ) : (
                    <a href={`/api/whatsapp-archivo/${m.id}`} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado servido por la app, no optimizable */}
                      <img src={`/api/whatsapp-archivo/${m.id}`} alt="Foto que mandó el cliente" loading="lazy" className="mt-1 max-h-72 rounded-md" />
                    </a>
                  )
                ) : (
                  m.contenido || (m.tipo === "aviso" ? "Aviso de llegada del paquete" : "—")
                )}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}
