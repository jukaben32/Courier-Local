import { describe, expect, it } from "vitest";
import { esAcuse, pareceDireccion } from "../whatsapp/direccion";
import { enlaceDeMapa, esPregunta, esRespuestaAutomatica, separarSaludo } from "../whatsapp/entender";
import { interpretarRango } from "../whatsapp/rango";

// Mensajes que escribieron clientes reales (2 al 15 de diciembre) y que antes no se entendían.
// 10:00 am en RD (UTC-4)
const DIEZ_AM = new Date("2026-12-15T14:00:00Z");
const OCHO_PM = new Date("2026-12-16T00:00:00Z");

describe("horas mal escritas", () => {
  it.each([
    ["Alas 2", 14, 15],
    ["Estaré en casa como ala 2", 14, 15],
    ["Buenas tardes ahora mismo no estoy en mi casa el eso de 6", 18, 19],
    ["de 12 a 2de la tarde la demás hora no estaré", 12, 14],
    ["12_2pm", 12, 14],
    ["12-2 am 4-6 pm", 16, 18],
  ])("%s", (texto, desde, hasta) => {
    expect(interpretarRango(texto, DIEZ_AM)).toEqual({ desde, hasta, dia: "hoy" });
  });

  it("a la hora que quieran = cualquier hora", () => {
    expect(interpretarRango("Cuando vayan para allá me pueden llamar a la hora que quieran", DIEZ_AM)).toEqual({ desde: 10, hasta: 19, dia: "hoy" });
  });
});

describe("puede recibir ahora", () => {
  it.each([
    "Ahora mismo si es posible",
    "Puedo recibirlo ahora",
    "Pueden venir ahora",
    "Puede traerlo ahora",
    "Ahoramismo",
    "Si gusta ahora",
    "Los espero",
    "Estoy en casa",
    "estoy disponible",
    "Estoy en casa para recibir",
    "Ahora mismo estoy disponible lo puedes traer",
    "Okay ahora mismo estoy en mi casa si él puede traerme lo que me lo traiga muchas gracias",
    "Lo puedo entregar ahora",
    "Si es posible lo puedo recibir ahora mismo",
    "Ya pueden venir",
  ])("%s", (texto) => {
    expect(interpretarRango(texto, DIEZ_AM)).toEqual({ desde: 10, hasta: 12, dia: "hoy" });
  });

  it.each(["Buenas tardes, mas tardes porque no estoy en San Pedro ahora", "Estaré disponible a esa hora", "Cuando este en la casa te envío la ubicación"])(
    "no es ahora: %s",
    (texto) => {
      expect(interpretarRango(texto, DIEZ_AM)).toBeNull();
    }
  );

  it("de noche ya no se puede", () => {
    expect(interpretarRango("ahora mismo", OCHO_PM)).toBeNull();
  });
});

describe("saludos", () => {
  it.each(["Hola", "Buenas tardes", "Hola buenas tardes Dios te bendiga más", "¡Buenas tardes!", "Hola cómo estás", "Hola como Eata", "Buenos días!!", "Hola buenas tardes 🙏", "Saludos", "Klk", "Buen dia", "hola"])(
    "solo saludo: %s",
    (texto) => {
      expect(separarSaludo(texto).soloSaludo).toBe(true);
    }
  );

  it("separa el saludo de lo demás", () => {
    expect(separarSaludo("Hola estoy disponible")).toEqual({ soloSaludo: false, resto: "estoy disponible" });
    expect(separarSaludo("Buenas ok").resto).toBe("ok");
    expect(separarSaludo("Hola si").resto).toBe("si");
    expect(separarSaludo("Te espero")).toEqual({ soloSaludo: false, resto: "Te espero" });
    expect(separarSaludo("entre 2 y 4")).toEqual({ soloSaludo: false, resto: "entre 2 y 4" });
  });
});

describe("respuestas automáticas de negocios", () => {
  it.each([
    "Gracias por comunicarte con Delivery Flash. ¿Cómo podemos ayudarte?",
    "✨❤️ Gracias por comunicarte con Santaortiz_Tejidos,  te responderemos lo antes posible.✨❤️",
    "¡Hola! Gracias por contactar a Mundo Equipo 🛒⚡ Vendemos celulares",
  ])("%s", (texto) => {
    expect(esRespuestaAutomatica(texto)).toBe(true);
  });
  it("un cliente normal no", () => {
    expect(esRespuestaAutomatica("Gracias ya le escribí")).toBe(false);
  });
});

