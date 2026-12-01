import Link from "next/link";
import { leerEstadoEnvio } from "@/lib/estadoEnvioDatos";
import { textoWhatsAppRepartidor } from "@/lib/listaRepartidor";
import { cargarListasRepartidores } from "@/lib/listaRepartidorDatos";
import { normalizarTelefonoRD } from "@/lib/telefono";
import { agruparReparto, type PaqueteReparto, type RepartidorReparto } from "@/lib/repartoDelDia";
import { createClient } from "@/lib/supabase/server";
import { telefonoParaCliente } from "@/lib/whatsapp/avisos";
import { horaLocalRD } from "@/lib/whatsapp/mensajes";
import { PLANTILLAS } from "@/lib/whatsapp/plantillas";
import { estadosPlantillas, motivoNoAprobada } from "@/lib/whatsapp/plantillasMeta";
import { ritmoDesdeEntorno } from "@/lib/whatsapp/proveedor";
import { BotonEnviarAvisos, MoverA } from "./Controles";

export const dynamic = "force-dynamic";

const ESTADOS = ["recibido", "notificado", "confirmado"];
const ETIQUETA_ESTADO: Record<string, { texto: string; clase: string }> = {
  recibido: { texto: "Por avisar", clase: "bg-ambar/15 text-[#8a6200]" },
  notificado: { texto: "Avisado", clase: "bg-tinta/10 text-tinta" },
  confirmado: { texto: "Confirmó", clase: "bg-verde/15 text-verde" },
};

interface FilaPaquete {
  id: string;
  numero_guia: string;
  nombre_etiqueta: string;
  estado: string;
  repartidor_asignado_id: string | null;
  sectores: { nombre: string } | null;
}

