// =====================================================================
// Resolución de identidad: decide qué filas de las fuentes son la misma persona.
//
// Las filas se procesan EN ORDEN CRONOLÓGICO, como llegarían en la vida real.
// Para cada fila se prueban las pasadas de la más fiable a la menos fiable:
//   1  email igual                         -> une            (fiabilidad alta)
//   2  tarjeta de puntos igual             -> une            (alta)
//   3  móvil igual + nombre completo igual -> une            (alta)
//   3b móvil igual de UNA sola ficha y uno de los dos lados sin nombre (la tienda no registra
//      nombres), así que el nombre no puede contradecir nada -> une y marca (media)
//   4  móvil igual pero nombre distinto/incompleto, o móvil compartido -> NO une: revisión
//   5  solo el nombre coincide             -> NUNCA une: revisión
//   6  nada coincide                       -> persona nueva
// Si una fila apunta a DOS fichas distintas (p. ej. su email es de una y su tarjeta de otra),
// las dos fichas se FUSIONAN: sobrevive la más antigua y la otra queda con merged_into.
// =====================================================================
import { normalizarEmail, normalizarMovil, normalizarNombre, compararNombres, normalizarFecha, normalizarSiNo, normalizarTarjeta, pareceTelefono } from "./normalize.mjs";

const FIABILIDAD = { email: 1.0, loyalty_card: 1.0, phone_name: 0.9, phone_only: 0.7, new_contact: 1.0 };

/** Convierte cada fila en bruto en una "observación" normalizada. */
function observaciones(fuentes) {
  const obs = [];
  for (const r of fuentes.web_orders) {
    obs.push({
      source_name: "web_orders", source_row_id: r.order_id, fecha: normalizarFecha(r.ordered_at, "web_orders"),
      email: normalizarEmail(r.email)?.email ?? null, movil: normalizarMovil(r.phone), tarjeta: normalizarTarjeta(r.loyalty_card),
      nombre: normalizarNombre(r.full_name), consentEmail: normalizarSiNo(r.consent_email),
      interaccion: { type: "web_purchase", channel: "web", product: r.product, amount_eur: r.amount_eur == null ? null : Number(r.amount_eur), is_gift: normalizarSiNo(r.is_gift) === true, detail: null },
    });
  }
  for (const r of fuentes.store_sales) {
    obs.push({
      source_name: "store_sales", source_row_id: r.ticket_id, fecha: normalizarFecha(r.sold_at, "store_sales"),
      email: null, movil: normalizarMovil(r.phone), tarjeta: normalizarTarjeta(r.loyalty_card), nombre: null,
      interaccion: { type: "store_purchase", channel: "tienda", product: r.product, amount_eur: r.amount_eur == null ? null : Number(r.amount_eur), is_gift: normalizarSiNo(r.is_gift) === true, detail: null },
    });
  }
  for (const r of fuentes.consultations) {
    const movilEnNombre = pareceTelefono(r.full_name);
    obs.push({
      source_name: "consultations", source_row_id: r.booking_id, fecha: normalizarFecha(r.booked_at, "consultations"),
      email: null, movil: normalizarMovil(r.phone) ?? (movilEnNombre ? normalizarMovil(r.full_name) : null), tarjeta: null,
      nombre: movilEnNombre ? null : normalizarNombre(r.full_name), consentWhatsapp: normalizarSiNo(r.consent_whatsapp),
      interaccion: { type: "consultation", channel: "consulta", product: null, amount_eur: null, is_gift: false, detail: r.consultation_type },
    });
  }
  // orden cronológico; a igualdad de fecha, por fuente e identificador (resultado estable)
  return obs.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.source_name < b.source_name ? -1 : a.source_name > b.source_name ? 1 : a.source_row_id < b.source_row_id ? -1 : 1));
}

