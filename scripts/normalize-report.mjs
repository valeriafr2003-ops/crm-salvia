// =====================================================================
// Informe de normalización: cuántos valores de cada campo NO se pueden usar
// (devuelven null) y cuántos se han corregido. Esos nulos son hallazgos, no fallos.
//
// Uso:  npm run data:normalize-report            (lee de Supabase)
//       npm run data:normalize-report -- --csv   (lee de los CSV de /data)
// =====================================================================
import { leerFuentes } from "./fuentes.mjs";
import { normalizarEmail, normalizarMovil, normalizarNombre, normalizarFecha, normalizarSiNo, normalizarTarjeta, pareceTelefono } from "./normalize.mjs";

const fuentes = await leerFuentes({ desdeCSV: process.argv.includes("--csv") });
const filasInforme = [];
const anota = (fuente, campo, total, vacios, nulos, corregidos = 0, nota = "") =>
  filasInforme.push({ fuente, campo, total, "vacío en origen": vacios, "no utilizable (null)": nulos, corregidos, nota });

// --- pedidos web ---
const w = fuentes.web_orders;
const emails = w.map((r) => normalizarEmail(r.email));
anota("web_orders", "email", w.length, w.filter((r) => !r.email).length, emails.filter((e) => !e).length, emails.filter((e) => e?.correccion).length, "corregidos solo si el arreglo es inequívoco");
anota("web_orders", "phone", w.length, w.filter((r) => !r.phone).length, w.filter((r) => r.phone && !normalizarMovil(r.phone)).length);
anota("web_orders", "full_name", w.length, w.filter((r) => !r.full_name).length, w.filter((r) => r.full_name && !normalizarNombre(r.full_name)).length);
anota("web_orders", "loyalty_card", w.length, w.filter((r) => !r.loyalty_card).length, w.filter((r) => r.loyalty_card && !normalizarTarjeta(r.loyalty_card)).length, 0, "opcional en la web");
anota("web_orders", "ordered_at", w.length, w.filter((r) => !r.ordered_at).length, w.filter((r) => r.ordered_at && !normalizarFecha(r.ordered_at, "web_orders")).length);
anota("web_orders", "consent_email", w.length, w.filter((r) => !r.consent_email).length, w.filter((r) => r.consent_email && normalizarSiNo(r.consent_email) === null).length);

// --- ventas en tienda ---
const t = fuentes.store_sales;
anota("store_sales", "loyalty_card", t.length, t.filter((r) => !r.loyalty_card).length, t.filter((r) => r.loyalty_card && !normalizarTarjeta(r.loyalty_card)).length, 0, "vacío = compra sin tarjeta");
anota("store_sales", "phone", t.length, t.filter((r) => !r.phone).length, t.filter((r) => r.phone && !normalizarMovil(r.phone)).length);
anota("store_sales", "sold_at", t.length, t.filter((r) => !r.sold_at).length, t.filter((r) => r.sold_at && !normalizarFecha(r.sold_at, "store_sales")).length);
const anonimas = t.filter((r) => !normalizarTarjeta(r.loyalty_card) && !normalizarMovil(r.phone)).length;

// --- consultas ---
const c = fuentes.consultations;
const movilEnNombre = c.filter((r) => pareceTelefono(r.full_name)).length;
anota("consultations", "full_name", c.length, c.filter((r) => !r.full_name).length, c.filter((r) => r.full_name && !normalizarNombre(r.full_name)).length, 0, `${movilEnNombre} contienen un móvil: se recupera como teléfono`);
anota("consultations", "phone", c.length, c.filter((r) => !r.phone).length, c.filter((r) => r.phone && !normalizarMovil(r.phone)).length, movilEnNombre, "corregidos = móvil recuperado del campo nombre");
anota("consultations", "booked_at", c.length, c.filter((r) => !r.booked_at).length, c.filter((r) => r.booked_at && !normalizarFecha(r.booked_at, "consultations")).length);
anota("consultations", "consent_whatsapp", c.length, c.filter((r) => !r.consent_whatsapp).length, c.filter((r) => r.consent_whatsapp && normalizarSiNo(r.consent_whatsapp) === null).length);

console.table(filasInforme);
console.log(`Ventas en tienda sin ningún identificador (anónimas): ${anonimas} de ${t.length} (${((anonimas / t.length) * 100).toFixed(1)} %)`);
const tiposCorreccion = {};
for (const e of emails) if (e?.correccion) tiposCorreccion[e.correccion] = (tiposCorreccion[e.correccion] || 0) + 1;
console.log("Correcciones de email por tipo:", tiposCorreccion);
