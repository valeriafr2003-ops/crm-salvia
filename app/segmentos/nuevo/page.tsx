import { Suspense } from "react";
import Link from "next/link";
import { CANALES, contarSegmento, describir, leerCriterios, reglasDesdeCriterios, type Criterios } from "@/lib/segmentos";
import { FormularioAuto } from "@/components/formulario-auto";
import { guardarSegmento } from "./acciones";

const campo = "rounded border border-stone-300 bg-white px-2 py-1.5 text-sm w-full";

function Num({ name, valor, placeholder }: { name: keyof Criterios; valor: string; placeholder?: string }) {
  return <input type="number" min={0} name={name} defaultValue={valor} placeholder={placeholder} className={campo} />;
}

async function Constructor({ searchParams }: Pick<PageProps<"/segmentos/nuevo">, "searchParams">) {
  const sp = await searchParams;
  const c = leerCriterios(sp);
  const reglas = reglasDesdeCriterios(c);
  const error = typeof sp.error === "string" ? sp.error : "";
  const total = reglas.condiciones.length ? await contarSegmento(reglas) : null;

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_320px]">
      <FormularioAuto action="/segmentos/nuevo" className="space-y-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <div>
          <label className="font-medium">Canal</label>
          <select name="canal" defaultValue={c.canal} className={campo}>
            <option value="email_o_whatsapp">Email o WhatsApp</option>
            <option value="email">Solo email</option>
            <option value="whatsapp">Solo WhatsApp</option>
          </select>
          <p className="mt-1 text-xs text-stone-500">
            El permiso no se puede quitar: solo entran clientas que dieron permiso para ese canal.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="font-medium">Etapa</label>
            <select name="etapa" defaultValue={c.etapa} className={campo}>
              <option value="">Cualquiera</option>
              <option value="prospect">Prospect</option>
              <option value="nueva">Nueva</option>
              <option value="recurrente">Recurrente</option>
              <option value="inactiva">Inactiva</option>
            </select>
          </div>
          <div>
            <label className="font-medium">Gasto total mínimo (€)</label>
            <Num name="gasto_min" valor={c.gasto_min} placeholder="p. ej. 200" />
          </div>
          <div>
            <label className="font-medium">Número de compras</label>
            <div className="flex gap-2">
              <Num name="compras_min" valor={c.compras_min} placeholder="desde" />
              <Num name="compras_max" valor={c.compras_max} placeholder="hasta" />
            </div>
          </div>
          <div>
            <label className="font-medium">Días sin venir</label>
            <div className="flex gap-2">
              <Num name="dias_sin_venir_min" valor={c.dias_sin_venir_min} placeholder="desde" />
              <Num name="dias_sin_venir_max" valor={c.dias_sin_venir_max} placeholder="hasta" />
            </div>
          </div>
          <div>
            <label className="font-medium">Se le acaba un producto en los próximos… días</label>
            <Num name="reposicion_dias" valor={c.reposicion_dias} placeholder="p. ej. 7" />
          </div>
          <div>
            <label className="font-medium">Compra Salvia Botanics</label>
            <select name="marca_propia" defaultValue={c.marca_propia} className={campo}>
              <option value="">Indiferente</option>
              <option value="si">Sí</option>
              <option value="no">No</option>
            </select>
          </div>
          <div>
            <label className="font-medium">Solo compra en tienda</label>
            <select name="solo_tienda" defaultValue={c.solo_tienda} className={campo}>
              <option value="">Indiferente</option>
              <option value="si">Sí</option>
              <option value="no">No</option>
            </select>
          </div>
        </div>
        <noscript>
          <button className="rounded bg-stone-700 px-3 py-1.5 text-white">Calcular</button>
        </noscript>
      </FormularioAuto>

      <div className="space-y-3">
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4">
          <div className="text-xs text-stone-600">Clientas que cumplen ahora mismo</div>
          <div className="text-4xl font-semibold tabular-nums">{total ?? "—"}</div>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-stone-600">
            {reglas.condiciones.length === 0 ? <li>Elige al menos un criterio.</li> : describir(reglas).map((f) => <li key={f}>{f}</li>)}
          </ul>
          <p className="mt-2 text-xs text-stone-500">Canal: {CANALES[reglas.canal]}</p>
        </div>

        <form action={guardarSegmento} className="space-y-2 rounded-lg border border-stone-200 bg-white p-4 text-sm">
          {(Object.keys(c) as (keyof Criterios)[]).map((k) => (
            <input key={k} type="hidden" name={k} value={c[k]} />
          ))}
          <label className="font-medium">Nombre del segmento</label>
          <input name="nombre" required maxLength={80} className={campo} placeholder="p. ej. Mejores clientas sin marca propia" />
          <label className="font-medium">Para qué sirve (mensaje)</label>
          <textarea name="descripcion" maxLength={300} rows={2} className={campo} />
          {error && <p className="text-xs text-red-700">{error}</p>}
          <button
            disabled={reglas.condiciones.length === 0}
            className="w-full rounded bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            Guardar segmento
          </button>
          <p className="text-xs text-stone-500">Se guarda la regla, no la lista: al abrirlo otro día, el número se recalcula.</p>
        </form>
      </div>
    </div>
  );
}

export default function NuevoSegmentoPage(props: PageProps<"/segmentos/nuevo">) {
  return (
    <div>
      <Link href="/segmentos" className="text-sm text-emerald-800 hover:underline">
        ← Segmentos
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Nuevo segmento</h1>
      <p className="mt-1 mb-4 text-sm text-stone-500">Elige los criterios: el número de clientas se actualiza al momento.</p>
      <Suspense fallback={<p className="text-stone-500">Cargando…</p>}>
        <Constructor searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