export function resolver(fuentes) {
  const contactos = new Map();          // contact_id -> ficha
  const indice = { email: new Map(), tarjeta: new Map(), movil: new Map() }; // valor -> Set(contact_id activos)
  const enlaces = [], interacciones = [], revision = [], sinResolver = [];
  const conteo = { email: 0, loyalty_card: 0, phone_name: 0, phone_only: 0, new_contact: 0, revision_movil: 0, revision_nombre: 0, fusiones: 0, anonimas: 0, telefono_compartido_sin_nombre: 0 };
  let siguienteId = 1;

  const activos = (tipo, valor) => (valor && indice[tipo].get(valor) ? [...indice[tipo].get(valor)] : []);
  const indexa = (tipo, valor, id) => { if (!valor) return; if (!indice[tipo].has(valor)) indice[tipo].set(valor, new Set()); indice[tipo].get(valor).add(id); };

  function nuevoContacto(o) {
    const c = { contact_id: siguienteId++, emails: new Set(), moviles: new Set(), tarjetas: new Set(), nombres: [], nombreMostrar: null, merged_into: null, merge_reason: null, merged_at: null, consent_email: false, consent_email_date: null, consent_whatsapp: false, consent_whatsapp_date: null, primera: o.fecha };
    contactos.set(c.contact_id, c);
    return c;
  }
  function anadeIdentificadores(c, o) {
    if (o.email) { c.emails.add(o.email); indexa("email", o.email, c.contact_id); }
    if (o.tarjeta) { c.tarjetas.add(o.tarjeta); indexa("tarjeta", o.tarjeta, c.contact_id); }
    if (o.movil) { c.moviles.add(o.movil); indexa("movil", o.movil, c.contact_id); }
    if (o.nombre && !c.nombres.includes(o.nombre.comparar)) c.nombres.push(o.nombre.comparar);
    if (o.nombre) c.nombreMostrar = o.nombre.mostrar;
    // consentimiento: lo último que dijo la persona en ese canal manda
    if (o.consentEmail != null) { if (o.consentEmail && !c.consent_email) c.consent_email_date = o.fecha.slice(0, 10); c.consent_email = o.consentEmail; if (!o.consentEmail) c.consent_email_date = null; }
    if (o.consentWhatsapp != null) { if (o.consentWhatsapp && !c.consent_whatsapp) c.consent_whatsapp_date = o.fecha.slice(0, 10); c.consent_whatsapp = o.consentWhatsapp; if (!o.consentWhatsapp) c.consent_whatsapp_date = null; }
  }
  function fusiona(superviviente, perdedor, motivo, fecha) {
    const s = contactos.get(superviviente), p = contactos.get(perdedor);
    for (const [tipo, conjunto] of [["email", p.emails], ["tarjeta", p.tarjetas], ["movil", p.moviles]]) {
      for (const v of conjunto) { indice[tipo].get(v).delete(p.contact_id); indexa(tipo, v, s.contact_id); (tipo === "email" ? s.emails : tipo === "tarjeta" ? s.tarjetas : s.moviles).add(v); }
    }
    for (const n of p.nombres) if (!s.nombres.includes(n)) s.nombres.push(n);
    if (p.consent_email && !s.consent_email) { s.consent_email = true; s.consent_email_date = p.consent_email_date; }
    if (p.consent_whatsapp && !s.consent_whatsapp) { s.consent_whatsapp = true; s.consent_whatsapp_date = p.consent_whatsapp_date; }
    p.merged_into = s.contact_id; p.merge_reason = motivo; p.merged_at = fecha;
    // los enlaces e interacciones ya registrados se reasignan al superviviente
    for (const e of enlaces) if (e.contact_id === p.contact_id) e.contact_id = s.contact_id;
    for (const i of interacciones) if (i.contact_id === p.contact_id) i.contact_id = s.contact_id;
    for (const r of revision) if (r.candidate_contact_id === p.contact_id) r.candidate_contact_id = s.contact_id;
    conteo.fusiones++;
  }
  function vincula(c, o, metodo) {
    anadeIdentificadores(c, o);
    enlaces.push({ contact_id: c.contact_id, source_name: o.source_name, source_row_id: o.source_row_id, match_method: metodo, match_score: FIABILIDAD[metodo] });
    interacciones.push({ contact_id: c.contact_id, occurred_at: o.fecha, source_name: o.source_name, source_row_id: o.source_row_id, ...o.interaccion });
    conteo[metodo]++;
  }

  for (const o of observaciones(fuentes)) {
    // filas sin ningún identificador (ventas anónimas en tienda): no se pueden asignar a nadie
    if (!o.email && !o.tarjeta && !o.movil && !o.nombre) { sinResolver.push({ ...o, motivo: "anónima" }); conteo.anonimas++; continue; }

    // Pasadas 1 y 2: identificadores exactos (email, tarjeta)
    const porEmail = activos("email", o.email), porTarjeta = activos("tarjeta", o.tarjeta);
    const exactos = [...new Set([...porEmail, ...porTarjeta])].sort((a, b) => a - b);
    if (exactos.length) {
      // si apuntan a fichas distintas, son la misma persona: se fusionan en la más antigua
      for (const otro of exactos.slice(1)) fusiona(exactos[0], otro, porEmail.includes(otro) && porTarjeta.includes(exactos[0]) || porTarjeta.includes(otro) && porEmail.includes(exactos[0]) ? "email y tarjeta de la misma fila" : "identificador exacto compartido", o.fecha);
      vincula(contactos.get(exactos[0]), o, porEmail.length ? "email" : "loyalty_card");
      continue;
    }

    // Pasada 3 / 3b / 4: móvil
    const porMovil = activos("movil", o.movil);
    if (porMovil.length) {
      if (o.nombre) {
        const iguales = porMovil.filter((id) => contactos.get(id).nombres.some((n) => compararNombres(n, o.nombre.comparar) === "igual"));
        if (iguales.length === 1) { vincula(contactos.get(iguales[0]), o, "phone_name"); continue; }
        // 3b: el móvil es de UNA sola ficha y esa ficha no tiene nombre (vino de la tienda):
        // el nombre no puede contradecir nada -> se une con fiabilidad media
        if (iguales.length === 0 && porMovil.length === 1 && contactos.get(porMovil[0]).nombres.length === 0) { vincula(contactos.get(porMovil[0]), o, "phone_only"); continue; }
        // pasada 4: mismo móvil pero el nombre no confirma -> persona nueva + revisión
        const c = nuevoContacto(o);
        vincula(c, o, "new_contact");
        for (const id of porMovil) {
          const comp = contactos.get(id).nombres.map((n) => compararNombres(n, o.nombre.comparar));
          revision.push({ source_name: o.source_name, source_row_id: o.source_row_id, candidate_contact_id: id, reason: comp.includes("incompleto") ? "mismo móvil, nombre incompleto" : comp.includes("igual") ? "mismo móvil, varias fichas con el mismo nombre" : "mismo móvil, nombre distinto (¿familia?)" });
        }
        conteo.revision_movil++;
        continue;
      }
      // fila sin nombre (venta en tienda con móvil)
      if (porMovil.length === 1) { vincula(contactos.get(porMovil[0]), o, "phone_only"); continue; }
      // móvil compartido por varias fichas y sin nombre para decidir: no se asigna
      for (const id of porMovil) revision.push({ source_name: o.source_name, source_row_id: o.source_row_id, candidate_contact_id: id, reason: "móvil compartido por varias fichas, venta sin nombre" });
      sinResolver.push({ ...o, motivo: "móvil compartido, pendiente de revisión" });
      conteo.telefono_compartido_sin_nombre++;
      continue;
    }

    // Pasada 5: solo el nombre coincide -> nunca se une, pero se anota para revisar
    const c = nuevoContacto(o);
    if (o.nombre) {
      const homonimos = [...contactos.values()].filter((x) => x.merged_into == null && x.contact_id !== c.contact_id && x.nombres.some((n) => compararNombres(n, o.nombre.comparar) === "igual"));
      for (const h of homonimos) revision.push({ source_name: o.source_name, source_row_id: o.source_row_id, candidate_contact_id: h.contact_id, reason: "solo coincide el nombre" });
      if (homonimos.length) conteo.revision_nombre++;
    }
    // Pasada 6: persona nueva
    vincula(c, o, "new_contact");
  }

  return { contactos: [...contactos.values()], enlaces, interacciones, revision, sinResolver, conteo };
}

