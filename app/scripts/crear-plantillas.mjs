// Crea en Meta (para su aprobación) las plantillas de Courier Local.
//
//   node scripts/crear-plantillas.mjs            -> solo muestra lo que enviaría (no toca nada)
//   node scripts/crear-plantillas.mjs --enviar   -> las crea de verdad
//
// Necesita META_ACCESS_TOKEN y META_WABA_ID en app/.env.local.
import fs from "node:fs";
import { registerHooks } from "node:module";

// Los .ts de la app se importan sin extensión: aquí se les añade para que Node los encuentre.
registerHooks({
  resolve(ruta, contexto, siguiente) {
    try {
      return siguiente(ruta, contexto);
    } catch (error) {
      if (ruta.startsWith(".")) return siguiente(`${ruta}.ts`, contexto);
      throw error;
    }
  },
});
const { PLANTILLAS } = await import("../src/lib/whatsapp/plantillas.ts");

const enviar = process.argv.includes("--enviar");

const env = Object.fromEntries(
  fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
);

function cuerpoDe(p) {
  const componentes = [{ type: "BODY", text: p.cuerpo, example: { body_text: [p.ejemplos] } }];
  if (p.botones.length > 0) {
    componentes.push({ type: "BUTTONS", buttons: p.botones.map((b) => ({ type: "QUICK_REPLY", text: b.texto })) });
  }
  return { name: p.nombre, language: p.idioma, category: p.categoria, components: componentes };
}

if (enviar && (!env.META_ACCESS_TOKEN || !env.META_WABA_ID)) {
  console.error("Faltan META_ACCESS_TOKEN o META_WABA_ID en app/.env.local");
  process.exit(1);
}

for (const plantilla of Object.values(PLANTILLAS)) {
  const cuerpo = cuerpoDe(plantilla);
  if (!enviar) {
    console.log(`\n--- ${plantilla.nombre} (solo vista previa)\n${JSON.stringify(cuerpo, null, 2)}`);
    continue;
  }
  const r = await fetch(`https://graph.facebook.com/v27.0/${env.META_WABA_ID}/message_templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.META_ACCESS_TOKEN}` },
    body: JSON.stringify(cuerpo),
  });
  const json = await r.json().catch(() => ({}));
  console.log(`${r.ok ? "OK   " : "FALLA"} ${plantilla.nombre} -> ${r.ok ? (json.status ?? "enviada a revisión") : (json.error?.message ?? r.status)}`);
}
if (!enviar) console.log("\nNo se envió nada. Para crearlas de verdad: node scripts/crear-plantillas.mjs --enviar");
