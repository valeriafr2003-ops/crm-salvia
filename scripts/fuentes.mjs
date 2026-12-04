// Lee las tres fuentes en bruto desde Supabase (o desde los CSV con --csv).
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

export const TABLAS_FUENTE = {
  web_orders: { tabla: "source_web_orders", id: "order_id", csv: "data/web_orders.csv" },
  store_sales: { tabla: "source_store_sales", id: "ticket_id", csv: "data/store_sales.csv" },
  consultations: { tabla: "source_consultations", id: "booking_id", csv: "data/consultations.csv" },
};

export function clienteSupabase() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY (¿existe .env.local?)");
  return createClient(url, key, { auth: { persistSession: false } });
}

// Supabase devuelve como máximo 1000 filas por consulta: se leen por páginas.
export async function leerTabla(supabase, tabla, orden) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select("*").order(orden).range(desde, desde + 999);
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...data);
    if (data.length < 1000) return filas;
  }
}

function leerCSV(ruta) {
  const texto = readFileSync(ruta, "utf8");
  const filas = []; let fila = [], campo = "", comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) { if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (ch === '"') comillas = false; else campo += ch; }
    else if (ch === '"') comillas = true; else if (ch === ",") { fila.push(campo); campo = ""; }
    else if (ch === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; } else if (ch !== "\r") campo += ch;
  }
  const [cab, ...resto] = filas;
  const vistos = new Set();
  return resto.map((f) => Object.fromEntries(cab.map((c, i) => [c, f[i] === "" ? null : f[i]]))).filter((f) => { const k = JSON.stringify(f); if (vistos.has(k)) return false; vistos.add(k); return true; });
}

/** Devuelve { web_orders: [...], store_sales: [...], consultations: [...] } */
export async function leerFuentes({ desdeCSV = false } = {}) {
  const res = {};
  const supabase = desdeCSV ? null : clienteSupabase();
  for (const [nombre, f] of Object.entries(TABLAS_FUENTE)) res[nombre] = desdeCSV ? leerCSV(f.csv) : await leerTabla(supabase, f.tabla, f.id);
  return res;
}