describe("preguntas y reclamos (van con el repartidor)", () => {
  it.each([
    "A qué hora estaría llegando a mi domicilio?",
    "Por donde andas",
    "En qué tiempo estás allá",
    "El repartidor no me ha escrito",
    "Escribí a ese número y nadie me respondió",
    "Que paso Me quedé esperando  ayer",
    "Cual de los 2?",
    "Hay q escribirle a ese número?",
  ])("%s", (texto) => {
    expect(esPregunta(texto)).toBe(true);
  });
  it.each(["Cuando este en la casa te envío la ubicación", "Estoy en casa", "entre 2 y 4"])("no es pregunta: %s", (texto) => {
    expect(esPregunta(texto)).toBe(false);
  });
});

describe("enlaces de Google Maps", () => {
  it("con coordenadas es la ubicación", () => {
    expect(enlaceDeMapa("https://maps.google.com/?q=18.450119,-69.304100")).toEqual({ punto: { lat: 18.450119, lng: -69.3041 } });
  });
  it("el enlace corto se guarda tal cual", () => {
    expect(enlaceDeMapa("https://maps.app.goo.gl/3GZaMWqMvRtfyaQy7?g_st=aw")).toEqual({ enlace: "https://maps.app.goo.gl/3GZaMWqMvRtfyaQy7?g_st=aw" });
  });
  it("sin enlace, nada", () => {
    expect(enlaceDeMapa("Estoy en casa")).toBeNull();
  });
});

describe("direcciones cortas", () => {
  it.each(["Urbanización Mallén", "Colina #1", "Metro country club Juandolio", "Los apartamentos que están al lado de Senasa", "En la calle Imbert"])(
    "%s",
    (texto) => {
      expect(pareceDireccion(texto)).toBe(true);
    }
  );
  it.each(["Estoy en san Pedro", "No me lo pueden traer a esta dirección", "Ya el tiene la ubicación", "Estoy en casa", "Para mañana será de 4 a 6"])(
    "no es dirección: %s",
    (texto) => {
      expect(pareceDireccion(texto)).toBe(false);
    }
  );
});

describe("acuses (no necesitan respuesta)", () => {
  it.each(["Okey gracias", "Ok muchas gracias", "Bien 👍🏾", "👍🏾", "Gracias ya le escribí", "Ok gracias le escribí al número", "Ok ya se la envié a ella", "ok", "si", "Perfecto, gracias!"])(
    "%s",
    (texto) => {
      expect(esAcuse(texto)).toBe(true);
    }
  );
  it.each(["Estoy en casa", "Ya pueden venir", "entre 2 y 4", "No me lo pueden traer a esta dirección"])("no es acuse: %s", (texto) => {
    expect(esAcuse(texto)).toBe(false);
  });
});

describe("habla dominicana y casos del 16-dic", () => {
  // 11:31 am en RD
  const ONCE_Y_MEDIA = new Date("2026-12-16T15:31:00Z");

  it("de 12 a 1 escrito a las 11:31 es HOY (antes lo mandaba a mañana)", () => {
    expect(interpretarRango("Puedo de 12 a 1 de la tarde", ONCE_Y_MEDIA)).toEqual({ desde: 12, hasta: 13, dia: "hoy" });
  });

  it.each([
    ["toy en casa", 11, 13],
    ["a la do", 14, 15],
    ["de do a cuatro", 14, 16],
    ["12.2", 12, 14],
    ["12/2", 12, 14],
    ["a partir de las 4", 16, 19],
    ["depue de la sei", 18, 19],
    ["Tiene que ser hoy", 12, 19],
    ["Si, estaré disponible el día de hoy para recibir", 12, 19],
  ])("%s", (texto, desde, hasta) => {
    expect(interpretarRango(texto, ONCE_Y_MEDIA)).toEqual({ desde, hasta, dia: "hoy" });
  });

  it.each(["ahorita le digo", "horita llego", "no puedo el día de hoy"])("no es 'ahora': %s", (texto) => {
    expect(interpretarRango(texto, ONCE_Y_MEDIA)).toBeNull();
  });
});
