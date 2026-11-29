"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";

export interface EstadoSector {
  mensaje?: string;
  error?: string;
}

const CODIGO_DUPLICADO = "23505";

/** Toca un repartidor en un sector: si lo llevaba deja de llevarlo, y si no, lo empieza a llevar. */
export async function alternarSector(formData: FormData): Promise<void> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return;
  const entrada = z
    .object({ sectorId: z.string().uuid(), repartidorId: z.string().uuid() })
    .safeParse({ sectorId: formData.get("sectorId"), repartidorId: formData.get("repartidorId") });
  if (!entrada.success) return;
  const { sectorId, repartidorId } = entrada.data;

  const admin = createAdminClient();
  const { data: existe } = await admin
    .from("repartidor_sectores")
    .select("sector_id")
    .eq("sector_id", sectorId)
    .eq("repartidor_id", repartidorId)
    .maybeSingle();
  if (existe) await admin.from("repartidor_sectores").delete().eq("sector_id", sectorId).eq("repartidor_id", repartidorId);
  else await admin.from("repartidor_sectores").insert({ sector_id: sectorId, repartidor_id: repartidorId });
  revalidatePath("/sectores");
}

/** Un sector que no estaba (para que el listado lo reconozca la próxima vez). */
export async function agregarSector(_previo: EstadoSector, formData: FormData): Promise<EstadoSector> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso." };
  const nombre = String(formData.get("nombre") ?? "").trim().replace(/\s+/g, " ");
  const zonaId = String(formData.get("zonaId") ?? "");
  if (nombre.length < 2 || nombre.length > 80) return { error: "Escribe el nombre del sector tal como viene en el listado." };
  if (!z.string().uuid().safeParse(zonaId).success) return { error: "Elige la zona." };

  const admin = createAdminClient();
  const { error } = await admin.from("sectores").insert({ nombre, zona_id: zonaId });
  if (error?.code === CODIGO_DUPLICADO) return { error: `El sector ${nombre} ya existe.` };
  if (error) return { error: "No se pudo agregar. Intenta de nuevo." };
  revalidatePath("/sectores");
  return { mensaje: `Sector ${nombre} agregado. Ahora elige quién lo lleva.` };
}
