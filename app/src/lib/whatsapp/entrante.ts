import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { TELEFONO_OFICINA } from "@/lib/oficina";
import { formatearTelefono, normalizarTelefonoRD } from "@/lib/telefono";
import { enviarPorWhatsApp } from "./cliente";
import { ESTADOS_CON_RUTA, paquetesDelCliente, procesarEntrante, responder } from "./conversacion";
import { esAcuse, pareceDireccion, traeHoraExplicita } from "./direccion";
import { cuerpoTexto } from "./envio";
import { enlaceDeMapa, esPregunta, esRespuestaAutomatica, separarSaludo } from "./entender";
import { etiquetaRango, horaDeColumna } from "./horas";
import { leerConIA } from "./ia-respaldo";
import { rangoDeLectura, type LecturaIA } from "./ia-respaldo-logica";
import { interpretarRespuestaTexto, type Interpretacion, type OpcionMenu } from "./menu";
import { interpretarRango } from "./rango";
import { diaDeRD } from "@/lib/periodoPago";
import { horaLocalRD, type EventoMeta } from "./mensajes";
import { textoAclararHora, textoCuando, textoDerivar, textoFueraDeHorario, textoSaludoPedirHora } from "./plantillas";
import { configHorasDesdeEntorno } from "./proveedor";

// Qué se hace con cada cosa que llega de WhatsApp: estados de los mensajes y respuestas de clientes.

type Admin = ReturnType<typeof createAdminClient>;

