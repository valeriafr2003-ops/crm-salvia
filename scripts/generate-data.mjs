// =====================================================================
// Generador de datos FICTICIOS para el CRM de Parafarmacia Salvia.
// Ninguna persona, email ni teléfono es real.
//
// Uso:  node scripts/generate-data.mjs
// Crea en /data:
//   - product_catalog.csv, web_orders.csv, store_sales.csv, consultations.csv
//   - truth_rows.csv      -> qué persona real hay detrás de cada fila (la "verdad")
//   - ground_truth.json   -> recuento exacto de cada error inyectado
//   - GROUND_TRUTH.md     -> el mismo resumen, en lenguaje humano
// Es reproducible: con la misma semilla genera siempre los mismos datos.
// =====================================================================
import { writeFileSync, mkdirSync } from "node:fs";
import { CATALOGO } from "./catalogo.mjs";

const SEMILLA = 20261204;
const N_PERSONAS = 1500;
const INICIO = new Date(Date.UTC(2024, 9, 1));   // 1 oct 2024
const FIN = new Date(Date.UTC(2026, 10, 30, 23, 59)); // 30 nov 2026
const DIA = 86400000;

// ---------- azar reproducible ----------
let s = SEMILLA >>> 0;
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ent = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const elige = (arr) => arr[Math.floor(rnd() * arr.length)];
const prob = (p) => rnd() < p;
const ponderado = (pares) => { const tot = pares.reduce((a, [, w]) => a + w, 0); let r = rnd() * tot; for (const [v, w] of pares) { if ((r -= w) <= 0) return v; } return pares[pares.length - 1][0]; };
const normal = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const baraja = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- nombres ----------
const NOMBRES_M = ["María", "Carmen", "Lucía", "Laura", "Marta", "Ana", "Paula", "Sara", "Elena", "Cristina", "Isabel", "Raquel", "Beatriz", "Patricia", "Andrea", "Irene", "Silvia", "Nuria", "Rocío", "Alba", "Claudia", "Julia", "Sofía", "Inés", "Natalia", "Mónica", "Pilar", "Teresa", "Rosa", "Lourdes", "Begoña", "Ainhoa", "Noelia", "Verónica", "Marina", "Celia", "Lorena", "Esther", "Sonia", "Eva", "María José", "Ana Belén", "María Jesús", "Mercedes", "Victoria", "Ángela", "Adriana", "Carlota", "Blanca", "Amparo"];
const NOMBRES_H = ["Javier", "David", "Daniel", "Carlos", "Pablo", "Alejandro", "Sergio", "Jorge", "Álvaro", "Miguel", "Adrián", "Rubén", "Diego", "Iván", "Raúl", "Óscar", "Fernando", "Manuel", "José Luis", "Antonio", "Francisco", "Luis", "Mario", "Hugo", "Andrés", "Íñigo", "Gonzalo", "Marcos", "Víctor", "Jesús"];
const APELLIDOS = ["García", "Rodríguez", "González", "Fernández", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Alonso", "Gutiérrez", "Navarro", "Torres", "Domínguez", "Vázquez", "Ramos", "Gil", "Ramírez", "Serrano", "Blanco", "Molina", "Morales", "Suárez", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín", "Sanz", "Núñez", "Iglesias", "Medina", "Garrido", "Cortés", "Castillo", "Santos", "Lozano", "Guerrero", "Cano", "Prieto", "Méndez", "Cruz", "Calvo", "Gallego", "Vidal", "León", "Herrera", "Márquez", "Peña", "Cabrera"];
const DOMINIOS = [["gmail.com", 55], ["hotmail.com", 18], ["yahoo.es", 6], ["outlook.es", 8], ["icloud.com", 6], ["hotmail.es", 4], ["telefonica.net", 3]];
const sinTildes = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const slug = (t) => sinTildes(t).toLowerCase().replace(/[^a-z]/g, "");

// ---------- catálogo ----------
const PRODUCTOS = CATALOGO.map(([producto, categoria, marca, precio, duracion]) => ({ producto, categoria, marca, precio, duracion, propia: marca === "Salvia Botanics" }));
const porCategoria = {};
for (const p of PRODUCTOS) (porCategoria[p.categoria] ??= []).push(p);
const CATEGORIAS = Object.keys(porCategoria);

