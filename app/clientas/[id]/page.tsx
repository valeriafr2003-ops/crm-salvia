import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import {
  CANAL,
  ETAPAS,
  FUENTE,
  METODO_UNION,
  euros,
  fecha,
  movil,
  nombreVisible,
  type ResumenClienta,
} from "@/lib/crm";
import { Canales, Dato, InsigniaEtapa, Permisos } from "@/components/insignias";

type Interaccion = {
  interaction_id: number;
  occurred_at: string;
  type: string;
  channel: string;
  product: string | null;
  amount_eur: number | null;
  is_gift: boolean;
  detail: string | null;
  source_name: string;
  source_row_id: string;
};
type Enlace = { source_name: string; source_row_id: string; match_method: string; match_score: number | null };
type Reposicion = { product: string; brand: string; is_own_brand: boolean; duration_days: number; last_bought_at: string; due_date: string; replaced: boolean };
type Revision = { review_id: number; source_name: string; source_row_id: string; candidate_contact_id: number | null; reason: string; status: string };

function Seccion({ titulo, children, nota }: { titulo: string; children: React.ReactNode; nota?: string }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">{titulo}</h2>
      {nota && <p className="mt-0.5 text-xs text-stone-500">{nota}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

async function Ficha({ params }: Pick<PageProps<"/clientas/[id]">, "params">) {
  const { id: idTexto } = await params;
  if (!/^\d{1,12}$/.test(idTexto)) notFound();
  const id = Number(idTexto);
  const supabase = getSupabase();

  const [resumen, contacto] = await Promise.all([
    supabase.from("contact_summary").select("*").eq("contact_id", id).maybeSingle(),
    supabase
      .from("contact")
      .select("contact_id, merged_into, consent_email, consent_email_date, consent_whatsapp, consent_whatsapp_date, created_at")
      .eq("contact_id", id)
      .maybeSingle(),
  ]);
  if (resumen.error) throw new Error(resumen.error.message);
  if (!contacto.data) notFound();
  // una ficha fusionada lleva a la ficha que sobrevivió
  if (contacto.data.merged_into) redirect(`/clientas/${contacto.data.merged_into}`);
  const c = resumen.data as ResumenClienta;
  const ct = contacto.data;

  const [identificadores, interacciones, enlaces, reposiciones, fusionadas, revisiones] = await Promise.all([
    supabase.from("contact_identifier").select("kind, value_norm").eq("contact_id", id),
    supabase.from("interaction").select("*").eq("contact_id", id).order("occurred_at", { ascending: false }),
    supabase.from("contact_source_link").select("source_name, source_row_id, match_method, match_score").eq("contact_id", id),
    supabase.from("contact_replenishment").select("*").eq("contact_id", id).order("due_date", { ascending: false }),
    supabase.from("contact").select("contact_id, merge_reason, merged_at").eq("merged_into", id),
    supabase.from("review_queue").select("*").eq("status", "pending"),
  ]);
  for (const r of [identificadores, interacciones, enlaces, reposiciones, fusionadas, revisiones]) {
    if (r.error) throw new Error(r.error.message);
  }

  const ints = (interacciones.data ?? []) as Interaccion[];
  const metodo = new Map(
    ((enlaces.data ?? []) as Enlace[]).map((e) => [`${e.source_name}|${e.source_row_id}`, e] as const),
  );
  const ids = identificadores.data ?? [];
  const deTipo = (k: string) => ids.filter((x) => x.kind === k).map((x) => x.value_norm);

  // Dudas de la cola de revisión que tocan a esta clienta: o bien es la candidata,
  // o bien una de sus filas se quedó con la duda de ser de otra ficha.
  const todasRev = (revisiones.data ?? []) as Revision[];
  const misFilas = new Set(metodo.keys());
  const dudas = todasRev.filter(
    (r) => Number(r.candidate_contact_id) === id || misFilas.has(`${r.source_name}|${r.source_row_id}`),
  );
  // ¿de quién es la fila dudosa? (para enlazar a la otra ficha)
  const filasDudosas = dudas.filter((r) => Number(r.candidate_contact_id) === id).map((r) => r.source_row_id);
  const duenas = filasDudosas.length
    ? ((await supabase.from("contact_source_link").select("source_name, source_row_id, contact_id").in("source_row_id", filasDudosas)).data ?? [])
    : [];
  const duenaDe = new Map(duenas.map((d) => [`${d.source_name}|${d.source_row_id}`, Number(d.contact_id)]));

  const hoy = new Date().toISOString().slice(0, 10);
  const repos = ((reposiciones.data ?? []) as Reposicion[]).slice(0, 8);
  const anyo = (s: string | null) => (s ? s.slice(0, 4) : "");

  return (
    <div className="space-y-4">
      <div>
        <Link href="/clientas" className="text-sm text-emerald-800 hover:underline">
          ← Clientas
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{nombreVisible(c)}</h1>
          <InsigniaEtapa etapa={c.lifecycle} />
          {c.own_brand_spent > 0 && (
            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-xs text-white">🌿 Salvia Botanics</span>
          )}
        </div>
        <p className="mt-1 text-sm text-stone-500">
          Ficha CRM nº {c.contact_id} · clienta desde {fecha(c.first_interaction_at)} ·{" "}
          <Canales tienda={c.uses_store} web={c.uses_web} consulta={c.uses_consultation} />
        </p>
        <p className="mt-1 text-xs text-stone-500">{ETAPAS[c.lifecycle].explicacion}</p>
      </div>

      {/* Acción automática "Conseguir el email en caja" (ver /segmentos) */}
      {c.store_only && !c.has_email && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            c.control_group ? "border-stone-200 bg-stone-100 text-stone-600" : "border-amber-300 bg-amber-50 text-amber-900"
          }`}
        >
          {c.control_group ? (
            <>Grupo de control de «Conseguir el email en caja»: no se le pide el email (sirve para medir el efecto).</>
          ) : (
            <>
              📣 <b>Aviso para caja:</b> solo compra en tienda y no tenemos su email. Pídeselo y ofrécele una muestra de
              Salvia Botanics.
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Dato titulo="Gasto total" valor={euros(c.total_spent)} nota={c.own_brand_spent > 0 ? `${euros(c.own_brand_spent)} en marca propia` : undefined} />
        <Dato titulo="Compras" valor={c.purchases} nota="días distintos con compra" />
        <Dato titulo="Consultas" valor={c.consultations} />
        <Dato
          titulo="Última visita"
          valor={fecha(c.last_interaction_at)}
          nota={c.days_since_last != null ? `hace ${c.days_since_last} días` : undefined}
        />
        <Dato
          titulo="Próxima reposición"
          valor={fecha(c.next_replenishment)}
          nota={c.next_replenishment ? (c.next_replenishment < hoy ? "ya debería reponer" : "según duración del producto") : "nada pendiente"}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Seccion titulo="Datos de contacto" nota="Todos los emails, móviles y tarjetas que ha usado esta persona.">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-500">Email</dt>
            <dd className="break-all">{deTipo("email").join(", ") || "—"}</dd>
            <dt className="text-stone-500">Móvil</dt>
            <dd>{deTipo("phone").map(movil).join(", ") || "—"}</dd>
            <dt className="text-stone-500">Tarjeta</dt>
            <dd>{deTipo("loyalty_card").join(", ") || "—"}</dd>
          </dl>
        </Seccion>

        <Seccion titulo="Permisos para comunicaciones" nota="Lo último que dijo la clienta en cada canal manda.">
          <div className="space-y-1 text-sm">
            <p>
              Email: {ct.consent_email ? `sí, desde ${fecha(ct.consent_email_date)}` : "no"}
              {ct.consent_email && !c.email_norm && " (pero no tenemos su email)"}
            </p>
            <p>
              WhatsApp: {ct.consent_whatsapp ? `sí, desde ${fecha(ct.consent_whatsapp_date)}` : "no"}
              {ct.consent_whatsapp && !c.phone_norm && " (pero no tenemos su móvil)"}
            </p>
            <div className="pt-1">
              <Permisos email={c.can_email} whatsapp={c.can_whatsapp} />
            </div>
          </div>
        </Seccion>
      </div>

      {repos.length > 0 && (
        <Seccion titulo="Reposición" nota="Última compra para ella (sin regalos) + los días que dura el producto. Si después compró otro de la misma categoría, ya no se le recuerda.">
          <ul className="divide-y divide-stone-100 text-sm">
            {repos.map((r) => (
              <li key={r.product} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className={r.replaced ? "text-stone-400" : ""}>
                  {r.product}
                  {r.is_own_brand && " 🌿"}
                </span>
                <span className={r.replaced ? "text-stone-400" : r.due_date < hoy ? "text-amber-700" : "text-stone-600"}>
                  comprado {fecha(r.last_bought_at)} · dura {r.duration_days} días ·{" "}
                  {r.replaced ? "ya lo cambió por otro" : `repone ${fecha(r.due_date)}`}
                </span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {(dudas.length > 0 || (fusionadas.data ?? []).length > 0) && (
        <Seccion titulo="Identidad" nota="Uniones automáticas y dudas que revisa una persona.">
          <ul className="space-y-1 text-sm">
            {(fusionadas.data ?? []).map((f) => (
              <li key={f.contact_id}>
                🔗 La ficha nº {f.contact_id} se fusionó con esta el {fecha(f.merged_at)}: {f.merge_reason}.
              </li>
            ))}
            {dudas.map((d) => {
              const otra =
                Number(d.candidate_contact_id) === id ? duenaDe.get(`${d.source_name}|${d.source_row_id}`) : d.candidate_contact_id;
              return (
                <li key={d.review_id}>
                  ⚠️ En revisión ({d.reason}):{" "}
                  {otra ? (
                    <>
                      ¿es la misma persona que la{" "}
                      <Link href={`/clientas/${otra}`} className="text-emerald-800 underline">
                        ficha nº {otra}
                      </Link>
                      ?
                    </>
                  ) : (
                    <>la fila {d.source_row_id} de {FUENTE[d.source_name]} podría ser suya y está sin asignar.</>
                  )}
                </li>
              );
            })}
          </ul>
        </Seccion>
      )}

      <Seccion
        titulo={`Historial (${ints.length})`}
        nota="Todo lo que ha hecho en los tres canales. Cada fila indica de qué fuente viene y por qué regla se unió a esta ficha."
      >
        <ol className="divide-y divide-stone-100 text-sm">
          {ints.map((i, n) => {
            const e = metodo.get(`${i.source_name}|${i.source_row_id}`);
            const m = e ? METODO_UNION[e.match_method] : undefined;
            const cambioAnyo = n === 0 || anyo(ints[n - 1].occurred_at) !== anyo(i.occurred_at);
            return (
              <li key={i.interaction_id} className="py-2">
                {cambioAnyo && <div className="mb-1 text-xs font-semibold text-stone-400">{anyo(i.occurred_at)}</div>}
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>
                    <span className="mr-2 tabular-nums text-stone-500">{fecha(i.occurred_at)}</span>
                    <span className="mr-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs">{CANAL[i.channel] ?? i.channel}</span>
                    {i.type === "consultation" ? `Consulta de ${i.detail ?? "asesoramiento"}` : i.product}
                    {i.is_gift && <span className="ml-1 text-xs text-pink-700">🎁 regalo</span>}
                  </span>
                  <span className="tabular-nums">{i.amount_eur != null ? euros(i.amount_eur) : ""}</span>
                </div>
                <div className="mt-0.5 text-xs text-stone-500">
                  {FUENTE[i.source_name]} · {i.source_row_id}
                  {m && (
                    <>
                      {" "}
                      · unida por: {m.nombre}
                      {m.fiabilidad !== "—" && ` (fiabilidad ${m.fiabilidad})`}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Seccion>
    </div>
  );
}

export default function FichaPage(props: PageProps<"/clientas/[id]">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Cargando ficha…</p>}>
      <Ficha params={props.params} />
    </Suspense>
  );
}
