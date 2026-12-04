import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { diaDeRD } from "@/lib/periodoPago";
import { formatearTelefono, normalizarTelefonoRD } from "@/lib/telefono";
import { enviarPorWhatsApp } from "./cliente";
import { cuerpoTexto } from "./envio";
import { bloquesDisponibles, columnaDeHora, etiquetaRango, franjaDeHora, horaDeColumna } from "./horas";
import { menuSoloHoras } from "./menuHoras";
import { configHorasDesdeEntorno } from "./proveedor";
import { franjasDisponibles, horaLocalRD, tituloFranja, type Entrante, type Franja } from "./mensajes";
import { ACCION_COORDINAR, ACCION_OTRA_PERSONA, ACCION_RETIRO, TEXTOS, textoConfirmacionFinal, textoOtraPersona, textoUbicacionRecibida } from "./plantillas";

type Admin = ReturnType<typeof createAdminClient>;

const ESTADOS_COORDINABLES = ["recibido", "notificado", "confirmado"];
const ESTADOS_ESPERANDO = ["recibido", "notificado"];
export const ESTADOS_CON_RUTA = ["recibido", "notificado", "confirmado", "en_ruta"];

interface PaqueteAbierto {
  id: string;
  estado: string;
  nombre_etiqueta: string;
  ventana_horaria: string | null;
  hora_preferida: string | null;
  ubicacion_entrega_lat: number | null;
  direccion_entrega_texto: string | null;
}

/** La ubicación puede ser el pin o la dirección escrita por el cliente. */
const tieneUbicacion = (p: PaqueteAbierto) => p.ubicacion_entrega_lat !== null || !!p.direccion_entrega_texto;

export async function paquetesDelCliente(admin: Admin, telefono: string, estados: string[]): Promise<PaqueteAbierto[]> {
  const { data: personas } = await admin.from("destinatarios").select("id").eq("telefono", telefono);
  const ids = (personas ?? []).map((p) => p.id);
  if (ids.length === 0) return [];

  const { data } = await admin
    .from("paquetes")
    .select("id, estado, nombre_etiqueta, ventana_horaria, hora_preferida, ubicacion_entrega_lat, direccion_entrega_texto")
    .in("destinatario_id", ids)
    .in("estado", estados)
    .order("fecha_recibido");
  return (data ?? []) as PaqueteAbierto[];
}

interface Respuesta {
  tipo: "franjas" | "respuesta";
  cuerpo: Record<string, unknown>;
  resumen: string;
}

/** Envía una respuesta libre al cliente y la deja anotada en el historial. */
export async function responder(admin: Admin, telefono: string, paqueteId: string | null, r: Respuesta): Promise<boolean> {
  const [resultado] = await enviarPorWhatsApp([{ telefono, cuerpo: r.cuerpo }]);
  await admin.from("mensajes_whatsapp").insert({
    paquete_id: paqueteId,
    telefono,
    direccion: "saliente",
    tipo: r.tipo,
    estado: resultado.ok ? "enviado" : "fallido",
    contenido: r.resumen,
    proveedor_id: resultado.id ?? null,
    error: resultado.error ?? null,
  });
  return resultado.ok;
}

const texto = (t: string): Pick<Respuesta, "cuerpo" | "resumen"> => ({ cuerpo: cuerpoTexto(t), resumen: t });

/** Pregunta la hora ofreciendo las que quedan hoy y guarda el menú para entender luego un "2". */
async function pedirFranjas(admin: Admin, telefono: string, paqueteId: string | null, introduccion: string): Promise<void> {
  const config = configHorasDesdeEntorno(process.env);
  if (bloquesDisponibles(new Date(), config).length === 0) {
    await responder(admin, telefono, paqueteId, { tipo: "respuesta", ...texto(TEXTOS.sinFranjas) });
    return;
  }
  const menu = menuSoloHoras(introduccion, { ahora: new Date(), config });
  const enviado = await responder(admin, telefono, paqueteId, { tipo: "franjas", cuerpo: cuerpoTexto(menu.texto), resumen: introduccion });
  if (!enviado) return;
  const { error } = await admin.from("menus_whatsapp").upsert({ telefono, opciones: menu.opciones, creado_en: new Date().toISOString() });
  if (error) console.error("No se pudo guardar el menú de opciones:", error.message);
}

/**
 * Cuando ya hay hora y ubicación se manda UN solo mensaje de cierre, con el
 * nombre y el teléfono del repartidor para que arreglen cualquier detalle directamente.
 */
