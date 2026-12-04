// =====================================================================
// Normalización: convierte valores "tal cual llegan" en valores comparables.
//
// Reglas (decididas en el proyecto):
//  - Nunca se modifica el dato original: estas funciones devuelven un valor NUEVO.
//  - Si un valor no se puede interpretar con seguridad, se devuelve null. No se adivina.
//  - Las correcciones solo se hacen cuando son inequívocas, y se informa de ellas.
// =====================================================================

// Dominios de email conocidos. Si un dominio aparece sin terminación (p. ej. "@gmail"),
// solo se completa cuando existe UNA única terminación posible.
const DOMINIOS_CONOCIDOS = ["gmail.com", "hotmail.com", "hotmail.es", "yahoo.es", "yahoo.com", "outlook.es", "outlook.com", "icloud.com", "telefonica.net", "live.com", "msn.com"];
const EMAIL_VALIDO = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/**
 * Email -> { email, correccion } o null.
 * correccion = null si no hizo falta corregir nada (aparte de espacios exteriores y mayúsculas).
 */
export function normalizarEmail(bruto) {
  if (bruto == null) return null;
  let e = String(bruto).trim().toLowerCase();
  if (!e) return null;
  let correccion = null;

  if (/\s/.test(e)) { e = e.replace(/\s+/g, ""); correccion = "espacios dentro del email"; }
  if (e.includes("@@")) { e = e.replace(/@+/g, "@"); correccion = "@ duplicada"; }

  if (!e.includes("@")) {
    // falta la @: solo se arregla si termina en UN dominio conocido
    const candidatos = DOMINIOS_CONOCIDOS.filter((d) => e.endsWith(d) && e.length > d.length);
    if (candidatos.length !== 1) return null;
    const d = candidatos[0];
    e = `${e.slice(0, -d.length)}@${d}`;
    correccion = "faltaba la @";
  }

  const [usuario, dominio, ...resto] = e.split("@");
  if (resto.length || !usuario || !dominio) return null;

  if (!dominio.includes(".")) {
    // dominio sin terminación: solo si hay una única opción conocida
    const opciones = DOMINIOS_CONOCIDOS.filter((d) => d.split(".")[0] === dominio);
    if (opciones.length !== 1) return null; // p. ej. "hotmail": .com o .es -> no se adivina
    e = `${usuario}@${opciones[0]}`;
    correccion = "dominio sin terminación";
  }

  if (!EMAIL_VALIDO.test(e)) return null;
  return { email: e, correccion };
}

/** Móvil español -> 9 dígitos (p. ej. "612345678") o null. */
export function normalizarMovil(bruto) {
  if (bruto == null) return null;
  let d = String(bruto).replace(/\D/g, "");
  if (d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  return /^[67]\d{8}$/.test(d) ? d : null;
}

/** ¿El texto es en realidad un teléfono? (p. ej. un móvil escrito en el campo del nombre) */
export function pareceTelefono(bruto) {
  if (bruto == null) return false;
  const t = String(bruto).trim();
  return /^[\d\s+().-]+$/.test(t) && normalizarMovil(t) !== null;
}

const sinTildes = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Nombre -> { mostrar, comparar } o null.
 *  - mostrar: el nombre limpio para enseñar en pantalla (se conservan tildes).
 *  - comparar: minúsculas, sin tildes, espacios simples. SOLO para comparar.
 */
export function normalizarNombre(bruto) {
  if (bruto == null) return null;
  const limpio = String(bruto).trim().replace(/\s+/g, " ");
  if (!limpio || pareceTelefono(limpio) || /\d/.test(limpio)) return null;
  const comparar = sinTildes(limpio).toLowerCase();
  // para mostrar: si llegó TODO en mayúsculas o minúsculas, se pone en formato título
  const todoIgual = limpio === limpio.toUpperCase() || limpio === limpio.toLowerCase();
  const mostrar = todoIgual ? limpio.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()) : limpio;
  return { mostrar, comparar };
}

/**
 * Compara dos nombres ya normalizados (campo "comparar").
 *  - "igual": mismo nombre y apellidos.
 *  - "incompleto": uno es el otro sin el segundo apellido (no se puede confirmar).
 *  - "distinto": no coinciden.
 */
export function compararNombres(a, b) {
  if (!a || !b) return "distinto";
  if (a === b) return "igual";
  const [corto, largo] = a.length < b.length ? [a, b] : [b, a];
  const partesLargo = largo.split(" ");
  if (partesLargo.length >= 3 && partesLargo.slice(0, -1).join(" ") === corto) return "incompleto";
  return "distinto";
}

const FORMATOS_FECHA = {
  web_orders: /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/,     // AAAA-MM-DD HH:MM:SS
  store_sales: /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/,         // DD/MM/AAAA HH:MM
  consultations: /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})$/,         // DD-MM-AAAA HH:MM
};

/** Fecha en el formato de cada fuente -> "AAAA-MM-DDTHH:MM:SS" (hora de Madrid) o null. */
export function normalizarFecha(bruto, fuente) {
  if (bruto == null) return null;
  const m = String(bruto).trim().match(FORMATOS_FECHA[fuente]);
  if (!m) return null;
  let a, mes, d, h, min, s = "00";
  if (fuente === "web_orders") [, a, mes, d, h, min, s] = m;
  else [, d, mes, a, h, min] = m;
  const fecha = new Date(Date.UTC(+a, +mes - 1, +d, +h, +min, +s));
  // descarta fechas imposibles como 31/02
  if (fecha.getUTCFullYear() !== +a || fecha.getUTCMonth() !== +mes - 1 || fecha.getUTCDate() !== +d || +h > 23 || +min > 59) return null;
  return `${a}-${mes}-${d}T${h}:${min}:${s}`;
}

/** "true"/"false"/"sí"/"no" -> true/false, o null si no se entiende. */
export function normalizarSiNo(bruto) {
  if (bruto == null) return null;
  const t = sinTildes(String(bruto).trim().toLowerCase());
  if (["true", "si", "s", "1", "yes"].includes(t)) return true;
  if (["false", "no", "n", "0"].includes(t)) return false;
  return null;
}

/** Tarjeta de puntos -> solo dígitos, o null. */
export function normalizarTarjeta(bruto) {
  if (bruto == null) return null;
  const d = String(bruto).replace(/\D/g, "");
  return d.length >= 6 ? d : null;
}