export default async function PaginaReparto() {
  const supabase = await createClient();
  const [{ data: paquetesDb }, { data: repartidoresDb }, envio, plantillas] = await Promise.all([
    supabase
      .from("paquetes")
      .select("id, numero_guia, nombre_etiqueta, estado, repartidor_asignado_id, sectores(nombre)")
      .in("estado", ESTADOS)
      .order("fecha_recibido")
      .limit(2000),
    supabase.from("repartidores").select("id, nombre, telefono").eq("activo", true).order("nombre"),
    leerEstadoEnvio(supabase),
    estadosPlantillas(),
  ]);

  const repartidores = (repartidoresDb ?? []) as RepartidorReparto[];
  const paquetes: PaqueteReparto[] = ((paquetesDb ?? []) as unknown as FilaPaquete[]).map((p) => ({
    id: p.id,
    numero_guia: p.numero_guia,
    nombre_etiqueta: p.nombre_etiqueta,
    estado: p.estado,
    repartidor_asignado_id: p.repartidor_asignado_id,
    sector: p.sectores?.nombre ?? null,
  }));
  const grupos = agruparReparto(paquetes, repartidores);
  const opciones = repartidores.map((r) => ({ id: r.id, nombre: r.nombre }));
  const listas = await cargarListasRepartidores(supabase, grupos.flatMap((g) => (g.repartidor ? [g.repartidor.id] : [])));
  // Enlace para mandarle su lista por WhatsApp desde la oficina (un solo mensaje a una persona del equipo)
  const enlaceWhatsApp = (r: RepartidorReparto) => {
    const numero = r.telefono ? normalizarTelefonoRD(r.telefono) : null;
    return numero ? `https://wa.me/1${numero}?text=${encodeURIComponent(textoWhatsAppRepartidor(r.nombre, listas.get(r.id) ?? []))}` : null;
  };

  const sinRepartidor = grupos.find((g) => !g.repartidor);
  const sinTelefono = grupos.filter((g) => g.repartidor && g.porAvisar > 0 && !telefonoParaCliente(g.repartidor.telefono));
  const listos = grupos.filter((g) => g.repartidor && telefonoParaCliente(g.repartidor.telefono)).reduce((n, g) => n + g.porAvisar, 0);

  const ritmo = ritmoDesdeEntorno();
  const hora = Number(horaLocalRD().split(":")[0]);
  const bloqueo =
    motivoNoAprobada(plantillas, PLANTILLAS.avisoLlegada.nombre) ??
    (hora < ritmo.horaDesde || hora >= ritmo.horaHasta ? `Fuera del horario de envío (de ${ritmo.horaDesde}:00 a ${ritmo.horaHasta}:00).` : null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Revisar y avisar</h1>
        <p className="max-w-2xl text-sm text-tinta-2">
          Al importar el listado, cada paquete va al repartidor de su sector. Revisa, cambia lo que no cuadre y envía los avisos: cada cliente recibe el teléfono de su repartidor.
        </p>
      </div>

      <section className="space-y-4 rounded-xl border border-linea bg-tarjeta p-4">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-tinta-2">
          <span><b className="text-lg text-tinta tabular-nums">{listos}</b> listos para avisar</span>
          <span><b className="text-lg text-tinta tabular-nums">{envio.avisados24h}</b>{envio.tope > 0 && ` de ${envio.tope}`} avisados en 24 h (límite de Meta)</span>
        </div>
        {sinRepartidor && (
          <p className="rounded-lg border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm font-medium text-rojo">
            {sinRepartidor.total} {sinRepartidor.total === 1 ? "paquete no tiene" : "paquetes no tienen"} repartidor: pásalos a alguien abajo, o asigna su sector en{" "}
            <Link href="/sectores" className="underline">Sectores</Link>.
          </p>
        )}
        {sinTelefono.map((g) => (
          <p key={g.repartidor!.id} className="rounded-lg border border-ambar/50 bg-ambar/10 px-3 py-2 text-sm font-medium text-[#8a6200]">
            {g.repartidor!.nombre} no tiene teléfono: sus {g.porAvisar} clientes no se avisarán. Ponlo en <Link href="/repartidores" className="underline">Repartidores</Link>.
          </p>
        ))}
        {envio.tope > 0 && listos > envio.tope - envio.avisados24h && (
          <p className="rounded-lg border border-ambar/50 bg-ambar/10 px-3 py-2 text-sm font-medium text-[#8a6200]">
            Hoy solo se puede avisar a {Math.max(0, envio.tope - envio.avisados24h)} personas más. El resto queda en la lista &quot;Sin respuesta&quot; de cada repartidor.
          </p>
        )}
        <BotonEnviarAvisos listos={listos} bloqueo={bloqueo} />
      </section>

      {grupos.length === 0 ? (
        <p className="rounded-xl border border-linea bg-tarjeta px-4 py-10 text-center text-tinta-2">
          No hay paquetes pendientes. Empieza por <Link href="/importar" className="underline">Importar listado</Link>.
        </p>
      ) : (
        grupos.map((g) => {
          const ids = g.sectores.flatMap((s) => s.paquetes.map((p) => p.id));
          const titulo = g.repartidor ? g.repartidor.nombre : "Sin repartidor";
          const tel = g.repartidor ? telefonoParaCliente(g.repartidor.telefono) : null;
          return (
            <details key={g.repartidor?.id ?? "sin"} open={!g.repartidor} className={`rounded-xl border bg-tarjeta ${g.repartidor ? "border-linea" : "border-rojo/50"}`}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 p-4">
                <span className="text-xl font-semibold">{titulo}</span>
                {g.repartidor && <span className="text-sm text-tinta-2">{tel ?? "⚠ sin teléfono"}</span>}
                <span className="ml-auto text-sm text-tinta-2">
                  {g.total} paquetes · {g.porAvisar} por avisar · {g.avisados} avisados · {g.confirmados} confirmaron
                </span>
              </summary>
              <div className="space-y-4 border-t border-linea p-4">
                {g.repartidor && (
                  <div className="flex flex-wrap items-start gap-3">
                    {tel && g.porAvisar > 0 && (
                      <BotonEnviarAvisos listos={g.porAvisar} bloqueo={bloqueo} repartidorId={g.repartidor.id} nombre={g.repartidor.nombre} />
                    )}
                    <a href={`/api/exportar/repartidor?id=${g.repartidor.id}`} className="rounded-lg border border-tinta px-4 py-2 text-sm font-semibold">
                      ⬇ Descargar lista
                    </a>
                    {enlaceWhatsApp(g.repartidor) && (
                      <a href={enlaceWhatsApp(g.repartidor)!} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-verde px-4 py-2 text-sm font-semibold text-verde">
                        Enviarle su lista por WhatsApp
                      </a>
                    )}
                    {ids.length > 1 && (
                      <div className="w-64">
                        <MoverA ids={ids} actual={g.repartidor.id} repartidores={opciones} texto={`Pasar todos los de ${titulo} a…`} grande />
                      </div>
                    )}
                  </div>
                )}
                {g.sectores.map((s) => (
                  <div key={s.nombre}>
                    <div className="mb-2 flex flex-wrap items-center gap-3">
                      <h3 className="font-semibold">{s.nombre} <span className="font-normal text-tinta-2">({s.paquetes.length})</span></h3>
                      <div className="w-56">
                        <MoverA ids={s.paquetes.map((p) => p.id)} actual={g.repartidor?.id ?? null} repartidores={opciones} texto="Pasar este sector a…" />
                      </div>
                    </div>
                    <ul className="divide-y divide-linea rounded-lg border border-linea">
                      {s.paquetes.map((p) => {
                        const etiqueta = ETIQUETA_ESTADO[p.estado];
                        return (
                          <li key={p.id} className="grid items-center gap-2 px-3 py-2 sm:grid-cols-[1fr_auto_14rem]">
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{p.nombre_etiqueta}</span>
                              <span className="font-mono text-xs text-tinta-2">{p.numero_guia}</span>
                            </span>
                            <span className={`justify-self-start rounded-full px-2.5 py-1 text-xs font-semibold ${etiqueta?.clase ?? ""}`}>{etiqueta?.texto ?? p.estado}</span>
                            <MoverA ids={[p.id]} actual={g.repartidor?.id ?? null} repartidores={opciones} texto="Pasar a…" />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          );
        })
      )}
    </div>
  );
}
