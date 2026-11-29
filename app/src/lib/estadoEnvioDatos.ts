import "server-only";
import { evaluarEstadoEnvio, type EstadoEnvio } from "./estadoEnvio";
import { diaDeRD } from "./periodoPago";
import type { createClient } from "./supabase/server";
import { whatsappSimulado } from "./whatsapp/cliente";
import { ritmoDesdeEntorno } from "./whatsapp/proveedor";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export interface DatosEstadoEnvio {
  estado: EstadoEnvio;
  pendientes: number;
  avisados24h: number;
  tope: number;
}

export async function leerEstadoEnvio(supabase: Supabase): Promise<DatosEstadoEnvio> {
  const ahora = new Date();
  const ritmo = ritmoDesdeEntorno();
  const inicioHoy = new Date(`${diaDeRD(ahora)}T00:00:00-04:00`).toISOString();
  const hace24h = new Date(ahora.getTime() - 24 * 60 * 60 * 1000).toISOString();

  const [{ data: avisos }, { count: pendientes }] = await Promise.all([
    supabase
      .from("mensajes_whatsapp")
      .select("telefono, estado, creado_en")
      .eq("direccion", "saliente")
      .in("tipo", ["aviso", "recordatorio"])
      .or("proveedor_id.is.null,proveedor_id.not.like.sim-*")
      .gte("creado_en", hace24h)
      .limit(5000),
    supabase
      .from("paquetes")
      .select("id", { count: "exact", head: true })
      .eq("estado", "recibido")
      .not("escaneado_en", "is", null)
      .not("repartidor_asignado_id", "is", null),
  ]);

  const filas = (avisos ?? []) as { telefono: string; estado: string; creado_en: string }[];
  const avisados24h = new Set(filas.filter((f) => f.estado !== "fallido").map((f) => f.telefono)).size;
  const fallidosHoy = new Set(filas.filter((f) => f.estado === "fallido" && f.creado_en >= inicioHoy).map((f) => f.telefono)).size;

  const estado = evaluarEstadoEnvio({
    simulado: whatsappSimulado(),
    pendientes: pendientes ?? 0,
    avisados24h,
    fallidosHoy,
    ahora,
    ritmo,
  });
  return { estado, pendientes: pendientes ?? 0, avisados24h, tope: ritmo.topeDiario };
}
