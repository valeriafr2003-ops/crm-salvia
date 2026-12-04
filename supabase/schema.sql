-- =========================================================
-- CRM Parafarmacia Salvia · Modelo de datos
-- Todos los datos son ficticios.
-- =========================================================

-- ---------- 1. FUENTES EN BRUTO (tal cual llegan, nunca se modifican) ----------

-- Pedidos de la tienda online. Reconoce a la persona por el email.
create table source_web_orders (
  order_id         text primary key,
  email            text,
  full_name        text,
  phone            text,
  loyalty_card     text,      -- opcional: tarjeta de puntos indicada al pagar
  is_guest         text,      -- compra sin registro ("true"/"false" tal cual llega)
  is_gift          text,      -- casilla "es para regalo"
  ordered_at       text,      -- fecha tal cual llega (formato del sistema web)
  product          text,
  brand            text,
  amount_eur       numeric,
  consent_email    text       -- casilla de consentimiento marcada al comprar
);

-- Ventas en tienda física (TPV). Sin email ni nombre.
create table source_store_sales (
  ticket_id        text primary key,
  loyalty_card     text,      -- vacío si compró sin tarjeta
  phone            text,
  sold_at          text,      -- fecha tal cual llega (formato del TPV)
  product          text,
  brand            text,
  amount_eur       numeric,
  is_gift          text
);

-- Consultas (piel, cabello, solar, bebé, nutrición). Sin email.
-- Nunca se guardan diagnósticos ni datos de salud (RGPD).
create table source_consultations (
  booking_id            text primary key,
  full_name             text,
  phone                 text,
  booked_at             text,
  consultation_type     text,
  recommended_products  text,
  consent_whatsapp      text
);

-- ---------- 2. CATÁLOGO (capa propia del negocio) ----------

create table product_catalog (
  product          text primary key,
  category         text not null,      -- facial, solar, cabello, bebé, nutrición...
  brand            text not null,
  is_own_brand     boolean not null default false,
  duration_days    integer              -- días que dura el producto (para reposición)
);

-- ---------- 3. LA PERSONA ----------

create table contact (
  contact_id         bigserial primary key,   -- identificador propio del CRM, nunca cambia
  email_norm         text,                    -- email normalizado (para encontrar, no para identificar)
  phone_norm         text,                    -- móvil normalizado
  loyalty_card       text,
  full_name          text,                    -- nombre para mostrar
  name_norm          text,                    -- nombre sin tildes ni mayúsculas, para comparar
  consent_email      boolean not null default false,
  consent_email_date date,
  consent_whatsapp   boolean not null default false,
  consent_whatsapp_date date,
  merged_into        bigint references contact(contact_id),  -- si se fusionó, apunta al superviviente
  created_at         timestamptz not null default now()
);

-- Entre contactos activos, un email o una tarjeta solo puede pertenecer a una persona.
-- El móvil NO es único: las familias lo comparten.
create unique index contact_email_unique on contact(email_norm)
  where merged_into is null and email_norm is not null;
create unique index contact_card_unique on contact(loyalty_card)
  where merged_into is null and loyalty_card is not null;

-- ---------- 4. TABLA DE ENLACES (la decisión, registrada) ----------

create table contact_source_link (
  link_id         bigserial primary key,
  contact_id      bigint not null references contact(contact_id),
  source_name     text not null check (source_name in ('web_orders','store_sales','consultations')),
  source_row_id   text not null,
  match_method    text not null,     -- email, loyalty_card, phone_name, phone_flagged, new_contact
  match_score     numeric,
  linked_at       timestamptz not null default now(),
  unique (source_name, source_row_id)  -- una fila de fuente va como máximo a un contacto
);

-- ---------- 5. LO QUE PASA (interacciones) ----------

