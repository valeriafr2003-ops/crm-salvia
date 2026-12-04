import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { ETAPAS, fecha, type Etapa } from "@/lib/crm";
import { Dato } from "@/components/insignias";

const ORDEN_ETAPAS: Etapa[] = ["prospect", "nueva", "recurrente", "inactiva"];

async function Resumen() {
  await connection(); // datos en vivo en cada visita, sin caché
  const supabase = getSupabase();

  // cuenta fichas de la vista; opcionalmente con una condición columna = valor o columna > 0
  const contar = async (columna?: string, valor?: string | boolean, mayorQueCero = false) => {
    let q = supabase.from("contact_summary").select("contact_id", { count: "exact", head: true });
    if (columna) q = mayorQueCero ? q.gt(columna, 0) : q.eq(columna, valor as string | boolean);
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    return count ?? 0;
  };

  const [total, porEtapa, conEmail, conWhatsapp, marcaPropia, ultimaEjecucion] = await Promise.all([
    contar(),
    Promise.all(ORDEN_ETAPAS.map(async (e) => [e, await contar("lifecycle", e)] as const)),
    contar("can_email", true),
    contar("can_whatsapp", true),
    contar("own_brand_spent", undefined, true),
    supabase
      .from("resolution_run")
      .select("ran_at, source_rows, contacts_active, contacts_merged, review_rows, unresolved_rows")
      .order("run_id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const run = ultimaEjecucion.data;
  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)} % de ${total}` : "");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 font-semibold">Clientas por etapa</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {porEtapa.map(([etapa, n]) => (
            <Link key={etapa} href={`/clientas?etapa=${etapa}`} className="block hover:opacity-80">
              <Dato titulo={ETAPAS[etapa].nombre} valor={n} nota={ETAPAS[etapa].explicacion} />
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">A quién podemos escribir</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Dato titulo="Fichas activas" valor={total} nota="una por persona, tras unir los tres canales" />
          <Dato titulo="Con permiso de email" valor={conEmail} nota={pct(conEmail)} />
          <Dato titulo="Con permiso de WhatsApp" valor={conWhatsapp} nota={pct(conWhatsapp)} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Marca propia</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Dato titulo="Han comprado Salvia Botanics" valor={marcaPropia} nota={pct(marcaPropia)} />
        </div>
      </section>

      {run && (
        <section className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Última unificación de datos</h2>
          <p className="text-stone-600">
            {fecha(run.ran_at)}: {run.source_rows} filas de origen → {run.contacts_active} fichas activas,{" "}
            {run.contacts_merged} fusiones, {run.review_rows} dudas en revisión y {run.unresolved_rows} filas sin
            asignar (sobre todo ventas anónimas).{" "}
            <Link href="/regla" className="text-emerald-800 underline">
              Ver cómo se decide quién es quién
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}

export default function Home() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Resumen</h1>
      <p className="mt-1 mb-6 text-sm text-stone-500">
        Tienda física, web y consultas unidas en una ficha por clienta. Datos ficticios.
      </p>
      <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
        <Resumen />
      </Suspense>
    </div>
  );
}
