import { NextResponse } from "next/server";
import { z } from "zod";
import { aCsv } from "@/lib/csv";
import { COLUMNAS_LISTA, filasLista } from "@/lib/listaRepartidor";
import { cargarListasRepartidores } from "@/lib/listaRepartidorDatos";
import { diaDeRD } from "@/lib/periodoPago";
import { esOficina, obtenerUsuarioActual } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

// Descarga la lista de hoy de un repartidor (para abrirla en Excel, imprimirla o mandársela).
export async function GET(request: Request) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario || !esOficina(usuario)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Falta el repartidor." }, { status: 400 });

  const supabase = await createClient();
  const { data: repartidor } = await supabase.from("repartidores").select("nombre").eq("id", id).maybeSingle();
  if (!repartidor) return NextResponse.json({ error: "No existe ese repartidor." }, { status: 404 });

  const listas = await cargarListasRepartidores(supabase, [id]);
  const nombreArchivo = `ruta-${repartidor.nombre.split(" ")[0].normalize("NFD").replace(/[^A-Za-z0-9]/g, "")}-${diaDeRD(new Date())}.csv`;
  return new Response(aCsv(COLUMNAS_LISTA, filasLista(listas.get(id) ?? [])), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
