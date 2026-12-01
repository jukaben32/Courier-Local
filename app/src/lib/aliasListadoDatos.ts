import "server-only";
import { createAdminClient } from "./supabase/admin";
import { normalizarAlias, type MapaAlias } from "./aliasListado";

// Se guarda como un archivo pequeño en el depósito privado de los listados (no hace falta tocar tablas)
const DEPOSITO = "listados";
const RUTA = "config/alias-repartidores.json";

export async function leerAlias(): Promise<MapaAlias> {
  const { data } = await createAdminClient().storage.from(DEPOSITO).download(RUTA);
  if (!data) return {};
  try {
    const json = JSON.parse(await data.text()) as unknown;
    return json && typeof json === "object" ? (json as MapaAlias) : {};
  } catch {
    return {};
  }
}

/** Agrega o corrige equivalencias. Si falla, no estropea la importación: la próxima vez se vuelven a elegir. */
export async function guardarAlias(nuevos: Record<string, string>): Promise<void> {
  const entradas = Object.entries(nuevos).filter(([nombre, id]) => normalizarAlias(nombre) && id);
  if (entradas.length === 0) return;
  const actual = await leerAlias();
  for (const [nombre, id] of entradas) actual[normalizarAlias(nombre)] = id;
  const { error } = await createAdminClient()
    .storage.from(DEPOSITO)
    .upload(RUTA, new Blob([JSON.stringify(actual, null, 2)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) console.error("No se guardaron los nombres de Silpopack:", error.message);
}
