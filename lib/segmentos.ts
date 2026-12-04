// Motor de segmentos: convierte la regla guardada en JSON en una consulta
// sobre la vista contact_summary. Solo se admiten campos de una lista cerrada.
import { getSupabase } from "@/lib/supabase";

export type Condicion = {
  campo: string;
  op: "igual" | "distinto" | "entre" | "mayor_o_igual" | "menor_o_igual";
  valor: unknown;
};

export type Reglas = {
  tipo: "segmento" | "accion";
  canal: "email_o_whatsapp" | "email" | "whatsapp" | "caja";
  condiciones: Condicion[];
  grupo_control?: number;
  disparador?: string;
  accion?: string;
  medicion?: string;
  excluidas?: string[];
};

export type Segmento = { segment_id: number; name: string; description: string | null; rules: Reglas };

// Campos que se pueden usar en una regla, con su nombre para personas.
export const CAMPOS: Record<string, string> = {
  days_to_replenishment: "días hasta la reposición",
  days_since_consultation: "días desde la última consulta",
  bought_after_consultation: "compró después de la consulta",
  store_only: "solo compra en tienda",
  has_email: "tenemos su email",
  lifecycle: "etapa",
  total_spent: "gasto total (€)",
  purchases: "número de compras",
  days_since_last: "días desde la última visita",
  own_brand_spent: "gasto en Salvia Botanics (€)",
};

export const CANALES: Record<Reglas["canal"], string> = {
  email_o_whatsapp: "Email o WhatsApp (solo con permiso)",
  email: "Email (solo con permiso)",
  whatsapp: "WhatsApp (solo con permiso)",
  caja: "En caja, en persona (no necesita permiso de comunicaciones)",
};

function texto(v: unknown): string {
  if (v === true) return "sí";
  if (v === false) return "no";
  return String(v);
}

export function describir(reglas: Reglas): string[] {
  const frases = reglas.condiciones.map((c) => {
    const campo = CAMPOS[c.campo] ?? c.campo;
    switch (c.op) {
      case "entre": {
        const [a, b] = c.valor as [number, number];
        return `${campo}: entre ${a} y ${b}`;
      }
      case "igual":
        return `${campo}: ${texto(c.valor)}`;
      case "distinto":
        return `${campo}: distinto de ${texto(c.valor)}`;
      case "mayor_o_igual":
        return `${campo}: ${texto(c.valor)} o más`;
      case "menor_o_igual":
        return `${campo}: ${texto(c.valor)} o menos`;
    }
  });
  if (reglas.canal === "email") frases.push("con permiso de email");
  if (reglas.canal === "whatsapp") frases.push("con permiso de WhatsApp");
  if (reglas.canal === "email_o_whatsapp") frases.push("con permiso de email o de WhatsApp");
  return frases;
}

// Construye la consulta. "grupo": todas, solo las que reciben la acción o solo el grupo de control.
export function consultaSegmento(
  reglas: Reglas,
  columnas: string,
  opciones: { contar?: boolean; soloContar?: boolean; grupo?: "todas" | "accion" | "control" } = {},
) {
  let q = getSupabase()
    .from("contact_summary")
    .select(columnas, opciones.contar || opciones.soloContar ? { count: "exact", head: !!opciones.soloContar } : undefined);

  for (const c of reglas.condiciones) {
    if (!(c.campo in CAMPOS)) throw new Error(`Campo no permitido en la regla: ${c.campo}`);
    const v = c.valor as string | number | boolean;
    if (c.op === "igual") q = q.eq(c.campo, v);
    else if (c.op === "distinto") q = q.neq(c.campo, v);
    else if (c.op === "mayor_o_igual") q = q.gte(c.campo, v);
    else if (c.op === "menor_o_igual") q = q.lte(c.campo, v);
    else if (c.op === "entre") {
      const [a, b] = c.valor as [number, number];
      q = q.gte(c.campo, a).lte(c.campo, b);
    } else throw new Error(`Operador no permitido: ${String(c.op)}`);
  }

  // El permiso se filtra AQUÍ, en la consulta: no depende de que alguien se acuerde.
  if (reglas.canal === "email") q = q.eq("can_email", true);
  if (reglas.canal === "whatsapp") q = q.eq("can_whatsapp", true);
  if (reglas.canal === "email_o_whatsapp") q = q.eq("can_contact", true);

  if (opciones.grupo === "accion") q = q.eq("control_group", false);
  if (opciones.grupo === "control") q = q.eq("control_group", true);
  return q;
}

