import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CANALES, consultaSegmento, contarSegmento, describir, leerSegmento } from "@/lib/segmentos";
import { euros, fecha, nombreVisible, type ResumenClienta } from "@/lib/crm";
import { InsigniaEtapa, Permisos } from "@/components/insignias";

const MOSTRAR = 50;

async function Detalle({ params }: Pick<PageProps<"/segmentos/[id]">, "params">) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const s = await leerSegmento(Number(id));
  if (!s) notFound();
  const r = s.rules;
  const esAccion = r.tipo === "accion";

  // la lista se ordena por lo más urgente: la reposición más cercana o, si no, quien más gasta
  const porReposicion = r.condiciones.some((x) => x.campo === "days_to_replenishment");
  const [total, control, lista] = await Promise.all([
    contarSegmento(r),
    r.grupo_control ? contarSegmento(r, "control") : Promise.resolve(0),
    consultaSegmento(r, "*")
      .order(porReposicion ? "days_to_replenishment" : "total_spent", { ascending: porReposicion, nullsFirst: false })
      .order("contact_id")
      .limit(MOSTRAR),
  ]);
  if (lista.error) throw new Error(lista.error.message);
  const filas = (lista.data ?? []) as unknown as (ResumenClienta & {
    days_to_replenishment: number | null;
    last_consultation_at: string | null;
    control_group: boolean;
  })[];

  return (
    <div className="space-y-4">
      <div>
        <Link href="/segmentos" className="text-sm text-emerald-800 hover:underline">
          ← Segmentos
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{s.name}</h1>
        <p className="mt-1 text-sm text-stone-600">{s.description}</p>
      </div>

      <section className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Regla guardada</h2>
        <ul className="mt-2 list-disc space-y-0.5 pl-5">
          {describir(r).map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="mt-2">Canal: {CANALES[r.canal]}</p>
        {esAccion && (
          <div className="mt-3 space-y-1 rounded bg-amber-50 p-3">
            <p>
              <b>Cuándo salta:</b> {r.disparador}.
            </p>
            <p>
              <b>Qué hace:</b> {r.accion}.
            </p>
            {r.excluidas && r.excluidas.length > 0 && (
              <div>
                <b>Quién queda fuera:</b>
                <ul className="list-disc pl-5">
                  {r.excluidas.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            <p>
              <b>Grupo de control:</b> {Math.round((r.grupo_control ?? 0) * 100)} % de las clientas, elegidas al azar
              (siempre las mismas), no reciben la acción.
            </p>
            <p>
              <b>Cómo se mide:</b> {r.medicion}.
            </p>
          </div>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-stone-500">Ver la regla en JSON</summary>
          <pre className="mt-2 overflow-x-auto rounded bg-stone-100 p-2 text-xs">{JSON.stringify(r, null, 2)}</pre>
        </details>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">
          <b className="text-lg text-stone-900">{total}</b> clientas ahora mismo
          {r.grupo_control ? ` (${total - control} reciben la acción y ${control} son grupo de control)` : ""}
          {total > MOSTRAR && ` · se muestran las primeras ${MOSTRAR}`}
        </p>
        <a
          href={`/segmentos/${s.segment_id}/csv`}
          className="rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
        >
          Descargar CSV
        </a>
      </div>

      <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white text-sm">
        {filas.map((c) => (
          <li key={c.contact_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="flex flex-wrap items-center gap-2">
              <Link href={`/clientas/${c.contact_id}`} className="font-medium text-emerald-800 hover:underline">
                {nombreVisible(c)}
              </Link>
              <InsigniaEtapa etapa={c.lifecycle} />
              {r.grupo_control && c.control_group && (
                <span className="rounded bg-stone-200 px-1.5 py-0.5 text-xs text-stone-700">Grupo de control</span>
              )}
            </span>
            <span className="flex flex-wrap items-center gap-3 text-stone-600">
              {c.days_to_replenishment != null && r.condiciones.some((x) => x.campo === "days_to_replenishment") && (
                <span>repone {fecha(c.next_replenishment)}</span>
              )}
              {r.condiciones.some((x) => x.campo === "days_since_consultation") && (
                <span>consulta {fecha(c.last_consultation_at)}</span>
              )}
              <span className="tabular-nums">{euros(c.total_spent)}</span>
              {r.canal !== "caja" && <Permisos email={c.can_email} whatsapp={c.can_whatsapp} />}
            </span>
          </li>
        ))}
        {filas.length === 0 && <li className="px-3 py-6 text-center text-stone-500">Ahora mismo no hay nadie.</li>}
      </ul>
    </div>
  );
}

export default function SegmentoPage(props: PageProps<"/segmentos/[id]">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Calculando…</p>}>
      <Detalle params={props.params} />
    </Suspense>
  );
}
