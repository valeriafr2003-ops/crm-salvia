// =====================================================================
// Ejecuta la resolución de identidad y guarda el resultado en Supabase.
//
// Uso:  npm run data:resolve              (de verdad)
//       npm run data:resolve -- --dry-run (calcula y muestra, sin escribir)
//
// Es idempotente: cada ejecución borra lo calculado antes (fichas, enlaces,
// interacciones, revisión) y lo vuelve a construir desde las fuentes en bruto,
// que nunca se tocan. Como el orden es cronológico y estable, los contact_id
// salen siempre iguales: ejecutarlo veinte veces da el mismo resultado.
// =====================================================================
import { readFileSync, existsSync } from "node:fs";
import { leerFuentes, clienteSupabase } from "./fuentes.mjs";
import { resolver, evaluar } from "./resolve-core.mjs";

const DRY_RUN = process.argv.includes("--dry-run");
const fuentes = await leerFuentes({ desdeCSV: process.argv.includes("--csv") });
const r = resolver(fuentes);
const filasFuente = fuentes.web_orders.length + fuentes.store_sales.length + fuentes.consultations.length;
const activos = r.contactos.filter((c) => c.merged_into == null);
const fusionados = r.contactos.filter((c) => c.merged_into != null);

// ---------- resumen ----------
const c = r.conteo;
console.log(`\nFilas de origen: ${filasFuente}`);
console.table({
  "1  email igual": { filas: c.email, accion: "une" },
  "2  tarjeta igual": { filas: c.loyalty_card, accion: "une" },
  "3  móvil + nombre completo": { filas: c.phone_name, accion: "une" },
  "3b móvil de una sola ficha, sin nombre que contradiga": { filas: c.phone_only, accion: "une (fiabilidad media)" },
  "4  móvil igual, nombre no confirma": { filas: c.revision_movil, accion: "NO une: ficha nueva + revisión" },
  "5  solo coincide el nombre": { filas: c.revision_nombre, accion: "NO une: ficha nueva + revisión" },
  "6  nada coincide (persona nueva)": { filas: c.new_contact - c.revision_movil - c.revision_nombre, accion: "ficha nueva" },
  "   móvil compartido sin nombre": { filas: c.telefono_compartido_sin_nombre, accion: "sin asignar: revisión" },
  "   anónimas (sin ningún dato)": { filas: c.anonimas, accion: "sin asignar" },
});
console.log(`Fichas activas: ${activos.length} · fusiones: ${fusionados.length} · filas en revisión: ${r.revision.length} · filas sin asignar: ${r.sinResolver.length}`);
if (existsSync("data/truth_rows.csv")) {
  const verdad = readFileSync("data/truth_rows.csv", "utf8").trim().split("\n").slice(1).map((l) => { const [source_name, source_row_id, person_id] = l.split(","); return { source_name, source_row_id, person_id }; }).filter((v) => v.person_id);
  console.log("Comparación con la verdad (ground truth):", evaluar(r, verdad));
}
if (DRY_RUN) { console.log("\n(Simulación: no se ha escrito nada)"); process.exit(0); }

// ---------- escritura ----------
const supabase = clienteSupabase();
const comprueba = (paso, { error }) => { if (error) { console.error(`✗ ${paso}: ${error.message}`); process.exit(1); } };
async function insertaPorLotes(tabla, filas, opciones = {}) {
  for (let i = 0; i < filas.length; i += 500) comprueba(tabla, await supabase.from(tabla).insert(filas.slice(i, i + 500), opciones));
}

// 1) borrar lo calculado antes (en orden, por las claves ajenas)
comprueba("borrar interaction", await supabase.from("interaction").delete().gte("interaction_id", 0));
comprueba("borrar contact_source_link", await supabase.from("contact_source_link").delete().gte("link_id", 0));
comprueba("borrar review_queue", await supabase.from("review_queue").delete().gte("review_id", 0));
comprueba("borrar contact_identifier", await supabase.from("contact_identifier").delete().gte("contact_id", 0));
comprueba("quitar fusiones", await supabase.from("contact").update({ merged_into: null }).not("merged_into", "is", null));
comprueba("borrar contact", await supabase.from("contact").delete().gte("contact_id", 0));

// 2) fichas: primero las activas, después las fusionadas (apuntan a las activas)
const ficha = (x) => ({
  contact_id: x.contact_id,
  email_norm: x.merged_into == null ? [...x.emails][0] ?? null : null,
  phone_norm: [...x.moviles][0] ?? null,
  loyalty_card: x.merged_into == null ? [...x.tarjetas][0] ?? null : null,
  full_name: x.nombreMostrar, name_norm: x.nombres[0] ?? null,
  consent_email: x.consent_email, consent_email_date: x.consent_email_date,
  consent_whatsapp: x.consent_whatsapp, consent_whatsapp_date: x.consent_whatsapp_date,
  merged_into: x.merged_into, merge_reason: x.merge_reason, merged_at: x.merged_at,
  created_at: x.primera,
});
await insertaPorLotes("contact", activos.map(ficha));
await insertaPorLotes("contact", fusionados.map(ficha));

// 3) identificadores, enlaces, interacciones y revisión
const identificadores = activos.flatMap((x) => [
  ...[...x.emails].map((v) => ({ contact_id: x.contact_id, kind: "email", value_norm: v })),
  ...[...x.moviles].map((v) => ({ contact_id: x.contact_id, kind: "phone", value_norm: v })),
  ...[...x.tarjetas].map((v) => ({ contact_id: x.contact_id, kind: "loyalty_card", value_norm: v })),
]);
await insertaPorLotes("contact_identifier", identificadores);
await insertaPorLotes("contact_source_link", r.enlaces);
await insertaPorLotes("interaction", r.interacciones);
const vistosRev = new Set();
const revisionUnica = r.revision.filter((x) => { const k = `${x.source_name}|${x.source_row_id}|${x.candidate_contact_id}`; if (vistosRev.has(k)) return false; vistosRev.add(k); return true; });
await insertaPorLotes("review_queue", revisionUnica);

// 4) registro de la ejecución
comprueba("resolution_run", await supabase.from("resolution_run").insert({
  source_rows: filasFuente, counts_by_pass: r.conteo, contacts_active: activos.length,
  contacts_merged: fusionados.length, review_rows: r.revision.length, unresolved_rows: r.sinResolver.length,
}));
console.log(`\n✓ Guardado: ${r.contactos.length} fichas (${fusionados.length} fusionadas), ${identificadores.length} identificadores, ${r.enlaces.length} enlaces, ${r.interacciones.length} interacciones, ${revisionUnica.length} filas en revisión.`);
