import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { TELEFONO_OFICINA } from "@/lib/oficina";
import { formatearTelefono, normalizarTelefonoRD } from "@/lib/telefono";
import { enviarPorWhatsApp } from "./cliente";
import { ESTADOS_CON_RUTA, paquetesDelCliente, procesarEntrante, responder, telefonoDelRepartidor } from "./conversacion";
import { esAcuse, pareceDireccion, traeHoraExplicita } from "./direccion";
import { cuerpoTexto } from "./envio";
import { responderConIA } from "./ia-respaldo";
import { interpretarRespuestaTexto, type OpcionMenu } from "./menu";
import type { EventoMeta } from "./mensajes";
import { textoDerivar, textoPedirUbicacion } from "./plantillas";
import { configHorasDesdeEntorno } from "./proveedor";

// Qué se hace con cada cosa que llega de WhatsApp: estados de los mensajes y respuestas de clientes.

type Admin = ReturnType<typeof createAdminClient>;

const RESPUESTA_NO = "Gracias por avisar. No te volveremos a escribir por este paquete.";
/** Marca en mensajes_whatsapp.plantilla para no repetir la derivación el mismo día. */
const MARCA_DERIVAR = "derivar";

// Un estado solo avanza (enviado -> entregado -> leído), nunca retrocede
const PREVIOS: Record<string, string[]> = {
  enviado: [],
  entregado: ["enviado"],
  leido: ["enviado", "entregado"],
  fallido: ["enviado"],
};

export async function procesarEvento(admin: Admin, evento: EventoMeta): Promise<void> {
  if (evento.clase === "estado") {
    const previos = PREVIOS[evento.estado];
    if (previos.length === 0) return;
    await admin
      .from("mensajes_whatsapp")
      .update({ estado: evento.estado, ...(evento.error ? { error: evento.error } : {}) })
      .eq("proveedor_id", evento.mensajeId)
      .in("estado", previos);
    return;
  }

  const { telefono } = evento;
  const abiertos = await paquetesDelCliente(admin, telefono, ESTADOS_CON_RUTA);
  // Con hora y ubicación ya no hay nada que pedirle: cualquier cambio lo arregla con su repartidor
  const conUbicacion = (p: (typeof abiertos)[number]) => p.ubicacion_entrega_lat !== null || !!p.direccion_entrega_texto;
  // Coordinado = ya dio su ubicación; si aún no dijo hora, la hora que escriba se guarda igual
  const coordinado = abiertos.some((p) => p.estado === "confirmado" && conUbicacion(p) && (p.hora_preferida || p.ventana_horaria));
  const soloUbicacion = abiertos.some((p) => p.estado === "confirmado" && conUbicacion(p) && !p.hora_preferida && !p.ventana_horaria);

  if (evento.boton) {
    await procesarEntrante(evento.boton, { soloLoEntendido: true });
    return;
  }
  if (evento.ubicacion) {
    await procesarEntrante({ telefono, tipo: "ubicacion", ...evento.ubicacion }, { soloLoEntendido: true, textoOriginal: "📍 Ubicación" });
    return;
  }
  // Foto o video de la casa (en muchos sectores no hay numeración clara): se guarda para el repartidor
  if (evento.adjunto === "foto" || evento.adjunto === "video") return recibirFoto(admin, telefono, evento.adjunto, evento.archivoId ?? null);
  // Audio, documento, etc.: queda anotado y se le manda con su repartidor
  if (evento.adjunto) {
    await anotarSinRespuesta(admin, telefono, `[${evento.adjunto}]`);
    return derivar(admin, telefono);
  }
  const texto = evento.texto;
  if (!texto) return;

  const { data: menu } = await admin.from("menus_whatsapp").select("opciones").eq("telefono", telefono).maybeSingle();

  // Mucha gente no sabe mandar el pin: una dirección escrita con referencias también vale como ubicación
  if (!coordinado && abiertos.length > 0 && pareceDireccion(texto)) {
    await procesarEntrante({ telefono, tipo: "direccion", texto }, { soloLoEntendido: true, textoOriginal: texto });
    if (!traeHoraExplicita(texto)) return;
  }

  const interpretacion = interpretarRespuestaTexto(texto, (menu?.opciones ?? []) as OpcionMenu[], configHorasDesdeEntorno(process.env));

  if (interpretacion?.tipo === "rechazo") {
    await anotarSinRespuesta(admin, telefono, "NO");
    await responder(admin, telefono, null, { tipo: "respuesta", cuerpo: cuerpoTexto(RESPUESTA_NO), resumen: RESPUESTA_NO });
    return;
  }

  if (abiertos.length === 0 || coordinado || (soloUbicacion && interpretacion?.tipo !== "entrante")) {
    await anotarSinRespuesta(admin, telefono, texto);
    // "ok" y "gracias" no necesitan respuesta
    return esAcuse(texto) ? undefined : derivar(admin, telefono);
  }

  if (!interpretacion) {
    if (esAcuse(texto)) return anotarSinRespuesta(admin, telefono, texto);
    // Ya dio su hora y solo falta dónde: lo que escribe (aunque sea corto, "Calle 20") es su dirección
    const faltaUbicacion = abiertos.some((p) => p.estado === "confirmado" && p.ubicacion_entrega_lat === null && !p.direccion_entrega_texto);
    if (faltaUbicacion && texto.trim().length >= 4) {
      await procesarEntrante({ telefono, tipo: "direccion", texto }, { soloLoEntendido: true, textoOriginal: texto });
      return;
    }
    // No se entiende: primero Claude intenta responder (solo con IA_RESPALDO_ACTIVA=true)
    if (await responderConIA(admin, telefono, texto)) return;
    // Si aún falta su hora, se le aclara UNA sola vez; después se le manda con su repartidor
    if (!(await aclararHora(admin, telefono, texto))) await derivar(admin, telefono);
    return;
  }

  await procesarEntrante({ telefono, ...interpretacion.entrante }, { soloLoEntendido: true, textoOriginal: texto });
}

