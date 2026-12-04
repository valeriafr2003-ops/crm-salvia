// Exporta un segmento a CSV con lo mínimo necesario para usarlo:
// solo los datos del canal permitido (minimización de datos, RGPD).
import { consultaSegmento, leerSegmento } from "@/lib/segmentos";

type Fila = {
  contact_id: number;
  full_name: string | null;
  email_norm: string | null;
  phone_norm: string | null;
  loyalty_card: string | null;
  can_email: boolean;
  can_whatsapp: boolean;
  control_group: boolean;
  next_replenishment: string | null;
};

const celda = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // evita que Excel interprete una celda como fórmula
  const seguro = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",;\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

export async function GET(_req: Request, ctx: RouteContext<"/segmentos/[id]/csv">) {
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const s = await leerSegmento(Number(id));
  if (!s) return new Response("No encontrado", { status: 404 });
  const r = s.rules;

  const filas: Fila[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consultaSegmento(r, "*")
      .order("contact_id")
      .range(desde, desde + 999);
    if (error) return new Response(error.message, { status: 500 });
    filas.push(...((data ?? []) as unknown as Fila[]));
    if (!data || data.length < 1000) break;
  }

  const cabecera = ["contact_id", "nombre", "email", "movil", "tarjeta", "grupo", "reposicion"];
  const lineas = filas.map((f) => {
    const email = r.canal !== "caja" && f.can_email ? f.email_norm : "";
    const movil = r.canal === "caja" || f.can_whatsapp ? f.phone_norm : "";
    const tarjeta = r.canal === "caja" ? f.loyalty_card : "";
    const grupo = r.grupo_control ? (f.control_group ? "control" : "accion") : "";
    return [f.contact_id, f.full_name, email, movil, tarjeta, grupo, f.next_replenishment].map(celda).join(",");
  });

  const nombre = s.name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toLowerCase();
  return new Response("﻿" + [cabecera.join(","), ...lineas].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="segmento-${nombre}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
