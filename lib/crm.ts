// Utilidades compartidas del CRM: tipos, etiquetas en castellano y formatos.

export type Etapa = "prospect" | "nueva" | "recurrente" | "inactiva";

export type ResumenClienta = {
  contact_id: number;
  full_name: string | null;
  email_norm: string | null;
  phone_norm: string | null;
  loyalty_card: string | null;
  created_at: string;
  can_email: boolean;
  can_whatsapp: boolean;
  purchases: number;
  consultations: number;
  total_spent: number;
  own_brand_spent: number;
  first_purchase_at: string | null;
  last_purchase_at: string | null;
  first_interaction_at: string | null;
  last_interaction_at: string | null;
  days_since_last: number | null;
  uses_store: boolean;
  uses_web: boolean;
  uses_consultation: boolean;
  next_replenishment: string | null;
  days_to_replenishment: number | null;
  last_consultation_at: string | null;
  days_since_consultation: number | null;
  bought_after_consultation: boolean;
  has_email: boolean;
  store_only: boolean;
  can_contact: boolean;
  control_group: boolean;
  lifecycle: Etapa;
};

export const ETAPAS: Record<Etapa, { nombre: string; explicacion: string; color: string }> = {
  prospect: {
    nombre: "Prospect",
    explicacion: "Tiene ficha (p. ej. vino a una consulta) pero aún no ha comprado.",
    color: "bg-sky-100 text-sky-800",
  },
  nueva: {
    nombre: "Nueva",
    explicacion: "Ha comprado una sola vez.",
    color: "bg-amber-100 text-amber-800",
  },
  recurrente: {
    nombre: "Recurrente",
    explicacion: "Ha comprado dos o más veces.",
    color: "bg-emerald-100 text-emerald-800",
  },
  inactiva: {
    nombre: "Inactiva",
    explicacion: "12 meses o más sin comprar ni venir a consulta.",
    color: "bg-stone-200 text-stone-700",
  },
};

export const METODO_UNION: Record<string, { nombre: string; fiabilidad: string }> = {
  email: { nombre: "Email igual", fiabilidad: "alta" },
  loyalty_card: { nombre: "Tarjeta igual", fiabilidad: "alta" },
  phone_name: { nombre: "Móvil + nombre", fiabilidad: "alta" },
  phone_only: { nombre: "Móvil de una sola ficha", fiabilidad: "media" },
  new_contact: { nombre: "Primera vez: ficha nueva", fiabilidad: "—" },
};

export const CANAL: Record<string, string> = {
  tienda: "Tienda",
  web: "Web",
  consulta: "Consulta",
};

export const FUENTE: Record<string, string> = {
  web_orders: "Pedidos web",
  store_sales: "Ventas en tienda",
  consultations: "Consultas",
};

const ZONA = "Europe/Madrid";

export function fecha(valor: string | null | undefined): string {
  if (!valor) return "—";
  // las fechas sin hora (yyyy-mm-dd) se muestran tal cual, sin cambio de zona
  const d = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00Z`) : new Date(valor);
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: ZONA });
}

export function euros(valor: number | null | undefined): string {
  if (valor == null) return "—";
  return Number(valor).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}

export function movil(valor: string | null | undefined): string {
  if (!valor) return "—";
  return valor.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
}

// Nombre para mostrar. Muchas clientas de tienda no dieron su nombre:
// se identifican por la tarjeta o el móvil.
export function nombreVisible(c: Pick<ResumenClienta, "full_name" | "loyalty_card" | "phone_norm">): string {
  if (c.full_name) return c.full_name;
  if (c.loyalty_card) return `Sin nombre · tarjeta ${c.loyalty_card}`;
  if (c.phone_norm) return `Sin nombre · móvil ${movil(c.phone_norm)}`;
  return "Sin nombre";
}

// Texto de búsqueda igual que en la base de datos: minúsculas y sin tildes.
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[%_\\]/g, "") // comodines de SQL fuera
    .replace(/\s+/g, " ")
    .trim();
}

export function primero(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}
