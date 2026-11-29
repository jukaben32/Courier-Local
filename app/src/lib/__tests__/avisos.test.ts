import { describe, expect, it } from "vitest";
import { historialDeAvisos, mensajesDeAvisos, telefonoParaCliente, type PaqueteNuevo } from "../whatsapp/avisos";

const paquete = (id: string): PaqueteNuevo => ({
  id,
  numero_guia: id,
  nombre_etiqueta: "Ana Pérez",
  destinatario_id: "d1",
  destinatarios: { telefono: "8295550123" },
  repartidores: { telefono: "18095550101" },
});

describe("avisos con el teléfono del repartidor", () => {
  it("da formato al teléfono y rechaza el que no sirve", () => {
    expect(telefonoParaCliente("18095550101")).toContain("0101");
    expect(telefonoParaCliente("123")).toBeNull();
    expect(telefonoParaCliente(null)).toBeNull();
  });

  it("un solo mensaje por persona, con sus guías y el teléfono", () => {
    const [m] = mensajesDeAvisos([[paquete("A1"), paquete("A2")]]);
    const enviado = JSON.stringify(m.cuerpo);
    expect(enviado).toContain("aviso_repartidor");
    expect(enviado).toContain("2 paquetes: A1, A2");
    expect(enviado).toContain(telefonoParaCliente("18095550101"));
  });

  it("anota el cambio de repartidor con su plantilla; lo fallido no queda avisado", () => {
    const grupos = [[paquete("A1")]];
    const mensajes = mensajesDeAvisos(grupos, "cambio_repartidor");
    const r = historialDeAvisos(grupos, mensajes, [{ ok: false, error: "x" }], "cambio_repartidor");
    expect(r.filas[0]).toMatchObject({ plantilla: "cambio_repartidor", estado: "fallido" });
    expect(r.idsAvisados).toEqual([]);
  });
});
