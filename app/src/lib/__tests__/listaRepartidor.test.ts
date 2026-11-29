import { describe, expect, it } from "vitest";
import { filasLista, textoWhatsAppRepartidor, type PaqueteLista } from "../listaRepartidor";

const p = (guia: string, estado: string, sector: string): PaqueteLista => ({
  numero_guia: guia,
  nombre_etiqueta: `Cliente ${guia}`,
  estado,
  telefono: "8295550123",
  sector,
  direccion: null,
  hora: estado === "confirmado" ? "2 a 4 pm" : null,
});

describe("lista del repartidor", () => {
  const paquetes = [p("A", "confirmado", "Colina"), p("B", "recibido", "Barrio Azul"), p("C", "notificado", "Colina"), p("D", "recibido", "Altos")];

  it("primero los que hay que llamar, luego avisados y confirmados", () => {
    expect(filasLista(paquetes).map((f) => f.guia)).toEqual(["D", "B", "C", "A"]);
    expect(filasLista(paquetes)[0]).toMatchObject({ estado: "SIN AVISO: llamar", telefono: "829-555-0123" });
  });

  it("el mensaje cuenta todo y enumera solo a quién llamar", () => {
    const texto = textoWhatsAppRepartidor("Julius Manuel Perez", paquetes);
    expect(texto).toContain("Hola Julius, tu ruta de hoy: 4 paquetes.");
    expect(texto).toContain("✅ 1 ya confirmaron hora · 📨 1 avisados");
    expect(texto).toContain("Estos 2 NO recibieron aviso");
    expect(texto).toContain("1. Cliente D · 829-555-0123 · Altos");
    expect(texto).not.toContain("Cliente A");
  });

  it("si todos fueron avisados, no hay lista de llamadas", () => {
    expect(textoWhatsAppRepartidor("Edwin", [p("A", "notificado", "X")])).toContain("Todos recibieron el aviso");
  });
});
