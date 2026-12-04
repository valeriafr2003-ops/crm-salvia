import { ETAPAS, type Etapa } from "@/lib/crm";

export function InsigniaEtapa({ etapa }: { etapa: Etapa }) {
  const e = ETAPAS[etapa];
  return (
    <span title={e.explicacion} className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${e.color}`}>
      {e.nombre}
    </span>
  );
}

// Si se le puede escribir: hace falta el permiso Y el dato (email o móvil).
export function Permisos({ email, whatsapp }: { email: boolean; whatsapp: boolean }) {
  if (!email && !whatsapp) {
    return <span className="text-xs text-stone-400">Sin permiso</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {email && <span className="rounded bg-violet-100 px-1.5 py-0.5 text-xs text-violet-800">Email</span>}
      {whatsapp && <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">WhatsApp</span>}
    </span>
  );
}

export function Canales({ tienda, web, consulta }: { tienda: boolean; web: boolean; consulta: boolean }) {
  const lista = [tienda && "Tienda", web && "Web", consulta && "Consulta"].filter(Boolean) as string[];
  return <span className="text-xs text-stone-600">{lista.join(" · ") || "—"}</span>;
}

export function Dato({ titulo, valor, nota }: { titulo: string; valor: React.ReactNode; nota?: string }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-3">
      <div className="text-xs text-stone-500">{titulo}</div>
      <div className="mt-1 text-lg font-semibold">{valor}</div>
      {nota && <div className="mt-0.5 text-xs text-stone-500">{nota}</div>}
    </div>
  );
}
