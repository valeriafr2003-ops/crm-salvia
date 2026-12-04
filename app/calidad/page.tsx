import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { fecha } from "@/lib/crm";

type Metrica = {
  titulo: string;
  valor: number;
  de: number;
  denominador: string;
  detalle: string;
  queHacer: string;
  // true = cuanto más alto, mejor (verde); false = cuanto más alto, peor (naranja)
  altoEsBueno: boolean;
};

function pct(n: number, d: number) {
  return d ? (n / d) * 100 : 0;
}

function Tarjeta({ m }: { m: Metrica }) {
  const p = pct(m.valor, m.de);
  const color = m.altoEsBueno ? "bg-emerald-600" : "bg-amber-500";
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="text-sm font-medium text-stone-600">{m.titulo}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums">{m.valor.toLocaleString("es-ES")}</span>
        <span className="text-sm text-stone-500">
          de {m.de.toLocaleString("es-ES")} {m.denominador} · {p.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %
        </span>
      </div>
      <div className="mt-2 h-2 rounded bg-stone-100" role="img" aria-label={`${Math.round(p)} %`}>
        <div className={`h-2 rounded ${color}`} style={{ width: `${Math.min(100, p)}%` }} />
      </div>
      <p className="mt-2 text-xs text-stone-600">{m.detalle}</p>
      <p className="mt-1 text-xs text-stone-500">
        <b>Qué hacer:</b> {m.queHacer}
      </p>
    </div>
  );
}

