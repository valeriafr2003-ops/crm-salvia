import { Suspense } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import {
  ETAPAS,
  euros,
  fecha,
  nombreVisible,
  normalizarBusqueda,
  primero,
  type Etapa,
  type ResumenClienta,
} from "@/lib/crm";
import { Canales, InsigniaEtapa, Permisos } from "@/components/insignias";

const POR_PAGINA = 25;

const ORDENES = {
  valor: { texto: "Más gasto", columna: "total_spent", asc: false },
  reciente: { texto: "Última visita", columna: "last_interaction_at", asc: false },
  reposicion: { texto: "Próxima reposición", columna: "next_replenishment", asc: true },
  nombre: { texto: "Nombre", columna: "full_name", asc: true },
} as const;
type Orden = keyof typeof ORDENES;

type Filtros = { q: string; etapa: Etapa | ""; orden: Orden; pagina: number };

function leerFiltros(sp: Record<string, string | string[] | undefined>): Filtros {
  const etapa = primero(sp.etapa) ?? "";
  const orden = primero(sp.orden) ?? "valor";
  const pagina = Number(primero(sp.pagina) ?? "1");
  return {
    q: (primero(sp.q) ?? "").slice(0, 80),
    etapa: etapa in ETAPAS ? (etapa as Etapa) : "",
    orden: orden in ORDENES ? (orden as Orden) : "valor",
    pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}

function enlace(f: Filtros, cambios: Partial<Filtros>) {
  const n = { ...f, ...cambios };
  const p = new URLSearchParams();
  if (n.q) p.set("q", n.q);
  if (n.etapa) p.set("etapa", n.etapa);
  if (n.orden !== "valor") p.set("orden", n.orden);
  if (n.pagina > 1) p.set("pagina", String(n.pagina));
  const s = p.toString();
  return s ? `/clientas?${s}` : "/clientas";
}

async function Lista({ searchParams }: Pick<PageProps<"/clientas">, "searchParams">) {
  const f = leerFiltros(await searchParams);
  const supabase = getSupabase();

  let consulta = supabase.from("contact_summary").select("*", { count: "exact" });

  if (f.q) {
    // un móvil escrito con espacios ("612 345 678") se busca sin ellos
    let texto = normalizarBusqueda(f.q);
    if (/^[\d\s+]+$/.test(texto)) texto = texto.replace(/\D/g, "").replace(/^34(?=\d{9}$)/, "");
    if (texto) consulta = consulta.ilike("search_text", `%${texto}%`);
  }
  if (f.etapa) consulta = consulta.eq("lifecycle", f.etapa);

  const o = ORDENES[f.orden];
  consulta = consulta
    .order(o.columna, { ascending: o.asc, nullsFirst: false })
    .order("contact_id", { ascending: true })
    .range((f.pagina - 1) * POR_PAGINA, f.pagina * POR_PAGINA - 1);

  const { data, count, error } = await consulta;
  if (error) throw new Error(error.message);
  const filas = (data ?? []) as ResumenClienta[];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const hoy = new Date().toISOString().slice(0, 10);

  return (
    <>
      <p className="mb-3 text-sm text-stone-600">
        {total} {total === 1 ? "clienta" : "clientas"}
        {f.etapa && ` en etapa «${ETAPAS[f.etapa].nombre}»`}
        {f.q && ` que coinciden con «${f.q}»`}
      </p>

      {/* Tabla en ordenador */}
      <div className="hidden overflow-x-auto rounded-lg border border-stone-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead className="bg-stone-100 text-left text-xs text-stone-600">
            <tr>
              <th className="px-3 py-2">Clienta</th>
              <th className="px-3 py-2">Etapa</th>
              <th className="px-3 py-2">Canales</th>
              <th className="px-3 py-2 text-right">Gasto total</th>
              <th className="px-3 py-2 text-right">Compras</th>
              <th className="px-3 py-2">Última visita</th>
              <th className="px-3 py-2">Reposición</th>
              <th className="px-3 py-2">Se le puede escribir</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.contact_id} className="border-t border-stone-100 hover:bg-emerald-50/40">
                <td className="px-3 py-2">
                  <Link href={`/clientas/${c.contact_id}`} className="font-medium text-emerald-800 hover:underline">
                    {nombreVisible(c)}
                  </Link>
                  {c.own_brand_spent > 0 && (
                    <span title="Compra la marca propia Salvia Botanics" className="ml-1">
                      🌿
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <InsigniaEtapa etapa={c.lifecycle} />
                </td>
                <td className="px-3 py-2">
                  <Canales tienda={c.uses_store} web={c.uses_web} consulta={c.uses_consultation} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{euros(c.total_spent)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.purchases}</td>
                <td className="px-3 py-2 tabular-nums">{fecha(c.last_interaction_at)}</td>
                <td className={`px-3 py-2 tabular-nums ${c.next_replenishment && c.next_replenishment < hoy ? "text-amber-700" : ""}`}>
                  {fecha(c.next_replenishment)}
                </td>
                <td className="px-3 py-2">
                  <Permisos email={c.can_email} whatsapp={c.can_whatsapp} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tarjetas en el móvil */}
      <ul className="space-y-2 md:hidden">
        {filas.map((c) => (
          <li key={c.contact_id}>
            <Link
              href={`/clientas/${c.contact_id}`}
              className="block rounded-lg border border-stone-200 bg-white p-3 active:bg-emerald-50"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-emerald-800">
                  {nombreVisible(c)}
                  {c.own_brand_spent > 0 && " 🌿"}
                </span>
                <InsigniaEtapa etapa={c.lifecycle} />
              </div>
              <div className="mt-1 text-sm text-stone-600">
                {euros(c.total_spent)} · {c.purchases} compras · última {fecha(c.last_interaction_at)}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <Canales tienda={c.uses_store} web={c.uses_web} consulta={c.uses_consultation} />
                <Permisos email={c.can_email} whatsapp={c.can_whatsapp} />
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {filas.length === 0 && <p className="py-8 text-center text-stone-500">No hay clientas con estos filtros.</p>}

      <nav className="mt-4 flex items-center justify-between text-sm">
        {f.pagina > 1 ? (
          <Link href={enlace(f, { pagina: f.pagina - 1 })} className="rounded border border-stone-300 bg-white px-3 py-1.5">
            ← Anterior
          </Link>
        ) : (
          <span />
        )}
        <span className="text-stone-500">
          Página {Math.min(f.pagina, paginas)} de {paginas}
        </span>
        {f.pagina < paginas ? (
          <Link href={enlace(f, { pagina: f.pagina + 1 })} className="rounded border border-stone-300 bg-white px-3 py-1.5">
            Siguiente →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </>
  );
}

async function Buscador({ searchParams }: Pick<PageProps<"/clientas">, "searchParams">) {
  const f = leerFiltros(await searchParams);
  return (
    <form action="/clientas" className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
      <input
        name="q"
        defaultValue={f.q}
        placeholder="Buscar por nombre, email, móvil o tarjeta"
        className="rounded border border-stone-300 bg-white px-3 py-2 text-sm"
      />
      <select name="etapa" defaultValue={f.etapa} className="rounded border border-stone-300 bg-white px-2 py-2 text-sm">
        <option value="">Todas las etapas</option>
        {(Object.keys(ETAPAS) as Etapa[]).map((e) => (
          <option key={e} value={e}>
            {ETAPAS[e].nombre}
          </option>
        ))}
      </select>
      <select name="orden" defaultValue={f.orden} className="rounded border border-stone-300 bg-white px-2 py-2 text-sm">
        {(Object.keys(ORDENES) as Orden[]).map((o) => (
          <option key={o} value={o}>
            Ordenar: {ORDENES[o].texto}
          </option>
        ))}
      </select>
      <button className="rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">
        Buscar
      </button>
    </form>
  );
}

export default function ClientasPage(props: PageProps<"/clientas">) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Clientas</h1>
      <p className="mt-1 mb-4 text-sm text-stone-500">
        Una fila por persona. 🌿 = compra la marca propia Salvia Botanics. Reposición en naranja = ya se le habrá acabado.
        «Se le puede escribir» exige permiso y dato.
      </p>
      <Suspense fallback={<div className="mb-4 h-10" />}>
        <Buscador searchParams={props.searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-stone-500">Cargando clientas…</p>}>
        <Lista searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