/** Le dice a quién llamar: su repartidor si tiene paquete, o la oficina. Máximo una vez al día. */
async function derivar(admin: Admin, telefono: string): Promise<void> {
  const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("mensajes_whatsapp")
    .select("id", { count: "exact", head: true })
    .eq("telefono", telefono)
    .eq("plantilla", MARCA_DERIVAR)
    .gte("creado_en", hace24h);
  if (count) return;

  const abiertos = await paquetesDelCliente(admin, telefono, [...ESTADOS_CON_RUTA, "intento_fallido"]);
  let repartidor: string | null = null;
  if (abiertos.length > 0) {
    const { data } = await admin
      .from("paquetes")
      .select("repartidores!paquetes_repartidor_asignado_id_fkey(telefono)")
      .eq("id", abiertos[0].id)
      .maybeSingle();
    const crudo = (data as unknown as { repartidores: { telefono: string | null } | null } | null)?.repartidores?.telefono;
    const normalizado = crudo ? normalizarTelefonoRD(crudo) : null;
    repartidor = normalizado ? formatearTelefono(normalizado) : null;
  }

  const contenido = textoDerivar(repartidor, TELEFONO_OFICINA);
  const [envio] = await enviarPorWhatsApp([{ telefono, cuerpo: cuerpoTexto(contenido) }]);
  await admin.from("mensajes_whatsapp").insert({
    paquete_id: abiertos[0]?.id ?? null,
    telefono,
    direccion: "saliente",
    tipo: "respuesta",
    plantilla: MARCA_DERIVAR,
    estado: envio.ok ? "enviado" : "fallido",
    contenido,
    proveedor_id: envio.id ?? null,
    error: envio.error ?? null,
  });
}

const ESTADOS_ABIERTOS = ["recibido", "notificado", "confirmado", "en_ruta", "intento_fallido", "retiro_oficina"];
async function recibirFoto(admin: Admin, telefono: string, adjunto: string, archivoId: string | null): Promise<void> {
  const { data: personas } = await admin.from("destinatarios").select("id").eq("telefono", telefono);
  const { data: abiertos } = await admin
    .from("paquetes")
    .select("id")
    .in("destinatario_id", (personas ?? []).map((p) => p.id))
    .in("estado", ESTADOS_ABIERTOS)
    .order("fecha_recibido");
  const paquetes = abiertos ?? [];

  await admin.from("mensajes_whatsapp").insert({
    paquete_id: paquetes[0]?.id ?? null,
    telefono,
    direccion: "entrante",
    tipo: "respuesta",
    estado: "entregado",
    contenido: `[${adjunto}]`,
    // "media:<id>": con esto la oficina puede ver el archivo (se pide a Meta)
    proveedor_id: archivoId ? `media:${archivoId}` : null,
  });
}

const ACLARACION = "No te entendí";

/** Si la persona aún no mandó su ubicación y nunca se le aclaró, se le pide (máximo una vez). */
async function aclararHora(admin: Admin, telefono: string, texto: string): Promise<boolean> {
  await anotarSinRespuesta(admin, telefono, texto);

  const { data: personas } = await admin.from("destinatarios").select("id").eq("telefono", telefono);
  const { data: sinUbicacion } = await admin
    .from("paquetes")
    .select("id")
    .in("destinatario_id", (personas ?? []).map((p) => p.id))
    .in("estado", ["recibido", "notificado"])
    .limit(1);
  if (!sinUbicacion?.length) return false;

  const { count: yaAclarado } = await admin
    .from("mensajes_whatsapp")
    .select("id", { count: "exact", head: true })
    .eq("telefono", telefono)
    .eq("direccion", "saliente")
    .like("contenido", `${ACLARACION}%`);
  if (yaAclarado) return false;

  const aclaracion = textoPedirUbicacion(await telefonoDelRepartidor(admin, sinUbicacion[0].id));
  const [envio] = await enviarPorWhatsApp([{ telefono, cuerpo: cuerpoTexto(aclaracion) }]);
  await admin.from("mensajes_whatsapp").insert({
    paquete_id: null,
    telefono,
    direccion: "saliente",
    tipo: "respuesta",
    estado: envio.ok ? "enviado" : "fallido",
    contenido: aclaracion,
    proveedor_id: envio.id ?? null,
    error: envio.error ?? null,
  });
  return true;
}

/** Guarda lo que escribió el cliente cuando el sistema no le contesta solo. */
async function anotarSinRespuesta(admin: Admin, telefono: string, contenido: string): Promise<void> {
  await admin.from("mensajes_whatsapp").insert({
    paquete_id: null,
    telefono,
    direccion: "entrante",
    tipo: "respuesta",
    estado: "entregado",
    contenido,
  });
}