async function confirmarCoordinacion(admin: Admin, telefono: string, paqueteIds: string[]): Promise<void> {
  const { data } = await admin
    .from("paquetes")
    .select("id, nombre_etiqueta, ventana_horaria, hora_preferida, hora_hasta, dia_entrega, repartidores!paquetes_repartidor_asignado_id_fkey(nombre, telefono)")
    .in("id", paqueteIds)
    .eq("estado", "confirmado")
    .order("fecha_recibido")
    .limit(1);
  const paquete = (data ?? [])[0] as unknown as
    | {
        id: string;
        nombre_etiqueta: string;
        ventana_horaria: string | null;
        hora_preferida: string | null;
        hora_hasta: string | null;
        dia_entrega: string | null;
        repartidores: { nombre: string; telefono: string | null } | null;
      }
    | undefined;
  if (!paquete) return;

  const { data: franjas } = await admin.from("franjas").select("codigo, hora_inicio, hora_fin");
  const franja = ((franjas ?? []) as Franja[]).find((f) => f.codigo === paquete.ventana_horaria);
  const hora = horaDeColumna(paquete.hora_preferida);
  const horario = hora !== null ? etiquetaRango(hora, horaDeColumna(paquete.hora_hasta) ?? hora + 1) : franja ? tituloFranja(franja) : null;
  const paraManana = paquete.dia_entrega !== null && paquete.dia_entrega > diaDeRD(new Date());

  const telefonoRepartidor = paquete.repartidores?.telefono ?? null;
  const normalizado = telefonoRepartidor ? normalizarTelefonoRD(telefonoRepartidor) : null;
  const repartidor = paquete.repartidores
    ? { nombre: paquete.repartidores.nombre, telefono: normalizado ? formatearTelefono(normalizado) : telefonoRepartidor }
    : null;

  await responder(admin, telefono, paquete.id, {
    tipo: "respuesta",
    ...texto(textoConfirmacionFinal(horario, paquete.nombre_etiqueta, repartidor, paraManana)),
  });
}

/** Teléfono del repartidor del primer paquete, ya con formato para el cliente; null si no tiene. */
export async function telefonoDelRepartidor(admin: Admin, paqueteId: string): Promise<string | null> {
  const { data } = await admin.from("paquetes").select("repartidores!paquetes_repartidor_asignado_id_fkey(telefono)").eq("id", paqueteId).maybeSingle();
  const crudo = (data as unknown as { repartidores: { telefono: string | null } | null } | null)?.repartidores?.telefono;
  const normalizado = crudo ? normalizarTelefonoRD(crudo) : null;
  return normalizado ? formatearTelefono(normalizado) : null;
}

/**
 * Dio su ubicación y no ha dicho hora: queda confirmado "sin horario" (entra a la ruta del repartidor) y se le
 * recuerda que la hora la acuerda con su repartidor.
 */
async function confirmarSinHora(admin: Admin, telefono: string, abiertos: PaqueteAbierto[]): Promise<void> {
  const esperando = abiertos.filter((p) => ESTADOS_ESPERANDO.includes(p.estado));
  if (esperando.length === 0) return;
  await admin
    .from("paquetes")
    .update({ estado: "confirmado", hora_confirmacion: new Date().toISOString() })
    .in("id", esperando.map((p) => p.id))
    .in("estado", ESTADOS_ESPERANDO);
  await responder(admin, telefono, esperando[0].id, {
    tipo: "respuesta",
    ...texto(textoUbicacionRecibida(await telefonoDelRepartidor(admin, esperando[0].id))),
  });
}

/**
 * Lo que pasa cuando un cliente escribe o toca un botón. Sin sesión de usuario: usa la clave de
 * servidor. Cada paso solo toca los paquetes de ESE teléfono que están en un estado válido.
 */
