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
