import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { agruparAvisos, historialDeAvisos, mensajesDeAvisos, telefonoParaCliente, type PaqueteNuevo } from "./avisos";
import { enviarPorWhatsApp } from "./cliente";
import { horaLocalRD } from "./mensajes";
import { telefonosQueDijeronNo } from "./optout";
import { PLANTILLAS } from "./plantillas";
import { estadosPlantillas, motivoNoAprobada } from "./plantillasMeta";
import { ritmoDesdeEntorno } from "./proveedor";

type Admin = ReturnType<typeof createAdminClient>;

export interface ResultadoAvisos {
  /** Personas avisadas ahora. */
  enviados: number;
  fallidos: number;
  /** Por qué no se envió (o no se envió a todos). */
  motivo?: string;
}

const CAMPOS =
  "id, numero_guia, nombre_etiqueta, destinatario_id, destinatarios(telefono), repartidores!paquetes_repartidor_asignado_id_fkey(telefono)";

/** Personas a las que ya se les escribió primero en las últimas 24 h (cuenta para el límite de Meta). */
export async function personasAvisadas24h(admin: Admin, ahora: Date): Promise<number> {
  const { data } = await admin
    .from("mensajes_whatsapp")
    .select("telefono")
    .eq("direccion", "saliente")
    .in("tipo", ["aviso", "recordatorio"])
    .neq("estado", "fallido")
    .or("proveedor_id.is.null,proveedor_id.not.like.sim-*")
    .gte("creado_en", new Date(ahora.getTime() - 24 * 60 * 60 * 1000).toISOString())
    .limit(5000);
  return new Set((data ?? []).map((m) => m.telefono as string)).size;
}

async function enviar(admin: Admin, paquetes: PaqueteNuevo[], plantilla: string, ahora: Date): Promise<ResultadoAvisos> {
  const nada = (motivo: string): ResultadoAvisos => ({ enviados: 0, fallidos: 0, motivo });
  const ritmo = ritmoDesdeEntorno();
  const hora = Number(horaLocalRD(ahora).split(":")[0]);
  if (hora < ritmo.horaDesde || hora >= ritmo.horaHasta) {
    return nada(`Fuera del horario de envío (de ${ritmo.horaDesde}:00 a ${ritmo.horaHasta}:00). Queda pendiente.`);
  }

  // Sin plantilla aprobada Meta rechaza el envío: se avisa claro y los paquetes quedan pendientes
  const noAprobada = motivoNoAprobada(await estadosPlantillas(), plantilla);
  if (noAprobada) return nada(noAprobada);

  const conRepartidor = paquetes.filter((p) => telefonoParaCliente(p.repartidores?.telefono));
  if (conRepartidor.length === 0) return nada("El repartidor no tiene un teléfono válido. Ponlo en Repartidores.");

  // Un mensaje por persona Y repartidor: si sus paquetes van con dos, recibe el número de cada uno
  const porRepartidor = new Map<string, PaqueteNuevo[]>();
  for (const p of conRepartidor) {
    const clave = telefonoParaCliente(p.repartidores!.telefono)!;
    porRepartidor.set(clave, [...(porRepartidor.get(clave) ?? []), p]);
  }
  let grupos = [...porRepartidor.values()].flatMap((lista) => agruparAvisos(lista).grupos);
  if (grupos.length === 0) return nada("El cliente no tiene teléfono.");

  const dijeronNo = await telefonosQueDijeronNo(grupos.map((g) => g[0].destinatarios!.telefono));
  grupos = grupos.filter((g) => !dijeronNo.has(g[0].destinatarios!.telefono));
  if (grupos.length === 0) return nada("Esa persona pidió no recibir mensajes.");

  let motivo: string | undefined;
  if (ritmo.topeDiario > 0) {
    const cupo = Math.max(0, ritmo.topeDiario - (await personasAvisadas24h(admin, ahora)));
    if (grupos.length > cupo) {
      motivo = `Se llegó al límite de ${ritmo.topeDiario} personas en 24 horas.`;
      grupos = grupos.slice(0, cupo);
      if (grupos.length === 0) return nada(motivo);
    }
  }

  const mensajes = mensajesDeAvisos(grupos, plantilla);
  const resultados = await enviarPorWhatsApp(mensajes);
  const { filas, idsAvisados } = historialDeAvisos(grupos, mensajes, resultados, plantilla);
  if (filas.length > 0) await admin.from("mensajes_whatsapp").insert(filas);
  // Solo avanza lo que seguía "recibido": un cambio de repartidor no devuelve un confirmado a "avisado"
  if (idsAvisados.length > 0) await admin.from("paquetes").update({ estado: "notificado" }).in("id", idsAvisados).eq("estado", "recibido");

  const enviados = resultados.filter((r) => r.ok).length;
  const fallo = resultados.find((r) => !r.ok)?.error;
  return { enviados, fallidos: resultados.length - enviados, motivo: fallo ?? motivo };
}

/**
 * Avisa a todos los clientes con paquetes "recibido" que ya tienen repartidor (lo asignó el listado
 * por sector o la oficina). Si se pasan repartidores, solo los de ellos.
 */
export async function enviarPendientes(ahora: Date = new Date(), repartidorIds?: string[]): Promise<ResultadoAvisos> {
  const admin = createAdminClient();
  let consulta = admin
    .from("paquetes")
    .select(CAMPOS)
    .eq("estado", "recibido")
    .not("repartidor_asignado_id", "is", null)
    .order("fecha_recibido")
    .limit(2000);
  if (repartidorIds?.length) consulta = consulta.in("repartidor_asignado_id", repartidorIds);
  const { data } = await consulta;
  const paquetes = (data ?? []) as unknown as PaqueteNuevo[];
  if (paquetes.length === 0) return { enviados: 0, fallidos: 0, motivo: "No hay avisos pendientes." };
  return enviar(admin, paquetes, PLANTILLAS.avisoLlegada.nombre, ahora);
}

/** Paquetes ya avisados que pasaron a otro repartidor: el cliente recibe el número nuevo (uno por persona). */
export async function avisarCambio(paqueteIds: string[], ahora: Date = new Date()): Promise<ResultadoAvisos> {
  if (paqueteIds.length === 0) return { enviados: 0, fallidos: 0 };
  const admin = createAdminClient();
  const { data } = await admin.from("paquetes").select(CAMPOS).in("id", paqueteIds).neq("estado", "recibido");
  const paquetes = (data ?? []) as unknown as PaqueteNuevo[];
  if (paquetes.length === 0) return { enviados: 0, fallidos: 0 };
  return enviar(admin, paquetes, PLANTILLAS.cambioRepartidor.nombre, ahora);
}

/** Aviso de un paquete (o aviso de cambio de repartidor), por ejemplo al escanearlo. */
export async function avisarPaquete(paqueteId: string, cambio: boolean, ahora: Date = new Date()): Promise<ResultadoAvisos> {
  const admin = createAdminClient();
  const { data } = await admin.from("paquetes").select(CAMPOS).eq("id", paqueteId);
  const plantilla = cambio ? PLANTILLAS.cambioRepartidor.nombre : PLANTILLAS.avisoLlegada.nombre;
  return enviar(admin, (data ?? []) as unknown as PaqueteNuevo[], plantilla, ahora);
}