// ---------- personas (la verdad oculta) ----------
const telefonosUsados = new Set();
const nuevoTelefono = () => { let t; do { t = (prob(0.85) ? "6" : "7") + String(ent(10000000, 99999999)); } while (telefonosUsados.has(t)); telefonosUsados.add(t); return t; };
const emailsUsados = new Set();
const nuevoEmail = (nombre, ap1, ap2) => {
  const n = slug(nombre.split(" ")[0]), a1 = slug(ap1), a2 = slug(ap2);
  const pat = elige([`${n}.${a1}`, `${n}${a1}`, `${n}.${a1}${a2}`, `${n[0]}${a1}`, `${n}_${a1}`, `${n}${a1}${ent(70, 99)}`, `${n}.${a1}${ent(1, 99)}`]);
  let e, i = 0; do { e = `${pat}${i ? i : ""}@${ponderado(DOMINIOS)}`; i++; } while (emailsUsados.has(e)); emailsUsados.add(e); return e;
};

const personas = [];
for (let id = 1; id <= N_PERSONAS; id++) {
  const mujer = prob(0.74);
  const nombre = elige(mujer ? NOMBRES_M : NOMBRES_H);
  const ap1 = elige(APELLIDOS), ap2 = elige(APELLIDOS);
  // perfil de canales
  const perfil = ponderado([["tienda", 38], ["web", 18], ["ambos", 26], ["prospecto", 8], ["consulta_tienda", 6], ["consulta_web", 4]]);
  const tieneEmail = perfil.includes("web") || perfil === "ambos" || prob(0.7);
  // fecha de alta: más gente antigua que nueva
  // ~45 % ya eran clientes antes de oct 2024; el resto llega poco a poco
  const alta = prob(0.45) ? new Date(INICIO.getTime() + rnd() * 20 * DIA) : new Date(INICIO.getTime() + rnd() * (FIN - INICIO) * 0.97);
  // frecuencia (visitas/mes): pocos muy fieles, muchos esporádicos
  const frecuencia = Math.min(2.5, Math.exp(-2.05 + 0.9 * normal()));
  const abandona = prob(0.32);
  personas.push({
    id, mujer, nombre, ap1, ap2, perfil,
    telefono: nuevoTelefono(),
    email: tieneEmail ? nuevoEmail(nombre, ap1, ap2) : null,
    email2: null,
    tarjeta: null,
    alta, frecuencia,
    baja: abandona ? new Date(alta.getTime() + (60 + rnd() * 420) * DIA) : null,
    registrado: prob(0.62),                // en la web: cuenta propia o compra como invitado
    daTelefonoWeb: prob(0.75),
    daTarjetaWeb: prob(0.5),
    afinPropia: prob(0.2) ? 0.25 : 0.04, // afinidad con la marca propia
    categoriasFav: baraja(CATEGORIAS).slice(0, ent(1, 3)),
    consentEmail: prob(0.55),
    consentWhatsapp: prob(0.6),
    familiaDe: null,
  });
}
// tarjeta de puntos: la tienen ~65 % de quien compra en tienda
let nTarjeta = 100000;
for (const p of personas) if (["tienda", "ambos", "consulta_tienda"].includes(p.perfil) && prob(0.65)) p.tarjeta = String(++nTarjeta) + String(ent(0, 9));

// ERROR 8: familias que comparten móvil (madre/padre e hija/o)
const PAREJAS_FAMILIA = 20;
const candidatas = baraja(personas.filter((p) => p.mujer && p.perfil !== "web"));
const familias = [];
for (let k = 0; k < PAREJAS_FAMILIA; k++) {
  const madre = candidatas[2 * k], hija = candidatas[2 * k + 1];
  telefonosUsados.delete(hija.telefono);
  hija.telefono = madre.telefono;
  hija.ap2 = madre.ap1; // apellidos españoles: el segundo de la hija es el primero de la madre
  if (k < 5) hija.nombre = madre.nombre; // mismo nombre de pila: caso difícil
  hija.familiaDe = madre.id;
  familias.push([madre.id, hija.id, k < 5 ? "mismo nombre de pila" : "nombre distinto"]);
}

