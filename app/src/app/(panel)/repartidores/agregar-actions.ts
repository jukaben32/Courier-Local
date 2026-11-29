"use server";

import { revalidatePath } from "next/cache";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatearTelefono, normalizarTelefonoRD } from "@/lib/telefono";

export interface EstadoAgregar {
  mensaje?: string;
  error?: string;
}

/** Crea la ficha de un repartidor nuevo con su teléfono. Su usuario para entrar se crea aparte, en Usuarios. */
export async function agregarRepartidor(_previo: EstadoAgregar, formData: FormData): Promise<EstadoAgregar> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso para agregar repartidores." };

  const nombre = String(formData.get("nombre") ?? "").trim().replace(/\s+/g, " ");
  const telefono = normalizarTelefonoRD(String(formData.get("telefono") ?? ""));
  if (nombre.length < 2 || nombre.length > 80) return { error: "Escribe el nombre del repartidor." };
  if (!telefono) return { error: "Escribe un teléfono válido (809, 829 o 849). Es el que recibirá el cliente." };

  const admin = createAdminClient();
  const { data: existentes, error: errorConsulta } = await admin.from("repartidores").select("nombre").eq("activo", true);
  if (errorConsulta) return { error: "No se pudo consultar. Intenta de nuevo." };
  const igual = (existentes ?? []).some((r) => String(r.nombre).toLowerCase() === nombre.toLowerCase());
  if (igual) return { error: `Ya existe un repartidor llamado ${nombre}.` };

  const { error } = await admin.from("repartidores").insert({ nombre, telefono, rol: "repartidor" });
  if (error) return { error: "No se pudo agregar. Intenta de nuevo." };

  revalidatePath("/repartidores");
  revalidatePath("/escanear");
  return { mensaje: `${nombre} agregado con el teléfono ${formatearTelefono(telefono)}.` };
}
