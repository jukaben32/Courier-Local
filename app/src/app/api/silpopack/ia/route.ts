import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { preguntarALaIA } from "@/lib/whatsapp/ia-respaldo";

// Para comprobar cómo entiende la IA un mensaje, sin escribir a nadie ni tocar la base de datos.
// Protegida con la misma clave de la computadora de la oficina (SILPOPACK_SECRET).
const Cuerpo = z.object({ mensaje: z.string().min(1).max(500), programado: z.string().max(100).nullable().default(null), hora: z.string().regex(/^\d{2}:\d{2}$/).optional() });

export async function POST(request: Request) {
  const secreto = process.env.SILPOPACK_SECRET;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  if (!secreto || recibido.length !== esperado.length || !timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const datos = Cuerpo.safeParse(await request.json().catch(() => null));
  if (!datos.success) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  try {
    return NextResponse.json(await preguntarALaIA(datos.data.mensaje, datos.data.programado, datos.data.hora));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.slice(0, 200) : "desconocido" }, { status: 502 });
  }
}
