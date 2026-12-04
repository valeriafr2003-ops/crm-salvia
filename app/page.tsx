import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "../lib/supabase";

// Tablas del modelo de datos (supabase/schema.sql)
const TABLAS = [
  "contact",
  "source_web_orders",
  "source_store_sales",
  "source_consultations",
  "contact_source_link",
  "interaction",
  "product_catalog",
  "review_queue",
  "segment",
];

async function RecuentoTablas() {
  await connection(); // lee la base de datos en cada visita, sin caché
  const supabase = getSupabase();

  const filas = await Promise.all(
    TABLAS.map(async (tabla) => {
      const { count, error } = await supabase
        .from(tabla)
        .select("*", { count: "exact", head: true });
      return { tabla, count: count ?? 0, error: error?.message };
    })
  );

  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-b text-left">
          <th className="py-2">Tabla</th>
          <th className="py-2 text-right">Filas</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.tabla} className="border-b">
            <td className="py-2 font-mono">{f.tabla}</td>
            <td className="py-2 text-right">
              {f.error ? (
                <span className="text-red-600">Error: {f.error}</span>
              ) : (
                f.count
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-10">
      <h1 className="text-2xl font-semibold">CRM Parafarmacia Salvia</h1>
      <p className="mt-1 mb-6 text-gray-500">
        Prueba de conexión con la base de datos. Todos los datos son ficticios.
      </p>
      <Suspense fallback={<p>Cargando…</p>}>
        <RecuentoTablas />
      </Suspense>
    </main>
  );
}