const RESPUESTA_NO = "Gracias por avisar. No te volveremos a escribir por este paquete.";
/** Marca en mensajes_whatsapp.plantilla para no repetir la derivación el mismo día. */
const MARCA_DERIVAR = "derivar";
/** Marca del saludo ("¡Hola! ¿A qué hora…?"): máximo uno al día. */
const MARCA_SALUDO = "saludo";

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
  const coordinado = abiertos.some((p) => p.estado === "confirmado" && (p.ubicacion_entrega_lat !== null || !!p.direccion_entrega_texto));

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

  // Respuesta automática de otro negocio ("Gracias por comunicarte con…"): se anota y nunca se contesta
  if (esRespuestaAutomatica(texto)) return anotarSinRespuesta(admin, telefono, texto);

  // Solo saludó ("Hola", "Buenas tardes"): si aún falta su hora se le pregunta con amabilidad (una vez al día)
  const { soloSaludo, resto } = separarSaludo(texto);
  if (soloSaludo) {
    await anotarSinRespuesta(admin, telefono, texto);
    if (!coordinado && abiertos.some((p) => p.estado === "recibido" || p.estado === "notificado")) await saludar(admin, telefono);
    return;
  }
  // Lo que escribió después del saludo es lo que se interpreta ("Hola, estoy disponible")
  const mensaje = resto || texto;

  // Enlace de Google Maps pegado como texto: con coordenadas es la ubicación; si no, se guarda para que el repartidor lo abra
  const mapa = enlaceDeMapa(mensaje);
  if (mapa && abiertos.length > 0) {
    if ("punto" in mapa) await procesarEntrante({ telefono, tipo: "ubicacion", ...mapa.punto }, { soloLoEntendido: true, textoOriginal: texto });
    else await procesarEntrante({ telefono, tipo: "direccion", texto: mapa.enlace }, { soloLoEntendido: true, textoOriginal: texto });
    return;
  }

  const { data: menu } = await admin.from("menus_whatsapp").select("opciones").eq("telefono", telefono).maybeSingle();

  // Mucha gente no sabe mandar el pin: una dirección escrita con referencias también vale como ubicación
  if (!coordinado && abiertos.length > 0 && pareceDireccion(mensaje)) {
    await procesarEntrante({ telefono, tipo: "direccion", texto: mensaje }, { soloLoEntendido: true, textoOriginal: texto });
    if (!traeHoraExplicita(mensaje)) return;
  }

  const opciones = (menu?.opciones ?? []) as OpcionMenu[];
  const config = configHorasDesdeEntorno(process.env);
  let interpretacion: Interpretacion | null = interpretarRespuestaTexto(mensaje, opciones, config);
  // Un número suelto sin menú de horas ("12", "4") es la hora a la que puede
  const suelto = mensaje.match(/^\s*(\d{1,2})\s*[.!]?\s*$/);
  if (!interpretacion && suelto && !opciones.some((o) => o.tipo === "hora")) {
    const rango = interpretarRango(`a las ${suelto[1]}`, new Date(), config);
    if (rango) interpretacion = { tipo: "entrante", entrante: { tipo: "rango", ...rango } };
  }

  if (interpretacion?.tipo === "rechazo") {
    await anotarSinRespuesta(admin, telefono, "NO");
    await responder(admin, telefono, null, { tipo: "respuesta", cuerpo: cuerpoTexto(RESPUESTA_NO), resumen: RESPUESTA_NO });
    return;
  }

  if (abiertos.length === 0) {
    await anotarSinRespuesta(admin, telefono, texto);
    return esAcuse(mensaje) ? undefined : derivar(admin, telefono);
  }

  // Ya tenía hora y ubicación: puede pedir otra hora, preguntar cuándo le llega o explicar cómo llegar
  if (coordinado) {
    if (esAcuse(mensaje)) return anotarSinRespuesta(admin, telefono, texto);
    if (interpretacion?.tipo === "entrante" && interpretacion.entrante.tipo === "rango" && !esPregunta(mensaje) && !pareceDireccion(mensaje)) {
      await procesarEntrante({ telefono, ...interpretacion.entrante }, { soloLoEntendido: true, textoOriginal: texto, permitirCambio: true });
      return;
    }
    if (await atenderConIA(admin, telefono, mensaje, texto)) return;
    await anotarSinRespuesta(admin, telefono, texto);
    return derivar(admin, telefono);
  }

  if (!interpretacion) {
    if (esAcuse(mensaje)) return anotarSinRespuesta(admin, telefono, texto);
    // Primero Claude intenta entenderlo (solo con IA_RESPALDO_ACTIVA=true)
    if (await atenderConIA(admin, telefono, mensaje, texto)) return;
    // Una pregunta o un reclamo ("¿por dónde anda?", "nadie me respondió"): lo atiende su repartidor
    if (esPregunta(mensaje)) {
      await anotarSinRespuesta(admin, telefono, texto);
      return derivar(admin, telefono);
    }
    // Ya dio su hora y solo falta dónde: lo que escribe (aunque sea corto, "Calle 20") es su dirección
    const faltaUbicacion = abiertos.some((p) => p.estado === "confirmado" && p.ubicacion_entrega_lat === null && !p.direccion_entrega_texto);
    if (faltaUbicacion && mensaje.trim().length >= 4) {
      await procesarEntrante({ telefono, tipo: "direccion", texto: mensaje }, { soloLoEntendido: true, textoOriginal: texto });
      return;
    }
    // Si aún falta su hora, se le aclara UNA sola vez; después se le manda con su repartidor
    if (!(await aclararHora(admin, telefono, texto))) await derivar(admin, telefono);
    return;
  }

  await procesarEntrante({ telefono, ...interpretacion.entrante }, { soloLoEntendido: true, textoOriginal: texto });
}

/** Lo que ya quedó acordado con este cliente, si algo. */
async function horarioAcordado(admin: Admin, telefono: string): Promise<{ horario: string; paraManana: boolean } | null> {
  const paquetes = await paquetesDelCliente(admin, telefono, ESTADOS_CON_RUTA);
  if (paquetes.length === 0) return null;
  const { data } = await admin
    .from("paquetes")
    .select("hora_preferida, hora_hasta, dia_entrega")
    .in("id", paquetes.map((p) => p.id))
    .eq("estado", "confirmado")
    .not("hora_preferida", "is", null)
    .limit(1)
    .maybeSingle();
  const desde = horaDeColumna(data?.hora_preferida ?? null);
  if (desde === null) return null;
  return {
    horario: etiquetaRango(desde, horaDeColumna(data?.hora_hasta ?? null) ?? desde + 1),
    paraManana: !!data?.dia_entrega && data.dia_entrega > diaDeRD(new Date()),
  };
}

