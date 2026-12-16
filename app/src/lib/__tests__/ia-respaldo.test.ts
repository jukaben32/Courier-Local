import { describe, expect, it } from "vitest";
import { contextoDelMensaje, iaRespaldoActiva, interpretarSalida, rangoDeLectura } from "../whatsapp/ia-respaldo-logica";

describe("iaRespaldoActiva", () => {
  it("apagada por defecto aunque haya clave", () => {
    expect(iaRespaldoActiva({ ANTHROPIC_API_KEY: "clave" })).toBe(false);
  });

  it("necesita el interruptor en true y la clave", () => {
    expect(iaRespaldoActiva({ IA_RESPALDO_ACTIVA: "true", ANTHROPIC_API_KEY: "clave" })).toBe(true);
    expect(iaRespaldoActiva({ IA_RESPALDO_ACTIVA: "true", OPENROUTER_API_KEY: "clave" })).toBe(true);
    expect(iaRespaldoActiva({ IA_RESPALDO_ACTIVA: "true" })).toBe(false);
  });
});

describe("lectura de la IA", () => {
  const hora = (desde: number, hasta: number | null = null, dia: "hoy" | "manana" = "hoy") => ({ intencion: "hora" as const, desde, hasta, dia });

  it("una salida rara se trata como 'otra'", () => {
    expect(interpretarSalida({ intencion: "borrar_todo" }).intencion).toBe("otra");
    expect(interpretarSalida(null).intencion).toBe("otra");
  });

  it("recorta al horario de entrega", () => {
    expect(rangoDeLectura(hora(8, 22), 8 * 60)).toEqual({ desde: 9, hasta: 19, dia: "hoy" });
    expect(rangoDeLectura(hora(20, 21), 8 * 60)).toBeNull();
    expect(rangoDeLectura(hora(14), 8 * 60)).toEqual({ desde: 14, hasta: 15, dia: "hoy" });
  });

  it("si ya no da tiempo hoy, es mañana", () => {
    expect(rangoDeLectura(hora(12, 13), 11 * 60 + 31)?.dia).toBe("hoy");
    expect(rangoDeLectura(hora(12, 13), 12 * 60 + 45)?.dia).toBe("manana");
  });

  it("solo la intención 'hora' cambia horas", () => {
    expect(rangoDeLectura({ intencion: "pregunta_horario", desde: 12, hasta: 13, dia: "hoy" }, 600)).toBeNull();
  });

  it("da a Claude la hora actual, lo acordado y el mensaje", () => {
    expect(contextoDelMensaje("11:31", null, "toy en casa")).toContain("ninguna todavía");
  });
});