// ---------- calendario ----------
const esDomingo = (d) => d.getUTCDay() === 0;
const BLACK_FRIDAY = ["2024-11-29", "2025-11-28", "2026-11-27"].map((x) => new Date(x + "T00:00:00Z"));
const estacional = (d, canal) => {
  const m = d.getUTCMonth();
  let f = [1.0, 0.85, 0.9, 1.0, 1.15, 1.3, 1.35, 1.1, 1.0, 1.0, 1.05, 1.35][m];
  if (canal === "web" && BLACK_FRIDAY.some((bf) => Math.abs(d - bf) < 4 * DIA)) f *= 4;
  return f;
};
const horaTienda = () => ponderado([[9, 3], [10, 6], [11, 8], [12, 10], [13, 9], [14, 3], [17, 8], [18, 12], [19, 13], [20, 9]]);
const horaWeb = () => ponderado([[8, 2], [10, 3], [12, 4], [14, 4], [16, 4], [18, 5], [20, 7], [21, 8], [22, 9], [23, 5], [0, 2]]);
const conHora = (d, h) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, ent(0, 59), ent(0, 59))); return x; };
const ajustaTienda = (d) => { const x = new Date(d); while (esDomingo(x)) x.setUTCDate(x.getUTCDate() + 1); return conHora(x, horaTienda()); };

// ---------- elección de productos ----------
const esSolarTemporada = (d) => [3, 4, 5, 6, 7].includes(d.getUTCMonth());
function eligeProducto(p, d) {
  if (prob(p.afinPropia)) return elige(PRODUCTOS.filter((x) => x.propia));
  let cat = prob(0.7) ? elige(p.categoriasFav) : elige(CATEGORIAS);
  if (esSolarTemporada(d) && prob(0.3)) cat = "solar";
  if (!esSolarTemporada(d) && cat === "solar" && prob(0.7)) cat = elige(p.categoriasFav.filter((c) => c !== "solar").concat(["facial"]));
  return elige(porCategoria[cat]);
}
const precioFinal = (prod, d, canal) => {
  let precio = prod.precio;
  const bf = canal === "web" && BLACK_FRIDAY.some((b) => Math.abs(d - b) < 4 * DIA);
  if (bf) precio *= 0.8; else if (prob(0.12)) precio *= 1 - ent(10, 25) / 100;
  return Math.round(precio * 100) / 100;
};
const esRegalo = (d) => prob(d.getUTCMonth() === 11 ? 0.22 : 0.04);

// ---------- generar eventos ----------
const compras = []; // {persona, canal, fecha, lineas:[{prod, importe, regalo}]}
const consultas = [];
const TIPOS_CONSULTA = [["piel", 45], ["cabello", 18], ["solar", 14], ["bebé", 12], ["nutrición", 11]];
const catDeConsulta = { piel: ["facial", "exfoliantes"], cabello: ["cabello"], solar: ["solar"], "bebé": ["bebé"], "nutrición": ["nutricosmética"] };

function nuevaCompra(p, canal, fecha, forzado) {
  const n = canal === "web" ? ponderado([[1, 42], [2, 33], [3, 15], [4, 7], [5, 3]]) : ponderado([[1, 55], [2, 28], [3, 12], [4, 5]]);
  const lineas = [];
  if (forzado) lineas.push(forzado);
  while (lineas.length < n) lineas.push(eligeProducto(p, fecha));
  compras.push({ persona: p, canal, fecha, lineas: lineas.map((prod) => ({ prod, importe: precioFinal(prod, fecha, canal), regalo: esRegalo(fecha) })) });
  return lineas;
}

