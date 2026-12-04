import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { fecha } from "@/lib/crm";

// La regla de identidad, en lenguaje sencillo y con lo que pasó en la última ejecución.
const PASADAS = [
  {
    n: "1",
    regla: "Mismo email",
    accion: "Se une",
    fiabilidad: "Alta",
    clave: "email",
    porque: "Un email es personal. Se compara ya limpio: minúsculas, sin espacios y corrigiendo solo errores seguros (p. ej. «@@»).",
  },
  {
    n: "2",
    regla: "Misma tarjeta de puntos",
    accion: "Se une",
    fiabilidad: "Alta",
    clave: "loyalty_card",
    porque: "La tarjeta se da a una persona al registrarse en la farmacia.",
  },
  {
    n: "3",
    regla: "Mismo móvil y mismo nombre completo",
    accion: "Se une",
    fiabilidad: "Alta",
    clave: "phone_name",
    porque: "Dos datos que coinciden a la vez. El nombre se compara sin tildes ni mayúsculas.",
  },
  {
    n: "3b",
    regla: "Mismo móvil, y la única ficha con ese móvil no tiene nombre (viene de la tienda)",
    accion: "Se une",
    fiabilidad: "Media",
    clave: "phone_only",
    porque: "No hay ningún nombre que lo contradiga. Evita duplicar a la clienta que primero compró en tienda y luego en la web.",
  },
  {
    n: "4",
    regla: "Mismo móvil pero el nombre no confirma (distinto o incompleto)",
    accion: "NO se une: ficha nueva + revisión",
    fiabilidad: "—",
    clave: "revision_movil",
    porque: "Un móvil no identifica a una persona: madre e hija suelen dar el mismo. Unir mal mezcla historiales.",
  },
  {
    n: "5",
    regla: "Solo coincide el nombre",
    accion: "NO se une: ficha nueva + revisión",
    fiabilidad: "—",
    clave: "revision_nombre",
    porque: "Hay muchas «María García». El nombre solo no basta.",
  },
  {
    n: "6",
    regla: "No coincide nada",
    accion: "Ficha nueva",
    fiabilidad: "—",
    clave: "nuevas",
    porque: "Es una persona que el CRM aún no conocía.",
  },
  {
    n: "—",
    regla: "Venta en tienda sin nombre con un móvil que comparten varias fichas",
    accion: "Sin asignar + revisión",
    fiabilidad: "—",
    clave: "telefono_compartido_sin_nombre",
    porque: "No se puede saber de cuál de ellas es.",
  },
  {
    n: "—",
    regla: "Venta sin ningún dato (sin tarjeta ni móvil)",
    accion: "Sin asignar",
    fiabilidad: "—",
    clave: "anonimas",
    porque: "Cuenta en ventas, pero no es de nadie. Por eso interesa pedir la tarjeta o el email en caja.",
  },
];

async function UltimaEjecucion() {
  await connection();
  const { data, error } = await getSupabase()
    .from("resolution_run")
    .select("*")
    .order("run_id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return <p className="text-sm text-stone-500">Aún no se ha ejecutado la resolución.</p>;

  const c = data.counts_by_pass as Record<string, number>;
  const filas: Record<string, number> = {
    ...c,
    nuevas: (c.new_contact ?? 0) - (c.revision_movil ?? 0) - (c.revision_nombre ?? 0),
  };

  return (
    <>
      <p className="mb-3 text-sm text-stone-600">
        Última ejecución: {fecha(data.ran_at)} · {data.source_rows} filas de origen → {data.contacts_active} fichas activas,{" "}
        {data.contacts_merged} fusiones, {data.review_rows} dudas en revisión, {data.unresolved_rows} filas sin asignar.
      </p>
      {/* Tabla en ordenador */}
      <div className="hidden overflow-x-auto rounded-lg border border-stone-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead className="bg-stone-100 text-left text-xs text-stone-600">
            <tr>
              <th className="px-3 py-2">Paso</th>
              <th className="px-3 py-2">Si…</th>
              <th className="px-3 py-2">Entonces</th>
              <th className="px-3 py-2">Fiabilidad</th>
              <th className="px-3 py-2 text-right">Filas</th>
            </tr>
          </thead>
          <tbody>
            {PASADAS.map((p) => (
              <tr key={p.clave} className="border-t border-stone-100 align-top">
                <td className="px-3 py-2 font-mono">{p.n}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{p.regla}</div>
                  <div className="text-xs text-stone-500">{p.porque}</div>
                </td>
                <td className="px-3 py-2">{p.accion}</td>
                <td className="px-3 py-2">{p.fiabilidad}</td>
                <td className="px-3 py-2 text-right tabular-nums">{filas[p.clave] ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tarjetas en el móvil */}
      <ol className="space-y-2 md:hidden">
        {PASADAS.map((p) => (
          <li key={p.clave} className="rounded-lg border border-stone-200 bg-white p-3 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">
                <span className="mr-1 font-mono text-stone-500">{p.n}</span> {p.regla}
              </span>
              <span className="shrink-0 tabular-nums text-stone-600">{filas[p.clave] ?? "—"} filas</span>
            </div>
            <div className="mt-1">
              → {p.accion}
              {p.fiabilidad !== "—" && <span className="text-stone-500"> · fiabilidad {p.fiabilidad.toLowerCase()}</span>}
            </div>
            <div className="mt-1 text-xs text-stone-500">{p.porque}</div>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function ReglaPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Regla de identidad</h1>
        <p className="mt-1 text-sm text-stone-500">Cómo decide el CRM si dos registros son la misma persona.</p>
      </div>

      <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm leading-relaxed">
        <p className="font-semibold">La regla en una frase</p>
        <p className="mt-1">
          Dos registros son la misma clienta si comparten <b>email</b> o <b>tarjeta de puntos</b>, o si comparten{" "}
          <b>móvil y nombre completo</b>. Si coincide el móvil pero el nombre no lo confirma, o solo coincide el nombre,{" "}
          <b>no se unen</b>: se crea una ficha aparte y la duda pasa a revisión. Ante la duda, preferimos dos fichas de la misma persona antes que una ficha con
          dos personas mezcladas.
        </p>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Cómo se aplica, paso a paso</h2>
        <p className="mb-3 text-sm text-stone-600">
          Las filas de la tienda, la web y las consultas se leen por orden de fecha. Cada fila pasa por estos pasos y se
          queda en el primero que cumple.
        </p>
        <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
          <UltimaEjecucion />
        </Suspense>
      </section>

      <section className="space-y-2 text-sm text-stone-700">
        <h2 className="font-semibold text-stone-900">Garantías</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Los datos originales nunca se modifican: la limpieza y las uniones se calculan aparte.</li>
          <li>
            Cada fila guarda por qué regla se unió a su ficha (se ve en el historial de cada clienta), así que cualquier
            unión se puede revisar y deshacer.
          </li>
          <li>
            Si un registro trae un email de una ficha y una tarjeta de otra, las dos fichas se fusionan: sobrevive la más
            antigua y la otra queda apuntando a ella, con el motivo y la fecha.
          </li>
          <li>El número de ficha (ID del CRM) no cambia aunque la persona cambie de email o de móvil.</li>
        </ul>
      </section>
    </div>
  );
}
