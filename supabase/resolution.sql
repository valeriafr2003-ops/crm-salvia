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
