import { describe, expect, it } from "vitest";
import { clasificarEstado, filasDesdeTabla, planificar, unaPorGuia, type FilaSilpopack, type PaqueteActual } from "../silpopack";

const fila = (guia: string, estado: string, repartidorActual = "-", empleado = "-", terminado = "TERMINADO"): FilaSilpopack => ({
  guia,
  estado,
  empleado,
  repartidorActual,
  terminado,
});
const paquete = (guia: string, estado: string, repartidor: string | null = "julius", datos: Record<string, unknown> = {}): PaqueteActual => ({
  id: `id-${guia}`,
  numero_guia: guia,
  estado,
  repartidor_asignado_id: repartidor,
  datos_listado: datos,
});
const resolver = (nombre: string) => ({ "JOEL P1": "julius", "CARLITO REPARTIDOR": "carlito" })[nombre] ?? null;

describe("estados de Silpopack", () => {
  it.each([
    ["Entregado con éxito", "entregado"],
    ["Intento de entrega (fallido)", "intento"],
    ["Fallido", "fallido"],
    ["Paquete en entrega", "en_entrega"],
    ["El transportista final recibió la mercancía", "en_oficina"],
    ["En tránsito en el país de destino", "otro"],
  ])("%s", (texto, esperado) => {
    expect(clasificarEstado(texto)).toBe(esperado);
  });

  it("si una guía sale dos veces vale la más avanzada", () => {
    const mapa = unaPorGuia([fila("sp1", "Paquete en entrega"), fila("SP1", "Entregado con éxito"), fila("SP1", "Paquete en entrega")]);
    expect(mapa.get("SP1")?.estado).toBe("Entregado con éxito");
  });
});

describe("planificar", () => {
  it("cierra los entregados y anota lo que dice Silpopack", () => {
    const plan = planificar(
      [paquete("SP1", "confirmado"), paquete("SP2", "notificado"), paquete("SP3", "confirmado")],
      unaPorGuia([fila("SP1", "Entregado con éxito", "-", "JOEL P1", "2026-12-15 15:13"), fila("SP2", "Intento de entrega (fallido)")]),
      resolver
    );
    expect(plan.entregados).toBe(1);
    expect(plan.intentos).toBe(1);
    expect(plan.encontrados).toBe(2);
    expect(plan.cambios.find((c) => c.guia === "SP1")).toMatchObject({
      estado: "entregado",
      silpopack: { SILPOPACK_ESTADO: "Entregado con éxito", SILPOPACK_EMPLEADO: "JOEL P1", SILPOPACK_TERMINADO: "2026-12-15 15:13", SILPOPACK_REPARTIDOR: "" },
    });
    expect(plan.cambios.find((c) => c.guia === "SP2")?.estado).toBe("intento_fallido");
  });

  it("nunca reabre un paquete cerrado", () => {
    const plan = planificar(
      [paquete("SP1", "entregado"), { ...paquete("SP2", "devuelto"), motivo_devolucion: "no_localizable" }, { ...paquete("SP3", "devuelto"), motivo_devolucion: null }],
      unaPorGuia([fila("SP1", "Paquete en entrega"), fila("SP2", "Entregado con éxito"), fila("SP3", "Entregado con éxito")]),
      resolver
    );
    expect(plan.cambios.every((c) => c.estado === undefined)).toBe(true);
    expect(plan.entregados).toBe(0);
  });

  it("un devuelto por el cierre automático que Silpopack dice entregado pasa a entregado", () => {
    const sinRespuesta = { ...paquete("SP1", "devuelto"), motivo_devolucion: "sin_respuesta_destinatario" };
    const plan = planificar([sinRespuesta], unaPorGuia([fila("SP1", "Entregado con éxito")]), resolver);
    expect(plan.cambios.find((c) => c.guia === "SP1")?.estado).toBe("entregado");
    expect(plan.entregados).toBe(1);
  });

  it("un devuelto por falta de respuesta sigue devuelto si Silpopack no lo da por entregado", () => {
    const sinRespuesta = { ...paquete("SP1", "devuelto"), motivo_devolucion: "sin_respuesta_destinatario" };
    const plan = planificar([sinRespuesta], unaPorGuia([fila("SP1", "Paquete en entrega"), ]), resolver);
    expect(plan.cambios.every((c) => c.estado === undefined)).toBe(true);
    expect(plan.entregados).toBe(0);
  });

  it("no vuelve a escribir si nada cambió", () => {
    const datos = { SILPOPACK_ESTADO: "Paquete en entrega", SILPOPACK_EMPLEADO: "", SILPOPACK_REPARTIDOR: "JOEL P1", SILPOPACK_TERMINADO: "" };
    const plan = planificar([paquete("SP1", "confirmado", "julius", datos)], unaPorGuia([fila("SP1", "Paquete en entrega", "JOEL P1", "-", "")]), resolver);
    expect(plan.cambios).toEqual([]);
    expect(plan.distintos).toEqual([]);
  });

  it("avisa cuando en Silpopack lo tiene otro repartidor (no lo cambia solo)", () => {
    const plan = planificar([paquete("SP1", "confirmado", "carlito")], unaPorGuia([fila("SP1", "Paquete en entrega", "JOEL P1")]), resolver);
    expect(plan.distintos).toEqual([{ id: "id-SP1", guia: "SP1", aqui: "carlito", alla: "julius", nombreSilpopack: "JOEL P1" }]);
    expect(plan.cambios[0].estado).toBeUndefined();
  });

  it("ignora guías que no están en Courier Local", () => {
    const plan = planificar([paquete("SP1", "confirmado")], unaPorGuia([fila("SP9", "Entregado con éxito")]), resolver);
    expect(plan.encontrados).toBe(0);
    expect(plan.cambios).toEqual([]);
  });
});

describe("Excel de Silpopack", () => {
  it("lee las columnas aunque vengan con tildes y en otro orden", () => {
    const filas = filasDesdeTabla([
      ["Listado de envíos en la oficina"],
      ["", "CÓDIGO", "SERVICIO", "ESTADO", "CLIENTE", "EMPLEADO", "REPARTIDOR ACTUAL", "TELÉFONO", "TERMINADO"],
      ["", "SP1", "TEMU", "Entregado con éxito", "Ana", "HEIMI SANTANA 1", "-", "8090000000", "2026-12-15 15:13"],
      ["", "", "", "", "", "", "", "", ""],
    ]);
    expect(filas).toEqual([{ guia: "SP1", estado: "Entregado con éxito", empleado: "HEIMI SANTANA 1", repartidorActual: "-", terminado: "2026-12-15 15:13" }]);
  });

  it("explica si el Excel no es de Silpopack", () => {
    expect(filasDesdeTabla([["a", "b"]])).toHaveProperty("error");
  });
});
