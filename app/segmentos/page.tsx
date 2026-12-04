import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { CANALES, contarSegmento, describir, type Segmento } from "@/lib/segmentos";

async function ListaSegmentos() {
  await connection(); // recuentos en vivo
  const { data, error } = await getSupabase()
    .from("segment")
    .select("segment_id, name, description, rules")
    .order("segment_id");
  if (error) throw new Error(error.message);
  const segmentos = (data ?? []) as Segmento[];

  const conRecuento = await Promise.all(
    segmentos.map(async (s) => ({
      s,
      total: await contarSegmento(s.rules),
      control: s.rules.grupo_control ? await contarSegmento(s.rules, "control") : 0,
    })),
  );

  if (segmentos.length === 0) {
    return <p className="text-stone-500">No hay segmentos. Ejecuta supabase/segments.sql en Supabase.</p>;
  }

  return (
    <div className="space-y-3">
      {conRecuento.map(({ s, total, control }) => (
        <Link
          key={s.segment_id}
          href={`/segmentos/${s.segment_id}`}
          className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-emerald-400"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span
                className={`mr-2 rounded px-1.5 py-0.5 text-xs ${
                  s.rules.tipo === "accion" ? "bg-amber-100 text-amber-800" : "bg-violet-100 text-violet-800"
                }`}
              >
                {s.rules.tipo === "accion" ? "Acción automática" : "Segmento"}
              </span>
              <span className="font-semibold">{s.name}</span>
            </div>
            <div className="ml-auto text-right">
              <div className="text-2xl font-semibold tabular-nums">{total}</div>
              <div className="text-xs text-stone-500">
                {s.rules.grupo_control ? `${total - control} reciben la acción · ${control} control` : "clientas ahora mismo"}
              </div>
            </div>
          </div>
          <p className="mt-2 text-sm text-stone-600">{s.description}</p>
          <p className="mt-2 text-xs text-stone-500">
            Regla: {describir(s.rules).join(" · ")} · Canal: {CANALES[s.rules.canal]}
          </p>
        </Link>
      ))}
    </div>
  );
}

export default function SegmentosPage() {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Segmentos</h1>
        <Link
          href="/segmentos/nuevo"
          className="rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
        >
          + Nuevo segmento
        </Link>
      </div>
      <p className="mt-1 mb-6 text-sm text-stone-500">
        Se guarda la regla, no la lista: el recuento se calcula al abrir la página y siempre está al día. En los segmentos
        de email o WhatsApp solo entran clientas con permiso.
      </p>
      <Suspense fallback={<p className="text-stone-500">Calculando segmentos…</p>}>
        <ListaSegmentos />
      </Suspense>
    </div>
  );
}
