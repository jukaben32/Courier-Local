import { describe, expect, it, vi } from "vitest";
import { cuerpoBotones, cuerpoPlantilla, enviarMensajes, type ConfigEnvio, type MensajeSaliente } from "../whatsapp/envio";
import { firmaMetaValida } from "../whatsapp/firma";
import {
  franjasDisponibles,
  interpretarAvisoMeta,
  opcionesFranjas,
  tituloFranja,
  type Franja,
} from "../whatsapp/mensajes";
import { PLANTILLAS, accionDeBoton, parametrosAvisoLlegada, textoGuias, textoPedirUbicacion, textoUbicacionRecibida } from "../whatsapp/plantillas";
import { createHmac } from "node:crypto";

const FRANJAS: Franja[] = [
  { codigo: "AM", hora_inicio: "09:00:00", hora_fin: "12:00:00" },
  { codigo: "MID", hora_inicio: "12:00:00", hora_fin: "15:00:00" },
  { codigo: "PM", hora_inicio: "15:00:00", hora_fin: "18:00:00" },
];

describe("franjas", () => {
  it("el día del camión (12:30) ya no ofrece la mañana", () => {
    expect(franjasDisponibles(FRANJAS, "12:30").map((f) => f.codigo)).toEqual(["MID", "PM"]);
    expect(franjasDisponibles(FRANJAS, "19:00")).toHaveLength(0);
  });

  it("los títulos de botón caben en 20 caracteres", () => {
    expect(tituloFranja(FRANJAS[0])).toBe("9:00 am a 12:00 pm");
    for (const f of FRANJAS) expect(tituloFranja(f).length).toBeLessThanOrEqual(20);
    expect(opcionesFranjas(FRANJAS).map((o) => o.id)).toEqual(["franja:AM", "franja:MID", "franja:PM"]);
  });
});

describe("plantillas", () => {
  it("cada plantilla tiene un ejemplo por cada hueco {{n}} y botones de hasta 25 caracteres", () => {
    for (const p of Object.values(PLANTILLAS)) {
      const huecos = new Set(p.cuerpo.match(/\{\{\d+\}\}/g) ?? []);
      expect(p.ejemplos).toHaveLength(huecos.size);
      for (const b of p.botones) expect(b.texto.length).toBeLessThanOrEqual(25);
    }
  });

  it("arma los valores del aviso con una o varias guías", () => {
    expect(textoGuias(["A1"])).toBe("guía A1");
    expect(textoGuias(["A1", "A2"])).toBe("2 paquetes: A1, A2");
    expect(textoGuias(["A", "B", "C", "D"])).toBe("4 paquetes");
    expect(parametrosAvisoLlegada("María Pérez", ["A1"], "809-555-0101")).toEqual(["María", "guía A1", "809-555-0101"]);
  });

  it("reconoce el botón tocado aunque cambien tildes o mayúsculas", () => {
    expect(accionDeBoton("Reprogramar entrega")).toBe("coordinar");
    expect(accionDeBoton("PASO A BUSCARLO")).toBe("retiro");
    expect(accionDeBoton("Reprogramar entrega")).toBe("coordinar");
    expect(accionDeBoton("hola")).toBeNull();
  });
});

describe("interpretarAvisoMeta (webhook de Meta)", () => {
  const aviso = (value: object, field = "messages") => ({
    entry: [{ changes: [{ field, value: { metadata: { phone_number_id: "111" }, ...value } }] }],
  });
  const entrante = (mensaje: object) => aviso({ messages: [{ id: "wamid.1", from: "18295550123", ...mensaje }] });

  it("entiende texto, ubicación, botón y foto", () => {
    expect(interpretarAvisoMeta(entrante({ type: "text", text: { body: "entre 2 y 4" } }))).toEqual([
      { eventoId: "wamid.1", clase: "entrante", telefono: "8295550123", texto: "entre 2 y 4" },
    ]);
    expect(interpretarAvisoMeta(entrante({ type: "location", location: { latitude: 18.45, longitude: -69.3 } }))[0]).toMatchObject({
      ubicacion: { lat: 18.45, lng: -69.3 },
    });
    expect(interpretarAvisoMeta(entrante({ type: "button", button: { text: "Reprogramar entrega" } }))[0]).toMatchObject({
      boton: { tipo: "accion", accion: "coordinar" },
    });
    expect(interpretarAvisoMeta(entrante({ type: "image", image: { id: "999" } }))[0]).toMatchObject({ adjunto: "foto", archivoId: "999" });
    expect(interpretarAvisoMeta(entrante({ type: "audio" }))[0]).toMatchObject({ adjunto: "audio" });
  });

  it("traduce los estados y da un id distinto a cada uno", () => {
    const eventos = interpretarAvisoMeta(
      aviso({
        statuses: [
          { id: "m1", status: "read" },
          { id: "m2", status: "failed", errors: [{ code: 131031, title: "Business Account locked" }] },
        ],
      })
    );
    expect(eventos).toEqual([
      { eventoId: "m1:leido", clase: "estado", mensajeId: "m1", estado: "leido", error: null },
      { eventoId: "m2:fallido", clase: "estado", mensajeId: "m2", estado: "fallido", error: "Business Account locked (código 131031)" },
    ]);
  });

  it("ignora otro número del negocio, otros países, otros campos y basura", () => {
    const texto = entrante({ type: "text", text: { body: "x" } });
    expect(interpretarAvisoMeta(texto, "222")).toEqual([]);
    expect(interpretarAvisoMeta(texto, "111")).toHaveLength(1);
    expect(interpretarAvisoMeta(entrante({ from: "573001234567", type: "text", text: { body: "x" } }))).toEqual([]);
    expect(interpretarAvisoMeta(aviso({ statuses: [{ id: "m", status: "read" }] }, "account_alerts"))).toEqual([]);
    expect(interpretarAvisoMeta(null)).toEqual([]);
  });
});

