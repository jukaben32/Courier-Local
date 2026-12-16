import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { anotarSinSesion, aplicarSilpopack } from "@/lib/silpopackDatos";

// Seguimiento con Silpopack: la tarea de la computadora de la oficina lee Silpopack cada 2 horas
// y manda aquí lo que vio. Protegida con SILPOPACK_SECRET (sin ella rechaza todo).
export const maxDuration = 120;

function autorizado(request: Request): boolean {
  const secreto = process.env.SILPOPACK_SECRET;
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  return recibido.length === esperado.length && timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}

const texto = z.string().max(200).default("");
const Cuerpo = z.union([
  z.object({ sinSesion: z.literal(true), mensaje: z.string().max(300).optional() }),
  z.object({
    filas: z
      .array(z.object({ guia: z.string().min(1).max(40), estado: z.string().min(1).max(120), empleado: texto, repartidorActual: texto, terminado: texto }))
      .max(5000),
  }),
]);

export async function POST(request: Request) {
  if (!autorizado(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const datos = Cuerpo.safeParse(await request.json().catch(() => null));
  if (!datos.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

  try {
    if ("sinSesion" in datos.data) {
      await anotarSinSesion(datos.data.mensaje ?? "La sesión de Silpopack venció: hay que entrar otra vez.");
      return NextResponse.json({ ok: true });
    }
    const resumen = await aplicarSilpopack(datos.data.filas, "automatico");
    return NextResponse.json({ ...resumen, distintos: resumen.distintos.length });
  } catch (error) {
    console.error("Error en la actualización con Silpopack:", error instanceof Error ? error.message : "desconocido");
    return NextResponse.json({ error: "Error interno." }, { status: 500 });
  }
}
