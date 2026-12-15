import { redirect } from "next/navigation";
import { leerAjustes } from "@/lib/ajustesDatos";
import { createClient } from "@/lib/supabase/server";
import { Escaner } from "./Escaner";

export const dynamic = "force-dynamic";

interface Fila {
  numero_guia: string;
  nombre_etiqueta: string;
  escaneado_en: string | null;
  repartidores: { nombre: string } | null;
}

const ESTADOS = ["recibido", "notificado", "confirmado", "en_ruta", "intento_fallido"];

export default async function PaginaEscanear() {
  // Con el sistema de la lista de Silpopack (el actual) no hay escáner: se activa en Importar listado
  if (!(await leerAjustes()).escaner) redirect("/importar");

  const supabase = await createClient();
  const [{ data: repartidores }, { data }] = await Promise.all([
    supabase.from("repartidores").select("id, nombre, telefono").eq("activo", true).order("nombre"),
    supabase
      .from("paquetes")
      .select("numero_guia, nombre_etiqueta, escaneado_en, repartidores:repartidor_asignado_id(nombre)")
      .in("estado", ESTADOS)
      .limit(2000),
  ]);
  const filas = (data ?? []) as unknown as Fila[];

  const total = filas.length;
  const escaneados = filas.filter((f) => f.escaneado_en).length;
  const porRepartidor = new Map<string, { total: number; escaneados: number }>();
  for (const f of filas) {
    const nombre = f.repartidores?.nombre ?? "Sin asignar";
    const actual = porRepartidor.get(nombre) ?? { total: 0, escaneados: 0 };
    actual.total += 1;
    if (f.escaneado_en) actual.escaneados += 1;
    porRepartidor.set(nombre, actual);
  }
  const faltan = filas
    .filter((f) => !f.escaneado_en)
    .map((f) => ({ guia: f.numero_guia, nombre: f.nombre_etiqueta, repartidor: f.repartidores?.nombre ?? "Sin asignar" }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold">Escáner</h1>
        <p className="max-w-2xl text-sm text-tinta-2">
          Escanea cada paquete que llega: la pantalla dice a qué repartidor va. Si enciendes «Avisar al escanear», el cliente recibe su aviso de WhatsApp en ese momento.
        </p>
      </div>
      <Escaner
        repartidores={repartidores ?? []}
        total={total}
        escaneados={escaneados}
        porRepartidor={[...porRepartidor.entries()].map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => a.nombre.localeCompare(b.nombre))}
        faltan={faltan}
      />
    </div>
  );
}
