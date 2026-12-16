"use server";

import { revalidatePath } from "next/cache";
import { leerPrimeraHoja } from "@/lib/excel";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { filasDesdeTabla } from "@/lib/silpopack";
import { aplicarSilpopack } from "@/lib/silpopackDatos";

export interface EstadoSilpopackExcel {
  mensaje?: string;
  error?: string;
}

const TAMANO_MAXIMO = 3 * 1024 * 1024;

/** Plan B si la actualización automática falla: la oficina sube el Excel descargado de Silpopack. */
export async function actualizarConExcel(_previo: EstadoSilpopackExcel, formData: FormData): Promise<EstadoSilpopackExcel> {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return { error: "No tienes permiso." };

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige el Excel descargado de Silpopack." };
  if (!archivo.name.toLowerCase().endsWith(".xlsx")) return { error: "Debe ser un Excel (.xlsx)." };
  if (archivo.size > TAMANO_MAXIMO) return { error: "El archivo es demasiado grande." };

  let filas;
  try {
    filas = filasDesdeTabla(leerPrimeraHoja(new Uint8Array(await archivo.arrayBuffer())));
  } catch {
    return { error: "No se pudo leer el archivo." };
  }
  if ("error" in filas) return { error: filas.error };
  if (filas.length === 0) return { error: "El Excel no trae envíos." };

  const r = await aplicarSilpopack(filas, "excel");
  revalidatePath("/importar");
  revalidatePath("/reparto");
  revalidatePath("/paquetes");
  revalidatePath("/en-vivo");
  return {
    mensaje: `Listo: ${r.encontrados} paquetes encontrados. ${r.entregados} pasaron a entregado, ${r.intentos} a intento fallido y ${r.fallidos} a devuelto.`,
  };
}