for (const p of personas) {
  const fin = p.baja && p.baja < FIN ? p.baja : FIN;
  const canalCompra = () => ({ tienda: "tienda", web: "web", ambos: prob(0.55) ? "tienda" : "web", consulta_tienda: "tienda", consulta_web: "web", prospecto: null })[p.perfil];
  // 1) consultas
  if (["prospecto", "consulta_tienda", "consulta_web"].includes(p.perfil) || prob(0.08)) {
    const nc = ponderado([[1, 65], [2, 25], [3, 10]]);
    for (let k = 0; k < nc; k++) {
      let d = new Date(p.alta.getTime() + rnd() * Math.max(DIA, fin - p.alta));
      while (![2, 4, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + DIA);
      if (d > FIN) continue;
      const tipo = ponderado(TIPOS_CONSULTA);
      const hora = ponderado([[10, 1], [11, 1], [12, 1], [13, 1], [17, 1], [18, 1], [19, 1]]);
      const fecha = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hora, prob(0.5) ? 0 : 30));
      const recomendados = baraja(catDeConsulta[tipo].flatMap((c) => porCategoria[c])).slice(0, ent(1, 3));
      consultas.push({ persona: p, fecha, tipo, recomendados });
      // ~35 % compra lo recomendado en los 30 días siguientes (los prospectos, nunca)
      if (p.perfil !== "prospecto" && prob(0.35)) {
        const fc = new Date(fecha.getTime() + ent(1, 30) * DIA);
        if (fc <= FIN) { const canal = canalCompra() || "tienda"; nuevaCompra(p, canal, canal === "tienda" ? ajustaTienda(fc) : conHora(fc, horaWeb()), elige(recomendados)); }
      }
    }
  }
  if (p.perfil === "prospecto") continue;
  // 2) compras recurrentes (proceso de Poisson con estacionalidad)
  let t = p.alta - INICIO < 21 * DIA ? INICIO.getTime() - rnd() * 120 * DIA : p.alta.getTime();
  while (true) {
    const ritmo = p.frecuencia / 30.4; // visitas por día
    t += (-Math.log(rnd() || 1e-9) / ritmo) * DIA;
    const d = new Date(t);
    if (d > fin) break;
    if (d < INICIO) continue;
    if (rnd() > estacional(d, "tienda") / 1.4) continue;
    const canal = canalCompra();
    const fecha = canal === "tienda" ? ajustaTienda(d) : conHora(d, horaWeb());
    if (fecha > FIN) break;
    const lineas = nuevaCompra(p, canal, fecha);
    // reposición: vuelve a por el producto cuando se le acaba
    for (const prod of lineas) {
      if (prod.duracion && prob(0.22)) {
        const r = new Date(fecha.getTime() + prod.duracion * (0.85 + rnd() * 0.35) * DIA);
        if (r <= fin) { const c2 = canalCompra(); nuevaCompra(p, c2, c2 === "tienda" ? ajustaTienda(r) : conHora(r, horaWeb()), prod); }
      }
    }
  }
}
// Black Friday: parte de los clientes web con consentimiento compran esa semana
for (const p of personas) {
  if (!["web", "ambos", "consulta_web"].includes(p.perfil) || !p.consentEmail) continue;
  for (const bf of BLACK_FRIDAY) {
    const fin = p.baja && p.baja < FIN ? p.baja : FIN;
    if (bf < p.alta || bf > fin || !prob(0.3)) continue;
    nuevaCompra(p, "web", conHora(new Date(bf.getTime() + ent(-1, 3) * DIA), horaWeb()));
  }
}
// garantizar que todo el que tiene perfil de compra aparece al menos una vez
for (const p of personas) {
  if (p.perfil === "prospecto") continue;
  if (!compras.some((c) => c.persona === p)) {
    const canal = p.perfil === "web" || p.perfil === "consulta_web" ? "web" : "tienda";
    const d = new Date(p.alta.getTime() + rnd() * Math.max(DIA, FIN - p.alta));
    nuevaCompra(p, canal, canal === "tienda" ? ajustaTienda(d) : conHora(d, horaWeb()));
  }
}
// ventas anónimas en tienda (gente sin tarjeta, de paso)
const anonimas = [];
const totalLineasTiendaIdent = compras.filter((c) => c.canal === "tienda").reduce((a, c) => a + c.lineas.length, 0);
const objetivoAnon = Math.round(totalLineasTiendaIdent * 0.26 / 0.74);
let lineasAnon = 0;
while (lineasAnon < objetivoAnon) {
  const d = ajustaTienda(new Date(INICIO.getTime() + rnd() * (FIN - INICIO)));
  if (d > FIN || rnd() > estacional(d, "tienda") / 1.4) continue;
  const n = ponderado([[1, 65], [2, 25], [3, 10]]);
  const lineas = [];
  for (let k = 0; k < n; k++) { const prod = esSolarTemporada(d) && prob(0.3) ? elige(porCategoria.solar) : elige(PRODUCTOS); lineas.push({ prod, importe: precioFinal(prod, d, "tienda"), regalo: esRegalo(d) }); }
  anonimas.push({ persona: null, canal: "tienda", fecha: d, lineas });
  lineasAnon += n;
}