describe("firmaMetaValida", () => {
  const secreto = "secreto";
  const cuerpo = '{"id":"evt_1"}';
  const firma = "sha256=" + createHmac("sha256", secreto).update(cuerpo).digest("hex");

  it("acepta la firma correcta y rechaza cuerpos alterados, firmas falsas y secretos vacíos", () => {
    expect(firmaMetaValida(cuerpo, firma, secreto)).toBe(true);
    expect(firmaMetaValida('{"id":"evt_2"}', firma, secreto)).toBe(false);
    expect(firmaMetaValida(cuerpo, `sha256=${"a".repeat(64)}`, secreto)).toBe(false);
    expect(firmaMetaValida(cuerpo, null, secreto)).toBe(false);
    expect(firmaMetaValida(cuerpo, firma, "")).toBe(false);
  });
});

describe("enviarMensajes (envío masivo)", () => {
  const mensajes = (n: number): MensajeSaliente[] =>
    Array.from({ length: n }, (_, i) => ({ telefono: `829555${String(i).padStart(4, "0")}`, cuerpo: cuerpoPlantilla("aviso_paquete_llegada", ["A", "B", "C"]) }));
  const respuestaOk = (id: string) => new Response(JSON.stringify({ messages: [{ id }] }), { status: 200 });
  const base: Omit<ConfigEnvio, "fetchFn"> = { token: "k", phoneNumberId: "111", esperar: async () => {} };

  it("envía 300 mensajes sin pasar del límite de peticiones simultáneas y en orden", async () => {
    let activas = 0;
    let maxActivas = 0;
    let llamadas = 0;
    const fetchFn = vi.fn(async () => {
      activas += 1;
      llamadas += 1;
      maxActivas = Math.max(maxActivas, activas);
      await new Promise((r) => setTimeout(r, 1));
      activas -= 1;
      return respuestaOk(`id-${llamadas}`);
    }) as unknown as typeof fetch;

    const resultados = await enviarMensajes(mensajes(300), { ...base, fetchFn, concurrencia: 25 });
    expect(resultados).toHaveLength(300);
    expect(resultados.every((r) => r.ok && r.id)).toBe(true);
    expect(maxActivas).toBeLessThanOrEqual(25);
    expect(maxActivas).toBeGreaterThan(1);
  });

  it("reintenta cuando Meta pide esperar (429) y respeta Retry-After", async () => {
    const esperar = vi.fn(async () => {});
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "2" } }))
      .mockResolvedValueOnce(respuestaOk("x1")) as unknown as typeof fetch;
    const [r] = await enviarMensajes(mensajes(1), { ...base, fetchFn, esperar });
    expect(r).toEqual({ ok: true, id: "x1" });
    expect(esperar).toHaveBeenCalledWith(2000);
  });

  it("un número inválido (4xx) falla sin reintentos y no frena a los demás", async () => {
    let llamada = 0;
    const fetchFn = vi.fn(async () => {
      llamada += 1;
      return llamada === 2
        ? new Response(JSON.stringify({ error: { message: "Número inválido" } }), { status: 400 })
        : respuestaOk(`ok-${llamada}`);
    }) as unknown as typeof fetch;
    const r = await enviarMensajes(mensajes(3), { ...base, fetchFn, concurrencia: 1 });
    expect(r.map((x) => x.ok)).toEqual([true, false, true]);
    expect(r[1].error).toBe("Número inválido");
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("agota los reintentos con errores 500 y manda el token", async () => {
    const mock = vi.fn(async () => new Response("{}", { status: 503 }));
    const [r] = await enviarMensajes(mensajes(1), { ...base, fetchFn: mock as unknown as typeof fetch });
    expect(r.ok).toBe(false);
    expect(mock).toHaveBeenCalledTimes(4);
    const init = (mock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body as string)).toMatchObject({ messaging_product: "whatsapp", to: "18295550000", type: "template" });
    expect((mock.mock.calls[0] as unknown[])[0]).toBe("https://graph.facebook.com/v27.0/111/messages");
  });

  it("limita los botones a 3", () => {
    expect(() => cuerpoBotones("x", [])).toThrow();
    expect(() => cuerpoBotones("x", Array.from({ length: 4 }, (_, i) => ({ id: `${i}`, titulo: "a" })))).toThrow();
  });
});

describe("aviso nuevo: llamar al repartidor", () => {
  it("la plantilla no pide hora, da el teléfono del repartidor y pide la ubicación", () => {
    const p = PLANTILLAS.avisoLlamar;
    expect(p.cuerpo).toContain("{{3}} para coordinar la entrega hoy, antes de las 7:00 p. m.");
    expect(p.cuerpo).toContain("ubicación");
    expect(p.cuerpo).not.toMatch(/de 12 a 2|entre 2 y 4/);
    expect(p.cuerpo.startsWith("{{")).toBe(false);
    expect(p.cuerpo.endsWith("}}")).toBe(false);
  });

  it("las respuestas del bot mandan a acordar la hora con el repartidor", () => {
    expect(textoUbicacionRecibida("809-555-0101")).toContain("al 809-555-0101 para acordar la hora");
    expect(textoUbicacionRecibida(null)).toContain("Tu repartidor te contactará");
    expect(textoPedirUbicacion("809-555-0101")).toMatch(/^No te entendí/);
  });
});
