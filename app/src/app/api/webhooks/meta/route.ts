import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { procesarEvento } from "@/lib/whatsapp/entrante";
import { firmaMetaValida } from "@/lib/whatsapp/firma";
import { interpretarAvisoMeta } from "@/lib/whatsapp/mensajes";

// Meta llama aquí cuando un cliente escribe y cuando cambia el estado de un mensaje enviado.
export const maxDuration = 60;

const CODIGO_DUPLICADO = "23505";

/** Verificación del webhook al configurarlo en Meta. */
export function GET(request: Request) {
  const parametros = new URL(request.url).searchParams;
  const token = process.env.META_VERIFY_TOKEN;
  if (token && parametros.get("hub.mode") === "subscribe" && parametros.get("hub.verify_token") === token) {
    return new Response(parametros.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Prohibido", { status: 403 });
}

export async function POST(request: Request) {
  const secreto = process.env.META_APP_SECRET;
  // Sin el secreto no se puede comprobar quién llama: se rechaza todo, sin excepción
  if (!secreto) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const cuerpoCrudo = await request.text();
  if (!firmaMetaValida(cuerpoCrudo, request.headers.get("x-hub-signature-256"), secreto)) {
    return NextResponse.json({ error: "Firma inválida." }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(cuerpoCrudo);
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const eventos = interpretarAvisoMeta(json, process.env.META_PHONE_NUMBER_ID);
  if (eventos.length === 0) return NextResponse.json({ ok: true });

  // Meta reintenta si no recibe un 200 a tiempo: cada evento se procesa una sola vez
  const admin = createAdminClient();
  const nuevos: typeof eventos = [];
  for (const evento of eventos) {
    const { error } = await admin.from("eventos_whatsapp").insert({ id: evento.eventoId });
    if (error?.code === CODIGO_DUPLICADO) continue;
    if (error) {
      // Se liberan los ya anotados para que el reintento de Meta los procese
      if (nuevos.length > 0) await admin.from("eventos_whatsapp").delete().in("id", nuevos.map((e) => e.eventoId));
      return NextResponse.json({ error: "Error interno." }, { status: 500 });
    }
    nuevos.push(evento);
  }

  after(async () => {
    for (const evento of nuevos) {
      try {
        await procesarEvento(admin, evento);
      } catch (error) {
        console.error("Error procesando evento de WhatsApp:", error instanceof Error ? error.message : "desconocido");
        await admin.from("eventos_whatsapp").delete().eq("id", evento.eventoId);
      }
    }
  });

  return NextResponse.json({ ok: true });
}
