import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";

// Página del modelo de datos: entidades, claves, relaciones, cardinalidad
// y la regla de identidad con sus recuentos (leídos de la última ejecución).

function Caja({ titulo, tipo, campos }: { titulo: string; tipo: "fuente" | "persona" | "derivada" | "negocio"; campos: string[] }) {
  const color = {
    fuente: "border-stone-300 bg-stone-50",
    persona: "border-emerald-500 bg-emerald-50",
    derivada: "border-sky-300 bg-sky-50",
    negocio: "border-amber-300 bg-amber-50",
  }[tipo];
  return (
    <div className={`rounded-lg border-2 p-2 text-xs ${color}`}>
      <div className="font-mono font-semibold">{titulo}</div>
      <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-stone-600">
        {campos.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

const Flecha = ({ texto }: { texto: string }) => (
  <div className="flex items-center justify-center py-1 text-center text-[11px] text-stone-500">
    <span>↓ {texto}</span>
  </div>
);

const RELACIONES = [
  ["contact", "contact_source_link", "1 : N", "Una ficha agrupa muchas filas de origen; cada fila va como máximo a una ficha (único por fuente + id de fila)."],
  ["source_* (3 tablas)", "contact_source_link", "1 : 0..1", "Cada fila de origen se resuelve en una ficha, o queda sin asignar (anónima)."],
  ["contact", "interaction", "1 : N", "El historial: compras en tienda, pedidos web y consultas, con fecha, producto e importe."],
  ["contact", "contact_identifier", "1 : N", "Todos los emails, móviles y tarjetas que ha usado una persona."],
  ["contact", "contact (merged_into)", "N : 1", "Una ficha fusionada apunta a la que sobrevive (la más antigua), con motivo y fecha."],
  ["contact", "review_queue", "1 : N", "Dudas de identidad que no se unen solas: las revisa una persona."],
  ["product_catalog", "interaction", "1 : N", "Categoría, marca, si es Salvia Botanics y cuántos días dura (para la reposición)."],
];

async function Recuentos() {
  await connection();
  const { data } = await getSupabase().from("resolution_run").select("*").order("run_id", { ascending: false }).limit(1).maybeSingle();
  const c = (data?.counts_by_pass ?? {}) as Record<string, number>;
  const filas = [
    ["1", "Mismo email", "une", c.email],
    ["2", "Misma tarjeta de puntos", "une", c.loyalty_card],
    ["3", "Mismo móvil + mismo nombre completo (o la única ficha con ese móvil no tiene nombre: fiabilidad media)", "une", (c.phone_name ?? 0) + (c.phone_only ?? 0)],
    ["4", "Mismo móvil con nombre distinto, o solo coincide el nombre", "NO une: ficha nueva + revisión", (c.revision_movil ?? 0) + (c.revision_nombre ?? 0)],
    ["5", "No coincide nada", "ficha nueva", (c.new_contact ?? 0) - (c.revision_movil ?? 0) - (c.revision_nombre ?? 0)],
    ["—", "Sin datos suficientes (anónimas o móvil compartido sin nombre)", "sin asignar", (c.anonimas ?? 0) + (c.telefono_compartido_sin_nombre ?? 0)],
  ] as const;
  return (
    <>
      <table className="w-full text-sm">
        <thead className="bg-stone-100 text-left text-xs text-stone-600">
          <tr>
            <th className="px-2 py-1.5">Paso</th>
            <th className="px-2 py-1.5">Si…</th>
            <th className="px-2 py-1.5">Entonces</th>
            <th className="px-2 py-1.5 text-right">Filas</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(([n, si, entonces, num]) => (
            <tr key={n + si} className="border-t border-stone-100 align-top">
              <td className="px-2 py-1.5 font-mono">{n}</td>
              <td className="px-2 py-1.5">{si}</td>
              <td className="px-2 py-1.5">{entonces}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{(num ?? 0).toLocaleString("es-ES")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && (
        <p className="mt-2 text-xs text-stone-500">
          Total: {data.source_rows.toLocaleString("es-ES")} filas de origen → {data.contacts_active.toLocaleString("es-ES")} fichas activas ·{" "}
          {data.contacts_merged} fusiones · {data.review_rows} dudas en revisión.
        </p>
      )}
    </>
  );
}

export default function ModeloPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Modelo de datos</h1>
        <p className="mt-1 text-sm text-stone-500">Qué guarda el CRM, cómo se relaciona y cómo decide quién es quién.</p>
      </div>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Diagrama</h2>
        <div className="grid gap-2 md:grid-cols-3">
          <Caja titulo="source_web_orders" tipo="fuente" campos={["PK order_id", "email, full_name, phone", "loyalty_card, ordered_at", "product, amount_eur, consent_email"]} />
          <Caja titulo="source_store_sales" tipo="fuente" campos={["PK ticket_id", "loyalty_card, phone", "sold_at, product, amount_eur"]} />
          <Caja titulo="source_consultations" tipo="fuente" campos={["PK booking_id", "full_name, phone, booked_at", "consultation_type, consent_whatsapp"]} />
        </div>
        <Flecha texto="cada fila se resuelve (o no) con la regla de identidad → contact_source_link (fuente + id de fila, único; match_method)" />
        <div className="grid gap-2 md:grid-cols-[1fr_2fr_1fr]">
          <Caja titulo="contact_identifier" tipo="persona" campos={["FK contact_id", "kind: email | phone | loyalty_card", "value_norm"]} />
          <Caja
            titulo="contact  (la persona)"
            tipo="persona"
            campos={[
              "PK contact_id  ← propio del CRM, nunca cambia",
              "email_norm (único entre activas)",
              "loyalty_card (único entre activas)",
              "phone_norm (NO único: familias)",
              "full_name, consent_email/_whatsapp + fecha",
              "FK merged_into → contact, merge_reason, merged_at",
            ]}
          />
          <Caja titulo="review_queue" tipo="persona" campos={["fuente + id de fila", "FK candidate_contact_id", "reason, status"]} />
        </div>
        <Flecha texto="1 ficha : N interacciones" />
        <div className="grid gap-2 md:grid-cols-3">
          <Caja titulo="interaction" tipo="derivada" campos={["FK contact_id", "occurred_at, type, channel", "product, amount_eur, is_gift"]} />
          <Caja titulo="product_catalog" tipo="negocio" campos={["PK product", "category, brand", "is_own_brand, duration_days"]} />
          <Caja titulo="segment" tipo="negocio" campos={["PK segment_id", "name (único)", "rules (JSON: la regla, no la lista)"]} />
        </div>
        <p className="mt-3 text-xs text-stone-500">
          Gris: fuentes en bruto, nunca se modifican · Verde: la persona y su identidad · Azul: lo que hace · Amarillo: capa de
          negocio. Etapa, gasto, recencia y reposición no se guardan: se calculan en la vista <code>contact_summary</code>.
        </p>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Relaciones y cardinalidad</h2>
        <ul className="divide-y divide-stone-100">
          {RELACIONES.map(([a, b, card, texto]) => (
            <li key={a + b} className="py-1.5">
              <span className="font-mono text-xs">
                {a} → {b}
              </span>{" "}
              <span className="rounded bg-stone-100 px-1 font-mono text-xs">{card}</span>
              <div className="text-xs text-stone-600">{texto}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4 text-sm leading-relaxed">
        <h2 className="mb-2 font-semibold">El identificador y la regla de identidad</h2>
        <p>
          El identificador de una clienta es <b>su número de ficha del CRM</b> (<code>contact_id</code>), no su email ni su móvil:
          una persona puede cambiar de email o dar el móvil de su madre, y su ficha sigue siendo la misma. Email y tarjeta sirven
          para <i>encontrarla</i>; el móvil solo cuenta si el nombre lo confirma. Las filas se procesan por orden de fecha y cada una
          se queda en el primer paso que cumple:
        </p>
        <div className="mt-3 overflow-x-auto">
          <Suspense fallback={<p className="text-stone-500">Cargando recuentos…</p>}>
            <Recuentos />
          </Suspense>
        </div>
        <p className="mt-3">
          Si una misma fila trae el email de una ficha y la tarjeta de otra, las dos fichas se <b>fusionan</b>: sobrevive la más
          antigua y la otra apunta a ella con el motivo y la fecha, así que cualquier unión se puede revisar y deshacer.
        </p>
      </section>
    </div>
  );
}
