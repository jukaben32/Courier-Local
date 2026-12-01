"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarCambio, enviarPendientes } from "@/lib/whatsapp/enviarAvisos";

export interface EstadoReparto {
  mensaje?: string;
  error?: string;
}

/** Estados en los que el paquete todavía se puede pasar a otro repartidor desde esta pantalla. */
const ESTADOS_MOVIBLES = ["recibido", "notificado", "confirmado"];

function refrescar() {
  revalidatePath("/reparto");
  revalidatePath("/repartidores");
  revalidatePath("/paquetes");
}

/** Pasa uno o varios paquetes a otro repartidor. A quien ya tenía el aviso se le manda el número nuevo. */
export async function moverPaquetes(_previo: EstadoReparto, formData: FormData): Promise<EstadoReparto> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso." };

  const entrada = z
    .object({ ids: z.array(z.string().uuid()).min(1).max(500), repartidorId: z.string().uuid() })
    .safeParse({ ids: String(formData.get("ids") ?? "").split(",").filter(Boolean), repartidorId: formData.get("repartidorId") });
  if (!entrada.success) return { error: "Elige el repartidor." };
  const { ids, repartidorId } = entrada.data;

  const admin = createAdminClient();
  const { data: repartidor } = await admin.from("repartidores").select("nombre").eq("id", repartidorId).eq("activo", true).maybeSingle();
  if (!repartidor) return { error: "Ese repartidor no está activo." };

  const { data: antes } = await admin.from("paquetes").select("id, estado, repartidor_asignado_id").in("id", ids).in("estado", ESTADOS_MOVIBLES);
  const cambian = (antes ?? []).filter((p) => p.repartidor_asignado_id !== repartidorId);
  if (cambian.length === 0) return { mensaje: `Ya estaban con ${repartidor.nombre}.` };

  const { error } = await admin.from("paquetes").update({ repartidor_asignado_id: repartidorId }).in("id", cambian.map((p) => p.id));
  if (error) return { error: "No se pudo cambiar. Intenta de nuevo." };

  const yaAvisados = cambian.filter((p) => p.estado !== "recibido").map((p) => p.id);
  let detalle = "";
  if (yaAvisados.length > 0) {
    const r = await avisarCambio(yaAvisados);
    detalle = r.enviados > 0 ? ` Se avisó el cambio a ${r.enviados} ${r.enviados === 1 ? "cliente" : "clientes"}.` : ` No se pudo avisar el cambio: ${r.motivo ?? "error"}.`;
  }
  refrescar();
  return { mensaje: `${cambian.length} ${cambian.length === 1 ? "paquete pasó" : "paquetes pasaron"} a ${repartidor.nombre}.${detalle}` };
}

/** Envía el aviso a los clientes por avisar que ya tienen repartidor con teléfono (de todos, o de uno solo). */
export async function enviarAvisosReparto(_previo: EstadoReparto, formData: FormData): Promise<EstadoReparto> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso para enviar avisos." };

  const repartidorId = String(formData.get("repartidorId") ?? "");
  if (repartidorId && !z.string().uuid().safeParse(repartidorId).success) return { error: "Repartidor no válido." };
  const r = await enviarPendientes(new Date(), repartidorId ? [repartidorId] : undefined);
  refrescar();
  if (r.enviados === 0) return { error: r.motivo ?? "No se envió ningún aviso." };
  const base = `Se avisó a ${r.enviados} ${r.enviados === 1 ? "persona" : "personas"}.`;
  if (r.fallidos > 0) return { error: `${base} Fallaron ${r.fallidos}: ${r.motivo}` };
  return { mensaje: r.motivo ? `${base} ${r.motivo}` : base };
}