// ---------- formatos "tal cual llegan" ----------
const z = (n) => String(n).padStart(2, "0");
const fWeb = (d) => `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`;
const fTienda = (d) => `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
const fConsulta = (d) => `${z(d.getUTCDate())}-${z(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;

const cont = { telefono_formato_no_estandar: 0, email_mayusculas_o_espacios: 0, nombre_tildes_o_mayusculas: 0, nombre_sin_segundo_apellido: 0, email_invalido: 0, telefono_en_campo_nombre: 0 };
const fmtTelefono = (t) => {
  const v = ponderado([["plano", 40], ["espacios", 20], ["mas34", 15], ["guiones", 10], ["0034", 5], ["parentesis", 10]]);
  if (v !== "plano") cont.telefono_formato_no_estandar++;
  return { plano: t, espacios: `${t.slice(0, 3)} ${t.slice(3, 5)} ${t.slice(5, 7)} ${t.slice(7)}`, mas34: `+34 ${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}`, guiones: `${t.slice(0, 3)}-${t.slice(3, 5)}-${t.slice(5, 7)}-${t.slice(7)}`, "0034": `0034${t}`, parentesis: `(+34) ${t}` }[v];
};
const fmtNombre = (p) => {
  let partes = [p.nombre, p.ap1, p.ap2];
  if (prob(0.08)) { partes = [p.nombre, p.ap1]; cont.nombre_sin_segundo_apellido++; }
  let n = partes.join(" ");
  if (prob(0.11)) { cont.nombre_tildes_o_mayusculas++; n = ponderado([[n.toUpperCase(), 40], [sinTildes(n), 30], [sinTildes(n).toUpperCase(), 20], [n.toLowerCase(), 10]]); }
  if (prob(0.03)) n = n.replace(" ", "  "); // doble espacio
  return n;
};
const fmtEmail = (e) => {
  if (prob(0.08)) { cont.email_mayusculas_o_espacios++; return ponderado([[e.toUpperCase(), 30], [e[0].toUpperCase() + e.slice(1), 30], [e + " ", 25], [" " + e, 15]]); }
  return e;
};

// ERROR 2: personas con dos emails distintos (mismo móvil)
const PERSONAS_DOS_EMAILS = 30;
const webPorPersona = new Map();
for (const c of compras) if (c.canal === "web") webPorPersona.set(c.persona.id, (webPorPersona.get(c.persona.id) || 0) + 1);
const conDosEmails = baraja(personas.filter((p) => (webPorPersona.get(p.id) || 0) >= 2 && p.daTelefonoWeb)).slice(0, PERSONAS_DOS_EMAILS);
for (const p of conDosEmails) { const otro = nuevoEmail(p.nombre, p.ap1, prob(0.5) ? p.ap2 : "x"); p.email2 = otro; }

// ---------- escribir filas ----------
const csv = (filas, cols) => [cols.join(","), ...filas.map((f) => cols.map((c) => { const v = f[c] ?? ""; const t = String(v); return /[",\n]/.test(t) || t !== t.trim() ? `"${t.replace(/"/g, '""')}"` : t; }).join(","))].join("\n") + "\n";
const verdad = [];
const muestraMovil = new Set(); // personas cuyo móvil aparece en al menos una fila
const ordenar = (a, b) => a.fecha - b.fecha;

// Dos tercios de quienes dan la tarjeta online empiezan a darla más tarde (la añaden a su cuenta):
// sus pedidos anteriores llegan sin tarjeta. Es lo que provoca fusiones de fichas en el CRM.
const desdeTarjetaWeb = (p) => (p.id % 3 !== 1 ? new Date(p.alta.getTime() + ((p.id * 7919) % 540) * DIA) : p.alta);

// --- pedidos web ---
const web = [];
let nPedido = 0;
const usoEmail2 = new Map();
for (const c of compras.filter((c) => c.canal === "web").sort(ordenar)) {
  nPedido++;
  const p = c.persona;
  let email = p.email;
  if (p.email2) { const n = (usoEmail2.get(p.id) || 0) + 1; usoEmail2.set(p.id, n); if (n % 2 === 0) email = p.email2; }
  const nombre = fmtNombre(p);
  const telefono = p.daTelefonoWeb ? fmtTelefono(p.telefono) : "";
  const consent = p.consentEmail && c.fecha.getTime() >= p.alta.getTime() ? "true" : "false";
  c.lineas.forEach((l, i) => {
    let e = fmtEmail(email);
    const id = `W${String(nPedido).padStart(6, "0")}-${i + 1}`;
    if (telefono) muestraMovil.add(p.id);
    web.push({ order_id: id, email: e, full_name: nombre, phone: telefono, loyalty_card: p.tarjeta && p.daTarjetaWeb && c.fecha >= desdeTarjetaWeb(p) ? p.tarjeta : "", is_guest: p.registrado ? "false" : "true", is_gift: l.regalo ? "true" : "false", ordered_at: fWeb(c.fecha), product: l.prod.producto, brand: l.prod.marca, amount_eur: l.importe.toFixed(2), consent_email: consent });
    verdad.push({ source_name: "web_orders", source_row_id: id, person_id: p.id });
  });
}
// ERROR 10: emails inválidos
const EMAILS_INVALIDOS = 15;
for (const fila of baraja(web).slice(0, EMAILS_INVALIDOS)) {
  const e = fila.email.trim().toLowerCase();
  fila.email = ponderado([[e.replace(/\.[a-z]+$/, ""), 40], [e.replace("@", ""), 30], [e.replace("@", " @ "), 15], [e.replace("@", "@@"), 15]]);
  cont.email_invalido++;
}

// --- ventas en tienda ---
const tienda = [];
let nTicket = 0;
const todasTienda = compras.filter((c) => c.canal === "tienda").concat(anonimas).sort(ordenar);
let lineasAnonimas = 0, lineasConTarjeta = 0, lineasSoloTelefono = 0;
for (const c of todasTienda) {
  nTicket++;
  const p = c.persona;
  // con tarjeta -> identificada; sin tarjeta -> a veces da el móvil (ticket regalo / encargo), si no, anónima
  let tarjeta = "", telefono = "";
  if (p && p.tarjeta) { tarjeta = p.tarjeta; if (prob(0.45)) telefono = fmtTelefono(p.telefono); }
  else if (p && prob(0.5)) { telefono = fmtTelefono(p.telefono); }
  c.lineas.forEach((l, i) => {
    const id = `T${String(nTicket).padStart(6, "0")}-${i + 1}`;
    tienda.push({ ticket_id: id, loyalty_card: tarjeta, phone: telefono, sold_at: fTienda(c.fecha), product: l.prod.producto, brand: l.prod.marca, amount_eur: l.importe.toFixed(2), is_gift: l.regalo ? "true" : "false" });
    const anon = !tarjeta && !telefono;
    if (p && telefono) muestraMovil.add(p.id);
    if (anon) lineasAnonimas++; else if (tarjeta) lineasConTarjeta++; else lineasSoloTelefono++;
    verdad.push({ source_name: "store_sales", source_row_id: id, person_id: anon ? "" : p ? p.id : "" , anonima: anon });
  });
}
// ERROR 7: filas duplicadas exactas (el TPV exportó dos veces algunas líneas)
const DUPLICADOS = 40;
const dups = baraja(tienda).slice(0, DUPLICADOS).map((f) => ({ ...f }));
for (const d of dups) { const pos = tienda.findIndex((f) => f.ticket_id === d.ticket_id); tienda.splice(pos + 1, 0, d); }

// --- consultas ---
const consultasFilas = [];
let nCita = 0;
for (const c of consultas.sort(ordenar)) {
  nCita++;
  const p = c.persona;
  const id = `C${String(nCita).padStart(5, "0")}`;
  consultasFilas.push({ booking_id: id, full_name: fmtNombre(p), phone: fmtTelefono(p.telefono), booked_at: fConsulta(c.fecha), consultation_type: c.tipo, recommended_products: c.recomendados.map((x) => x.producto).join(" | "), consent_whatsapp: p.consentWhatsapp ? "sí" : "no" });
  verdad.push({ source_name: "consultations", source_row_id: id, person_id: p.id });
}
// ERROR 9: móvil escrito en el campo del nombre
const TEL_EN_NOMBRE = 12;
for (const fila of baraja(consultasFilas).slice(0, TEL_EN_NOMBRE)) { fila.full_name = fila.phone; fila.phone = ""; cont.telefono_en_campo_nombre++; }
consultasFilas.forEach((f, i) => { if (f.phone) muestraMovil.add(consultas[i].persona.id); });

// ---------- verdad y recuentos ----------
const personasEn = (fuente) => new Set(verdad.filter((v) => v.source_name === fuente && v.person_id !== "").map((v) => v.person_id));
const W = personasEn("web_orders"), T = personasEn("store_sales"), C = personasEn("consultations");
const todas = new Set([...W, ...T, ...C]);
const enN = (id) => [W, T, C].filter((s) => s.has(id)).length;
const compradores = new Set([...W, ...T]);
const prospectos = [...C].filter((id) => !compradores.has(id));
// solo cuentan las familias en las que el móvil compartido es visible para las dos personas
const familiasVisibles = familias.filter(([a, b]) => muestraMovil.has(a) && muestraMovil.has(b));
const dosEmailsVisibles = conDosEmails.filter((p) => (usoEmail2.get(p.id) || 0) >= 2);

const tardias = new Set();
{ const sin = new Set(), con = new Set();
  for (const f of web) { const pid = verdad.find((v) => v.source_row_id === f.order_id)?.person_id; if (!pid) continue; (f.loyalty_card ? con : sin).add(pid); }
  for (const pid of con) if (sin.has(pid) && T.has(pid)) tardias.add(pid); }
const gt = {
  semilla: SEMILLA,
  periodo: { desde: "2024-10-01", hasta: "2026-11-30" },
  filas: { web_orders: web.length, store_sales: tienda.length, consultations: consultasFilas.length, product_catalog: PRODUCTOS.length },
  personas_reales: {
    total_que_aparecen_en_los_datos: todas.size,
    en_web_orders: W.size, en_store_sales: T.size, en_consultations: C.size,
    en_una_sola_fuente: [...todas].filter((id) => enN(id) === 1).length,
    en_dos_fuentes: [...todas].filter((id) => enN(id) === 2).length,
    en_las_tres_fuentes: [...todas].filter((id) => enN(id) === 3).length,
    prospectos_consulta_sin_compra: prospectos.length,
  },
  tienda: { lineas_con_tarjeta: lineasConTarjeta, lineas_sin_tarjeta_pero_con_movil: lineasSoloTelefono, lineas_anonimas_sin_tarjeta_ni_movil: lineasAnonimas, porcentaje_anonimas: Math.round((lineasAnonimas / (lineasAnonimas + lineasConTarjeta + lineasSoloTelefono)) * 1000) / 10 },
  errores_inyectados: {
    "1_email_mayusculas_o_espacios_(filas)": cont.email_mayusculas_o_espacios,
    "2_personas_con_dos_emails_y_mismo_movil": dosEmailsVisibles.length,
    "3_telefono_en_formato_no_estandar_(filas)": cont.telefono_formato_no_estandar,
    "4_nombre_con_tildes_o_mayusculas_alteradas_(filas)": cont.nombre_tildes_o_mayusculas,
    "5_nombre_sin_segundo_apellido_(filas)": cont.nombre_sin_segundo_apellido,
    "6_formatos_de_fecha": { web_orders: "AAAA-MM-DD HH:MM:SS", store_sales: "DD/MM/AAAA HH:MM", consultations: "DD-MM-AAAA HH:MM" },
    "7_filas_duplicadas_exactas_en_tienda": DUPLICADOS,
    "8_parejas_familiares_con_mismo_movil": familiasVisibles.length,
    "8b_de_ellas_con_el_mismo_nombre_de_pila": familiasVisibles.filter((f) => f[2] === "mismo nombre de pila").length,
    "9_movil_escrito_en_el_campo_nombre_(consultas)": cont.telefono_en_campo_nombre,
    "10_emails_invalidos_(filas)": cont.email_invalido,
    "11_lineas_de_tienda_anonimas": lineasAnonimas,
    "12_personas_que_dan_la_tarjeta_online_mas_tarde_(provocan_fusiones)": tardias.size,
  },
};

mkdirSync("data", { recursive: true });
writeFileSync("data/product_catalog.csv", csv(PRODUCTOS.map((p) => ({ product: p.producto, category: p.categoria, brand: p.marca, is_own_brand: p.propia, duration_days: p.duracion ?? "" })), ["product", "category", "brand", "is_own_brand", "duration_days"]));
writeFileSync("data/web_orders.csv", csv(web, ["order_id", "email", "full_name", "phone", "loyalty_card", "is_guest", "is_gift", "ordered_at", "product", "brand", "amount_eur", "consent_email"]));
writeFileSync("data/store_sales.csv", csv(tienda, ["ticket_id", "loyalty_card", "phone", "sold_at", "product", "brand", "amount_eur", "is_gift"]));
writeFileSync("data/consultations.csv", csv(consultasFilas, ["booking_id", "full_name", "phone", "booked_at", "consultation_type", "recommended_products", "consent_whatsapp"]));
writeFileSync("data/truth_rows.csv", csv(verdad, ["source_name", "source_row_id", "person_id"]));
writeFileSync("data/ground_truth.json", JSON.stringify(gt, null, 2) + "\n");

const e = gt.errores_inyectados, pr = gt.personas_reales;
writeFileSync("data/GROUND_TRUTH.md", `# Verdad de los datos sintéticos (ground truth)

Generado por \`scripts/generate-data.mjs\` con la semilla ${SEMILLA}. Todos los datos son **ficticios**.
Periodo: ${gt.periodo.desde} a ${gt.periodo.hasta}.

## Filas por archivo
| Archivo | Filas |
|---|---|
| web_orders.csv | ${gt.filas.web_orders} |
| store_sales.csv | ${gt.filas.store_sales} |
| consultations.csv | ${gt.filas.consultations} |
| product_catalog.csv | ${gt.filas.product_catalog} |

## Personas reales detrás de los datos
| Concepto | Número |
|---|---|
| Personas distintas que aparecen en los datos | **${pr.total_que_aparecen_en_los_datos}** |
| Aparecen en pedidos web | ${pr.en_web_orders} |
| Aparecen en ventas en tienda (identificadas) | ${pr.en_store_sales} |
| Aparecen en consultas | ${pr.en_consultations} |
| En una sola fuente | ${pr.en_una_sola_fuente} |
| En dos fuentes | ${pr.en_dos_fuentes} |
| En las tres fuentes | ${pr.en_las_tres_fuentes} |
| Prospectos (consulta sin ninguna compra) | ${pr.prospectos_consulta_sin_compra} |

## Ventas en tienda
| Tipo de línea | Número |
|---|---|
| Con tarjeta de puntos | ${gt.tienda.lineas_con_tarjeta} |
| Sin tarjeta pero con móvil | ${gt.tienda.lineas_sin_tarjeta_pero_con_movil} |
| Anónimas (sin tarjeta ni móvil) | ${gt.tienda.lineas_anonimas_sin_tarjeta_ni_movil} (${gt.tienda.porcentaje_anonimas} %) |

## Errores inyectados a propósito
| # | Error | Cantidad |
|---|---|---|
| 1 | Email en mayúsculas o con espacios (filas) | ${e["1_email_mayusculas_o_espacios_(filas)"]} |
| 2 | Personas con dos emails distintos y el mismo móvil | ${e["2_personas_con_dos_emails_y_mismo_movil"]} |
| 3 | Teléfono en formato no estándar (filas) | ${e["3_telefono_en_formato_no_estandar_(filas)"]} |
| 4 | Nombre con tildes o mayúsculas alteradas (filas) | ${e["4_nombre_con_tildes_o_mayusculas_alteradas_(filas)"]} |
| 5 | Nombre sin segundo apellido (filas) | ${e["5_nombre_sin_segundo_apellido_(filas)"]} |
| 6 | Formatos de fecha | web: AAAA-MM-DD HH:MM:SS · tienda: DD/MM/AAAA HH:MM · consultas: DD-MM-AAAA HH:MM |
| 7 | Filas duplicadas exactas en tienda | ${e["7_filas_duplicadas_exactas_en_tienda"]} |
| 8 | Parejas familiares que comparten móvil | ${e["8_parejas_familiares_con_mismo_movil"]} (de ellas, ${e["8b_de_ellas_con_el_mismo_nombre_de_pila"]} con el mismo nombre de pila) |
| 9 | Móvil escrito en el campo del nombre (consultas) | ${e["9_movil_escrito_en_el_campo_nombre_(consultas)"]} |
| 10 | Emails inválidos (filas) | ${e["10_emails_invalidos_(filas)"]} |
| 11 | Líneas de tienda anónimas | ${e["11_lineas_de_tienda_anonimas"]} |
| 12 | Personas que empiezan a dar su tarjeta en la web más tarde (provocan fusiones de fichas) | ${e["12_personas_que_dan_la_tarjeta_online_mas_tarde_(provocan_fusiones)"]} |

El archivo \`truth_rows.csv\` indica qué persona real hay detrás de cada fila. Sirve para comprobar si la resolución de identidad del CRM acierta.
`);
console.log(JSON.stringify(gt, null, 2));
