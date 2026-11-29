import { NextResponse } from "next/server";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { configMeta, VERSION_GRAPH } from "@/lib/whatsapp/proveedor";

// Muestra la foto o el video que mandó un cliente (por ejemplo, la fachada de su casa).
// El archivo vive en Meta; esta ruta lo trae sin exponer el token al navegador.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { id } = await params;
  const supabase = await createClient();
  const { data: mensaje } = await supabase
    .from("mensajes_whatsapp")
    .select("proveedor_id")
    .eq("id", id)
    .eq("direccion", "entrante")
    .maybeSingle();

  const mediaId = /^media:(\d+)$/.exec(mensaje?.proveedor_id ?? "")?.[1];
  const config = configMeta();
  const falta = () => NextResponse.json({ error: "Archivo no disponible." }, { status: 404 });
  if (!mediaId || !config) return falta();

  const cabeceras = { Authorization: `Bearer ${config.token}` };
  const datos = await fetch(`https://graph.facebook.com/${VERSION_GRAPH}/${mediaId}`, { headers: cabeceras })
    .then((r) => (r.ok ? (r.json() as Promise<{ url?: string }>) : null))
    .catch(() => null);
  if (!datos?.url) return falta();
  const respuesta = await fetch(datos.url, { headers: cabeceras }).catch(() => null);
  if (!respuesta?.ok || !respuesta.body) return falta();

  return new Response(respuesta.body, {
    headers: {
      "Content-Type": respuesta.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
