import "server-only";
import { createAdminClient } from "./supabase/admin";

// Ajustes de la oficina, en un archivo pequeño del depósito privado de los listados (no hace falta tocar tablas).
const DEPOSITO = "listados";
const RUTA = "config/ajustes.json";

export interface Ajustes {
  /** "Lista + escáner": aparece el escáner en el menú. Apagado = solo el sistema de la lista de Silpopack. */
  escaner: boolean;
}

export const AJUSTES_POR_DEFECTO: Ajustes = { escaner: false };

export async function leerAjustes(): Promise<Ajustes> {
  const { data } = await createAdminClient().storage.from(DEPOSITO).download(RUTA);
  if (!data) return AJUSTES_POR_DEFECTO;
  try {
    const json = JSON.parse(await data.text()) as Partial<Ajustes> | null;
    return { escaner: json?.escaner === true };
  } catch {
    return AJUSTES_POR_DEFECTO;
  }
}

export async function guardarAjustes(cambios: Partial<Ajustes>): Promise<boolean> {
  const actual = await leerAjustes();
  const nuevo: Ajustes = { ...actual, ...cambios };
  const { error } = await createAdminClient()
    .storage.from(DEPOSITO)
    .upload(RUTA, new Blob([JSON.stringify(nuevo, null, 2)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) console.error("No se guardaron los ajustes:", error.message);
  return !error;
}
