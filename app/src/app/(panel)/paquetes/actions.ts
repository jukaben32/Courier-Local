"use server";

import { revalidatePath } from "next/cache";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { enviarPendientes } from "@/lib/whatsapp/enviarAvisos";

export interface EstadoAvisos {
  mensaje?: string;
  error?: string;
}

/** Reintenta los avisos de lo escaneado que quedó sin avisar. */
export async function enviarAvisos(): Promise<EstadoAvisos> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso para enviar avisos." };

  const r = await enviarPendientes();
  revalidatePath("/paquetes");
  const base = `Se avisó a ${r.enviados} ${r.enviados === 1 ? "persona" : "personas"}.`;
  if (r.fallidos > 0) return { error: `${base} Fallaron ${r.fallidos}: ${r.motivo}` };
  return { mensaje: r.motivo ? `${base} ${r.motivo}` : base };
}

/** El paquete llegó a esta oficina por error (le toca a otra): sale de avisos y rutas y queda para devolver al courier. */
export async function marcarMalEncaminado(formData: FormData): Promise<void> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from("paquetes")
    .update({ estado: "devuelto", motivo_devolucion: "otro", fecha_devolucion: new Date().toISOString() })
    .eq("id", id)
    .in("estado", ["recibido", "notificado", "confirmado", "intento_fallido", "retiro_oficina"]);
  revalidatePath("/paquetes");
}