export async function contarSegmento(reglas: Reglas, grupo: "todas" | "accion" | "control" = "todas") {
  const { count, error } = await consultaSegmento(reglas, "contact_id", { soloContar: true, grupo });
  if (error || count == null) throw new Error(error?.message || "No se pudo contar el segmento");
  return count;
}

export async function leerSegmento(id: number): Promise<Segmento | null> {
  const { data, error } = await getSupabase()
    .from("segment")
    .select("segment_id, name, description, rules")
    .eq("segment_id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Segmento | null;
}

// ---------- Constructor de segmentos (pantalla "Nuevo segmento") ----------
// Los criterios llegan como parámetros de la URL y se convierten en la misma
// regla JSON que se guarda. El canal es obligatorio: no hay forma de crear un
// segmento sin filtro de permiso.

export type Criterios = {
  etapa: string;
  compras_min: string;
  compras_max: string;
  gasto_min: string;
  dias_sin_venir_min: string;
  dias_sin_venir_max: string;
  reposicion_dias: string;
  marca_propia: string;
  solo_tienda: string;
  canal: string;
};

const ETAPAS_VALIDAS = ["prospect", "nueva", "recurrente", "inactiva"];
const CANALES_CONSTRUCTOR = ["email_o_whatsapp", "email", "whatsapp"] as const;

export function leerCriterios(p: Record<string, string | string[] | undefined>): Criterios {
  const v = (k: string) => {
    const x = p[k];
    return (Array.isArray(x) ? x[0] : x ?? "").trim().slice(0, 20);
  };
  return {
    etapa: v("etapa"),
    compras_min: v("compras_min"),
    compras_max: v("compras_max"),
    gasto_min: v("gasto_min"),
    dias_sin_venir_min: v("dias_sin_venir_min"),
    dias_sin_venir_max: v("dias_sin_venir_max"),
    reposicion_dias: v("reposicion_dias"),
    marca_propia: v("marca_propia"),
    solo_tienda: v("solo_tienda"),
    canal: v("canal") || "email_o_whatsapp",
  };
}

const numero = (t: string) => {
  if (t === "") return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null;
};

export function reglasDesdeCriterios(c: Criterios): Reglas {
  const cond: Condicion[] = [];
  if (ETAPAS_VALIDAS.includes(c.etapa)) cond.push({ campo: "lifecycle", op: "igual", valor: c.etapa });
  const cmin = numero(c.compras_min);
  const cmax = numero(c.compras_max);
  if (cmin != null && cmax != null) cond.push({ campo: "purchases", op: "entre", valor: [cmin, cmax] });
  else if (cmin != null) cond.push({ campo: "purchases", op: "mayor_o_igual", valor: cmin });
  else if (cmax != null) cond.push({ campo: "purchases", op: "menor_o_igual", valor: cmax });
  const gmin = numero(c.gasto_min);
  if (gmin != null) cond.push({ campo: "total_spent", op: "mayor_o_igual", valor: gmin });
  const dmin = numero(c.dias_sin_venir_min);
  const dmax = numero(c.dias_sin_venir_max);
  if (dmin != null && dmax != null) cond.push({ campo: "days_since_last", op: "entre", valor: [dmin, dmax] });
  else if (dmin != null) cond.push({ campo: "days_since_last", op: "mayor_o_igual", valor: dmin });
  else if (dmax != null) cond.push({ campo: "days_since_last", op: "menor_o_igual", valor: dmax });
  const rep = numero(c.reposicion_dias);
  if (rep != null) cond.push({ campo: "days_to_replenishment", op: "entre", valor: [0, rep] });
  if (c.marca_propia === "si") cond.push({ campo: "own_brand_spent", op: "mayor_o_igual", valor: 0.01 });
  if (c.marca_propia === "no") cond.push({ campo: "own_brand_spent", op: "igual", valor: 0 });
  if (c.solo_tienda === "si") cond.push({ campo: "store_only", op: "igual", valor: true });
  if (c.solo_tienda === "no") cond.push({ campo: "store_only", op: "igual", valor: false });
  const canal = (CANALES_CONSTRUCTOR as readonly string[]).includes(c.canal)
    ? (c.canal as Reglas["canal"])
    : "email_o_whatsapp";
  return { tipo: "segmento", canal, condiciones: cond };
}