/** Claude dice qué quiso el cliente y aquí se actúa. false = no se hizo nada y sigue el flujo normal. */
async function atenderConIA(admin: Admin, telefono: string, mensaje: string, textoOriginal: string): Promise<boolean> {
  const acordado = await horarioAcordado(admin, telefono);
  const lectura: LecturaIA = await leerConIA(mensaje, acordado ? `${acordado.paraManana ? "mañana" : "hoy"} de ${acordado.horario}` : null);
  const config = configHorasDesdeEntorno(process.env);
  const [h, m] = horaLocalRD().split(":").map(Number);

  const rango = rangoDeLectura(lectura, h * 60 + m, config);
  if (rango) {
    await procesarEntrante({ telefono, tipo: "rango", ...rango }, { soloLoEntendido: true, textoOriginal, permitirCambio: true });
    return true;
  }
  if (lectura.intencion === "direccion") {
    await procesarEntrante({ telefono, tipo: "direccion", texto: mensaje }, { soloLoEntendido: true, textoOriginal });
    return true;
  }
  if (lectura.intencion === "acuse") {
    await anotarSinRespuesta(admin, telefono, textoOriginal);
    return true;
  }

  let contenido: string | null = null;
  if (lectura.intencion === "fuera_de_horario") contenido = textoFueraDeHorario(etiquetaRango(config.desde, config.hasta));
  else if (lectura.intencion === "pregunta_horario" && acordado) contenido = textoCuando(acordado.horario, acordado.paraManana);
  if (!contenido) return false;

  await anotarSinRespuesta(admin, telefono, textoOriginal);
  // No se repite el mismo mensaje
  const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("mensajes_whatsapp")
    .select("id", { count: "exact", head: true })
    .eq("telefono", telefono)
    .eq("contenido", contenido)
    .gte("creado_en", hace24h);
  if (count) return false;
  await responder(admin, telefono, null, { tipo: "respuesta", cuerpo: cuerpoTexto(contenido), resumen: contenido });
  return true;
}

/** Responde a un saludo pidiendo la hora, sin gastar la aclaración "No te entendí". Máximo una vez al día. */
async function saludar(admin: Admin, telefono: string): Promise<void> {
  const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("mensajes_whatsapp")
    .select("id", { count: "exact", head: true })
    .eq("telefono", telefono)
    .eq("plantilla", MARCA_SALUDO)
    .gte("creado_en", hace24h);
  if (count) return;

  const config = configHorasDesdeEntorno(process.env);
  const contenido = textoSaludoPedirHora(etiquetaRango(config.desde, config.hasta));
  const [envio] = await enviarPorWhatsApp([{ telefono, cuerpo: cuerpoTexto(contenido) }]);
  await admin.from("mensajes_whatsapp").insert({
    paquete_id: null,
    telefono,
    direccion: "saliente",
    tipo: "respuesta",
    plantilla: MARCA_SALUDO,
    estado: envio.ok ? "enviado" : "fallido",
    contenido,
    proveedor_id: envio.id ?? null,
    error: envio.error ?? null,
  });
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

/** Si la persona aún no dio su hora y nunca se le aclaró, se le explica cómo escribirla (máximo una vez). */
async function aclararHora(admin: Admin, telefono: string, texto: string): Promise<boolean> {
  await anotarSinRespuesta(admin, telefono, texto);

  const { data: personas } = await admin.from("destinatarios").select("id").eq("telefono", telefono);
  const { count: sinHora } = await admin
    .from("paquetes")
    .select("id", { count: "exact", head: true })
    .in("destinatario_id", (personas ?? []).map((p) => p.id))
    .in("estado", ["recibido", "notificado"]);
  if (!sinHora) return false;

  const { count: yaAclarado } = await admin
    .from("mensajes_whatsapp")
    .select("id", { count: "exact", head: true })
    .eq("telefono", telefono)
    .eq("direccion", "saliente")
    .like("contenido", `${ACLARACION}%`);
  if (yaAclarado) return false;

  const config = configHorasDesdeEntorno(process.env);
  const aclaracion = textoAclararHora(etiquetaRango(config.desde, config.hasta));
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
