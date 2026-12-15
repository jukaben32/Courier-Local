"use server";

import { revalidatePath } from "next/cache";
import { guardarAjustes } from "@/lib/ajustesDatos";
import { obtenerUsuarioActual } from "@/lib/sesion";

export interface EstadoAjustes {
  error?: string;
}

/** Elige la forma de trabajo: "Lista de Silpopack" (escaner=false) o "Lista + escáner" (escaner=true). Solo el dueño. */
export async function elegirFormaDeTrabajo(escaner: boolean): Promise<EstadoAjustes> {
  const usuario = await obtenerUsuarioActual();
  if (usuario?.rol !== "dueno") return { error: "Solo el dueño puede cambiar la forma de trabajo." };
  if (!(await guardarAjustes({ escaner }))) return { error: "No se pudo guardar. Intenta de nuevo." };
  revalidatePath("/", "layout");
  return {};
}