create table interaction (
  interaction_id  bigserial primary key,
  contact_id      bigint not null references contact(contact_id),
  occurred_at     timestamptz not null,
  type            text not null check (type in ('web_purchase','store_purchase','consultation')),
  product         text,
  amount_eur      numeric,
  is_gift         boolean not null default false,
  channel         text not null,      -- web, tienda, consulta
  source_name     text not null,
  source_row_id   text not null,
  unique (source_name, source_row_id)
);

-- ---------- 6. COLA DE REVISIÓN (dudas que NO se unen solas) ----------

create table review_queue (
  review_id             bigserial primary key,
  source_name           text not null,
  source_row_id         text not null,
  candidate_contact_id  bigint references contact(contact_id),
  reason                text not null,
  status                text not null default 'pending' check (status in ('pending','merged','rejected')),
  created_at            timestamptz not null default now(),
  unique (source_name, source_row_id, candidate_contact_id)
);

-- ---------- 7. SEGMENTOS (se guarda la regla, no la lista) ----------

create table segment (
  segment_id   bigserial primary key,
  name         text not null,
  description  text,
  rules        jsonb not null,
  created_at   timestamptz not null default now()
);


-- ---------- 8. SEGURIDAD ----------
-- RLS activado en todas las tablas y sin políticas públicas:
-- nadie puede leer ni escribir desde el navegador con la clave pública.
-- La web accede solo desde el servidor con la clave privada (service role).
alter table source_web_orders     enable row level security;
alter table source_store_sales    enable row level security;
alter table source_consultations  enable row level security;
alter table product_catalog       enable row level security;
alter table contact               enable row level security;
alter table contact_source_link   enable row level security;
alter table interaction           enable row level security;
alter table review_queue          enable row level security;
alter table segment               enable row level security;
-- ---------- 9. REGISTRO DE CARGAS ----------
-- Una fila por cada vez que se carga un archivo: cuántas filas traía,
-- cuántas se cargaron y cuántos duplicados exactos se descartaron.
create table import_log (
  import_id                 bigserial primary key,
  source_name               text not null,
  file_name                 text not null,
  rows_in_file              integer not null,
  rows_loaded               integer not null,
  exact_duplicates_skipped  integer not null,
  loaded_at                 timestamptz not null default now()
);
alter table import_log enable row level security;

-- ---------- 10. PERMISOS DEL SERVIDOR ----------
-- Solo la clave secreta del servidor (service_role) puede leer y escribir.
-- La clave pública del navegador no tiene acceso: RLS activado y sin políticas.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- ---------- 11. RESOLUCIÓN DE IDENTIDAD ----------
-- Rastro de las fusiones: cuándo y por qué una ficha se unió a otra.
alter table contact add column if not exists merge_reason text;
alter table contact add column if not exists merged_at timestamptz;

-- Detalle de la interacción (p. ej. el tipo de consulta: piel, cabello...).
alter table interaction add column if not exists detail text;

-- Todos los identificadores conocidos de cada persona (idea del proyecto:
-- una persona puede tener varios emails, móviles y tarjetas).
create table if not exists contact_identifier (
  contact_id   bigint not null references contact(contact_id),
  kind         text not null check (kind in ('email','phone','loyalty_card')),
  value_norm   text not null,
  primary key (kind, value_norm, contact_id)
);
alter table contact_identifier enable row level security;

-- Una fila por cada ejecución de la resolución: cuántas filas resolvió cada pasada.
create table if not exists resolution_run (
  run_id           bigserial primary key,
  ran_at           timestamptz not null default now(),
  source_rows      integer not null,
  counts_by_pass   jsonb not null,
  contacts_active  integer not null,
  contacts_merged  integer not null,
  review_rows      integer not null,
  unresolved_rows  integer not null
);
alter table resolution_run enable row level security;

grant select, insert, update, delete on contact_identifier, resolution_run to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------- 12. VISTAS CALCULADAS ----------
-- Etapa, valor, recencia y reposición se calculan (no se guardan).
-- El SQL está en supabase/views.sql