export async function procesarEntrante(
  entrante: Entrante,
  opciones: { soloLoEntendido?: boolean; /** Lo que escribió el cliente tal cual ("2", "a la 1"). */ textoOriginal?: string } = {}
): Promise<void> {
  const admin = createAdminClient();
  // Una hora elegida de un menú equivale a un rango de una hora
  if (entrante.tipo === "hora") {
    entrante = { telefono: entrante.telefono, tipo: "rango", desde: entrante.hora, hasta: entrante.hora + 1, dia: "hoy" };
  }
  const { telefono } = entrante;

  const abiertos = await paquetesDelCliente(admin, telefono, ESTADOS_CON_RUTA);
  const primero = abiertos[0]?.id ?? null;

  await admin.from("mensajes_whatsapp").insert({
    paquete_id: primero,
    telefono,
    direccion: "entrante",
    tipo: "respuesta",
    estado: "entregado",
    contenido: opciones.textoOriginal ?? (entrante.tipo === "texto" ? entrante.texto : `${entrante.tipo}`),
  });

  if (abiertos.length === 0) {
    // En un número compartido con personas, quien no tiene paquetes no recibe respuesta automática
    if (!opciones.soloLoEntendido) {
      await responder(admin, telefono, null, { tipo: "respuesta", ...texto(TEXTOS.sinPaquetes) });
    }
    return;
  }

  if (entrante.tipo === "ubicacion") {
    const yaTeniaUbicacion = abiertos.some(tieneUbicacion);
    await admin
      .from("paquetes")
      .update({
        ubicacion_entrega_lat: entrante.lat,
        ubicacion_entrega_lng: entrante.lng,
        ubicacion_entrega_en: new Date().toISOString(),
      })
      .in("id", abiertos.map((p) => p.id));

    // Solo se responde la primera vez que manda su ubicación: con hora, el cierre; sin hora, que la acuerde con su repartidor
    if (yaTeniaUbicacion) return;
    const confirmados = abiertos.filter((p) => p.estado === "confirmado");
    if (confirmados.length > 0) await confirmarCoordinacion(admin, telefono, confirmados.map((p) => p.id));
    else await confirmarSinHora(admin, telefono, abiertos);
    return;
  }

  // Solo se pueden coordinar los paquetes que aún no salen en ruta ni están en retiro
  // Lo que el cliente elige aplica a los paquetes que esperan su respuesta; los que ya tienen horario
  // confirmado solo cambian si no queda ninguno esperando (el cliente está reprogramando).
  if (entrante.tipo === "direccion") {
    const yaTeniaUbicacion = abiertos.some(tieneUbicacion);
    await admin
      .from("paquetes")
      .update({ direccion_entrega_texto: entrante.texto.trim().slice(0, 500), ubicacion_entrega_en: new Date().toISOString() })
      .in("id", abiertos.map((p) => p.id));
    // Igual que con el pin
    if (yaTeniaUbicacion) return;
    const confirmados = abiertos.filter((p) => p.estado === "confirmado");
    if (confirmados.length > 0) await confirmarCoordinacion(admin, telefono, confirmados.map((p) => p.id));
    else await confirmarSinHora(admin, telefono, abiertos);
    return;
  }

  const coordinables = abiertos.filter((p) => ESTADOS_COORDINABLES.includes(p.estado));
  const esperando = coordinables.filter((p) => ESTADOS_ESPERANDO.includes(p.estado));
  const objetivo = (esperando.length > 0 ? esperando : coordinables).map((p) => p.id);

  if (entrante.tipo === "franja") {
    const { data } = await admin.from("franjas").select("codigo, hora_inicio, hora_fin").order("hora_inicio");
    const disponibles = franjasDisponibles((data ?? []) as Franja[], horaLocalRD());
    if (!disponibles.some((f) => f.codigo === entrante.codigo)) {
      await pedirFranjas(admin, telefono, primero, TEXTOS.franjaPasada);
      return;
    }
    await admin
      .from("paquetes")
      .update({
        estado: "confirmado",
        ventana_horaria: entrante.codigo,
        hora_confirmacion: new Date().toISOString(),
      })
      .in("id", objetivo);
    if (abiertos.some(tieneUbicacion)) await confirmarCoordinacion(admin, telefono, objetivo);
    return;
  }

  if (entrante.tipo === "rango") {
    // Ya tiene hora y ubicación: cualquier cambio lo arregla con el repartidor, el bot no insiste.
    // Si solo había dado la ubicación (sin hora), la hora que escriba sí se guarda.
    if (abiertos.some((p) => p.estado === "confirmado" && tieneUbicacion(p) && (p.hora_preferida || p.ventana_horaria))) return;

    await admin
      .from("paquetes")
      .update({
        estado: "confirmado",
        ventana_horaria: franjaDeHora(entrante.desde),
        hora_preferida: columnaDeHora(entrante.desde),
        hora_hasta: columnaDeHora(entrante.hasta),
        dia_entrega: entrante.dia === "manana" ? diaDeRD(new Date(Date.now() + 24 * 60 * 60 * 1000)) : null,
        hora_confirmacion: new Date().toISOString(),
      })
      .in("id", objetivo);
    if (abiertos.some(tieneUbicacion)) await confirmarCoordinacion(admin, telefono, objetivo);
    return;
  }

  if (entrante.tipo === "accion") {
    if (entrante.accion === ACCION_COORDINAR) {
      await pedirFranjas(admin, telefono, primero, TEXTOS.pedirFranja);
    } else if (entrante.accion === ACCION_RETIRO) {
      await admin
        .from("paquetes")
        .update({ estado: "retiro_oficina" })
        .in("id", objetivo);
      await responder(admin, telefono, primero, { tipo: "respuesta", ...texto(TEXTOS.retiro) });
    } else if (entrante.accion === ACCION_OTRA_PERSONA) {
      // Un solo mensaje: la cédula que debe llevar quien reciba y, si aún falta, la ubicación u hora
      const faltaUbicacion = !abiertos.some(tieneUbicacion);
      const faltaHora = !abiertos.some((p) => p.estado === "confirmado");
      await responder(admin, telefono, primero, { tipo: "respuesta", ...texto(textoOtraPersona(faltaUbicacion, faltaHora)) });
    }
    return;
  }

  if (!opciones.soloLoEntendido) {
    await responder(admin, telefono, primero, { tipo: "respuesta", ...texto(TEXTOS.usarBotones) });
  }
}