/** Compara el resultado con la verdad (truth_rows.csv): ¿une bien? ¿une de más? ¿deja personas partidas? */
export function evaluar(resultado, verdad) {
  const real = new Map(verdad.map((v) => [`${v.source_name}|${v.source_row_id}`, v.person_id]));
  const activo = (id) => { let c = resultado.contactos.find((x) => x.contact_id === id); while (c.merged_into) c = resultado.contactos.find((x) => x.contact_id === c.merged_into); return c.contact_id; };
  const personasPorFicha = new Map(), fichasPorPersona = new Map();
  for (const e of resultado.enlaces) {
    const p = real.get(`${e.source_name}|${e.source_row_id}`); if (!p) continue;
    const f = activo(e.contact_id);
    if (!personasPorFicha.has(f)) personasPorFicha.set(f, new Set()); personasPorFicha.get(f).add(p);
    if (!fichasPorPersona.has(p)) fichasPorPersona.set(p, new Set()); fichasPorPersona.get(p).add(f);
  }
  return {
    fichas_activas: personasPorFicha.size,
    personas_reales_identificables: fichasPorPersona.size,
    fichas_que_mezclan_personas_distintas: [...personasPorFicha.values()].filter((s) => s.size > 1).length,
    personas_partidas_en_varias_fichas: [...fichasPorPersona.values()].filter((s) => s.size > 1).length,
  };
}
