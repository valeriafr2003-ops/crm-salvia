// =====================================================================
// Carga los CSV de /data en las tablas "source_*" y "product_catalog" de Supabase.
//
// Uso:  npm run data:load              (carga de verdad)
//       npm run data:load -- --dry-run (solo cuenta, no toca la base de datos)
//
// Reglas:
//  - Los datos se cargan TAL CUAL llegan: no se limpia ni se corrige nada aquí.
//    La limpieza se hace después, al construir la ficha única de cada persona.
//  - Las filas duplicadas EXACTAS (el mismo registro exportado dos veces) se cargan
//    una sola vez y se cuentan en la tabla import_log.
//  - Es idempotente: ejecutarlo dos veces no duplica nada (upsert por identificador).
// =====================================================================
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const DRY_RUN = process.argv.includes("--dry-run");

// --- lector de CSV (admite comillas) ---
function leerCSV(ruta) {
  const texto = readFileSync(ruta, "utf8");
  const filas = [];
  let fila = [], campo = "", comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === ",") { fila.push(campo); campo = ""; }
    else if (ch === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else if (ch !== "\r") campo += ch;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const [cabecera, ...resto] = filas;
  return resto.map((f) => Object.fromEntries(cabecera.map((c, i) => [c, f[i] === "" ? null : f[i]])));
}

// --- quita duplicados exactos y los cuenta ---
function sinDuplicadosExactos(filas) {
  const vistos = new Set();
  const unicas = [];
  for (const f of filas) {
    const clave = JSON.stringify(f);
    if (!vistos.has(clave)) { vistos.add(clave); unicas.push(f); }
  }
  return { unicas, duplicados: filas.length - unicas.length };
}

const FUENTES = [
  { tabla: "product_catalog", archivo: "data/product_catalog.csv", clave: "product",
    transformar: (f) => ({ ...f, is_own_brand: f.is_own_brand === "true", duration_days: f.duration_days ? Number(f.duration_days) : null }) },
  { tabla: "source_web_orders", archivo: "data/web_orders.csv", clave: "order_id" },
  { tabla: "source_store_sales", archivo: "data/store_sales.csv", clave: "ticket_id" },
  { tabla: "source_consultations", archivo: "data/consultations.csv", clave: "booking_id" },
];

let supabase = null;
if (!DRY_RUN) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) { console.error("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY (¿existe .env.local?)"); process.exit(1); }
  supabase = createClient(url, key, { auth: { persistSession: false } });
}

for (const fuente of FUENTES) {
  const filas = leerCSV(fuente.archivo);
  const { unicas, duplicados } = sinDuplicadosExactos(filas);
  // dos filas distintas con el mismo identificador sería un error de origen: lo paramos
  const ids = new Set(unicas.map((f) => f[fuente.clave]));
  if (ids.size !== unicas.length) { console.error(`✗ ${fuente.archivo}: hay identificadores repetidos con contenido distinto`); process.exit(1); }
  const registros = fuente.transformar ? unicas.map(fuente.transformar) : unicas;

  if (!DRY_RUN) {
    for (let i = 0; i < registros.length; i += 500) {
      const lote = registros.slice(i, i + 500);
      const { error } = await supabase.from(fuente.tabla).upsert(lote, { onConflict: fuente.clave });
      if (error) { console.error(`✗ ${fuente.tabla}: ${error.message}`); process.exit(1); }
    }
    if (fuente.tabla !== "product_catalog") {
      const { error } = await supabase.from("import_log").insert({ source_name: fuente.tabla, file_name: fuente.archivo, rows_in_file: filas.length, rows_loaded: registros.length, exact_duplicates_skipped: duplicados });
      if (error) { console.error(`✗ import_log: ${error.message}`); process.exit(1); }
    }
  }
  console.log(`✓ ${fuente.tabla.padEnd(22)} filas en archivo: ${String(filas.length).padStart(5)} · cargadas: ${String(registros.length).padStart(5)} · duplicados exactos: ${duplicados}`);
}
console.log(DRY_RUN ? "\n(Simulación: no se ha tocado la base de datos)" : "\nCarga terminada.");