async function Panel() {
  await connection(); // siempre con los datos de ahora
  const supabase = getSupabase();

  const contar = async (tabla: string, filtro?: [string, "eq" | "gt" | "no_vacio", string | number | boolean | null]) => {
    let q = supabase.from(tabla).select("*", { count: "exact", head: true });
    if (filtro) {
      const [col, op, v] = filtro;
      q = op === "eq" ? q.eq(col, v as string) : op === "gt" ? q.gt(col, v as number) : q.not(col, "is", null); // no_vacio
    }
    const { count, error } = await q;
    if (error || count == null) throw new Error(error?.message || `No se pudo contar ${tabla}`);
    return count;
  };

  const [activas, conEmail, conPermiso, conPermisoEmail, conPermisoWa, sin24, sinDato, fichasTotales, fusionadas, revision, run, cargas] =
    await Promise.all([
      contar("contact_summary"),
      contar("contact_summary", ["has_email", "eq", true]),
      contar("contact_summary", ["can_contact", "eq", true]),
      contar("contact_summary", ["can_email", "eq", true]),
      contar("contact_summary", ["can_whatsapp", "eq", true]),
      contar("contact_summary", ["days_since_last", "gt", 730]),
      supabase
        .from("contact_summary")
        .select("*", { count: "exact", head: true })
        .is("email_norm", null)
        .is("phone_norm", null)
        .then(({ count, error }) => {
          if (error || count == null) throw new Error(error?.message || "No se pudo contar");
          return count;
        }),
      contar("contact"),
      contar("contact", ["merged_into", "no_vacio", null]),
      contar("review_queue", ["status", "eq", "pending"]),
      supabase.from("resolution_run").select("*").order("run_id", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("import_log").select("source_name, rows_in_file, exact_duplicates_skipped, loaded_at").order("import_id", { ascending: false }),
    ]);

  if (run.error) throw new Error(run.error.message);
  if (cargas.error) throw new Error(cargas.error.message);
  const r = run.data;
  const conteo = (r?.counts_by_pass ?? {}) as Record<string, number>;

  // de cada fuente, solo la última carga
  const ultimaCarga = new Map<string, { rows_in_file: number; exact_duplicates_skipped: number; loaded_at: string }>();
  for (const c of cargas.data ?? []) if (!ultimaCarga.has(c.source_name)) ultimaCarga.set(c.source_name, c);
  const duplicadosExactos = [...ultimaCarga.values()].reduce((s, c) => s + c.exact_duplicates_skipped, 0);
  const filasEnArchivos = [...ultimaCarga.values()].reduce((s, c) => s + c.rows_in_file, 0);
  const sinCanal = activas - conPermiso;

  const metricas: Metrica[] = [
    {
      titulo: "1. Email utilizable",
      valor: conEmail,
      de: activas,
      denominador: "fichas activas",
      detalle:
        "Fichas con un email válido (limpio y, si tenía un error seguro como «@@», corregido). Las ventas en tienda no recogen email: es el gran hueco.",
      queHacer: "acción «Conseguir el email en caja».",
      altoEsBueno: true,
    },
    {
      titulo: "2. Con permiso para escribirle",
      valor: conPermiso,
      de: activas,
      denominador: "fichas activas",
      detalle: `Permiso y dato a la vez: ${conPermisoEmail} por email y ${conPermisoWa} por WhatsApp (algunas tienen los dos).`,
      queHacer: "pedir el permiso en la web y en las consultas, explicando para qué se usará.",
      altoEsBueno: true,
    },
    {
      titulo: "3. Duplicados fusionados",
      valor: fusionadas,
      de: fichasTotales,
      denominador: "fichas creadas",
      detalle: `Fichas que resultaron ser la misma persona y se unieron a la más antigua (con motivo y fecha). Además, ${duplicadosExactos} filas repetidas idénticas se descartaron al cargar${filasEnArchivos ? ` (de ${filasEnArchivos.toLocaleString("es-ES")} filas en los archivos)` : ""}, y ${revision} dudas esperan revisión.`,
      queHacer: "revisar la cola de dudas; cada una puede ser una clienta duplicada.",
      altoEsBueno: false,
    },
    {
      titulo: "4. Filas sin asignar a nadie",
      valor: r?.unresolved_rows ?? 0,
      de: r?.source_rows ?? 0,
      denominador: "filas de origen",
      detalle: `${conteo.anonimas ?? 0} son ventas anónimas (sin tarjeta ni móvil) y ${conteo.telefono_compartido_sin_nombre ?? 0} tienen un móvil que comparten varias fichas. Cuentan en ventas, pero no en ninguna clienta.`,
      queHacer: "pedir la tarjeta en cada venta de caja.",
      altoEsBueno: false,
    },
    {
      titulo: "5. Sin ninguna interacción en 24 meses",
      valor: sin24,
      de: activas,
      denominador: "fichas activas",
      detalle:
        "Ni compras ni consultas en dos años. Se conservan por ahora, pero son candidatas a revisar o anonimizar (no guardar datos personales más tiempo del necesario).",
      queHacer: "definir un plazo de conservación y anonimizar al cumplirlo.",
      altoEsBueno: false,
    },
    {
      titulo: "6. No se le puede escribir por ningún canal",
      valor: sinCanal,
      de: activas,
      denominador: "fichas activas",
      detalle: `Sin permiso, o con permiso pero sin el dato. De ellas, ${sinDato} no tienen ni email ni móvil: solo las reconocemos por la tarjeta.`,
      queHacer: "la caja es el único canal con ellas: aviso en el TPV y tarjeta de puntos.",
      altoEsBueno: false,
    },
  ];

  return (
    <>
      {r && (
        <p className="mb-4 text-sm text-stone-600">
          Datos de la última unificación ({fecha(r.ran_at)}) y de las fichas tal como están ahora.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {metricas.map((m) => (
          <Tarjeta key={m.titulo} m={m} />
        ))}
      </div>
    </>
  );
}

export default function CalidadPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Calidad del dato</h1>
      <p className="mt-1 mb-4 text-sm text-stone-500">
        Seis números para saber cuánto podemos fiarnos de los datos y qué falta. Cada uno indica sobre qué total se calcula.
      </p>
      <Suspense fallback={<p className="text-stone-500">Calculando…</p>}>
        <Panel />
      </Suspense>
    </div>
  );
}
