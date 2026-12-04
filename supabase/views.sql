-- =========================================================
-- 12. VISTAS CALCULADAS (atributos derivados)
-- Nada de esto se guarda: se calcula cada vez a partir de las
-- interacciones. Si cambia una compra, cambian solos el valor,
-- la recencia, la etapa y la fecha de reposición.
-- Se puede ejecutar las veces que haga falta.
-- =========================================================

drop view if exists contact_summary;
drop view if exists contact_replenishment;

-- ---------- Reposición: cuándo se le acaba cada producto ----------
-- Por cada clienta y producto con duración conocida: la última vez que lo
-- compró PARA ELLA (los regalos no cuentan) + los días que dura.
-- "replaced" = después compró otro producto de la misma categoría
-- (p. ej. cambió de exfoliante): entonces no tiene sentido recordárselo.
create view contact_replenishment with (security_invoker = true) as
with ultima as (
  select
    i.contact_id,
    i.product,
    p.category,
    p.brand,
    p.is_own_brand,
    p.duration_days,
    max(i.occurred_at) as last_bought_at
  from interaction i
  join product_catalog p on p.product = i.product
  where i.type in ('web_purchase', 'store_purchase')
    and not i.is_gift
    and p.duration_days is not null
  group by i.contact_id, i.product, p.category, p.brand, p.is_own_brand, p.duration_days
)
select
  u.*,
  (u.last_bought_at + make_interval(days => u.duration_days))::date as due_date,
  exists (
    select 1
    from interaction i2
    join product_catalog p2 on p2.product = i2.product
    where i2.contact_id = u.contact_id
      and p2.category = u.category
      and i2.product <> u.product
      and i2.type in ('web_purchase', 'store_purchase')
      and not i2.is_gift
      and i2.occurred_at::date > u.last_bought_at::date  -- otro día, no el mismo
  ) as replaced
from ultima u;

-- ---------- Resumen de cada clienta (una fila por ficha activa) ----------
create view contact_summary with (security_invoker = true) as
with agregado as (
  select
    c.contact_id,
    -- una "compra" = un día con compra en un canal (un ticket o pedido trae varias líneas)
    count(distinct (i.channel, (i.occurred_at at time zone 'Europe/Madrid')::date))
      filter (where i.type <> 'consultation')                     as purchases,
    count(*) filter (where i.type = 'consultation')               as consultations,
    coalesce(sum(i.amount_eur), 0)                                as total_spent,
    coalesce(sum(i.amount_eur) filter (where p.is_own_brand), 0)  as own_brand_spent,
    min(i.occurred_at) filter (where i.type <> 'consultation')    as first_purchase_at,
    max(i.occurred_at) filter (where i.type <> 'consultation')    as last_purchase_at,
    min(i.occurred_at)                                            as first_interaction_at,
    max(i.occurred_at)                                            as last_interaction_at,
    max(i.occurred_at) filter (where i.type = 'consultation')     as last_consultation_at,
    bool_or(i.channel = 'tienda')                                 as uses_store,
    bool_or(i.channel = 'web')                                    as uses_web,
    bool_or(i.channel = 'consulta')                               as uses_consultation
  from contact c
  left join interaction i     on i.contact_id = c.contact_id
  left join product_catalog p on p.product = i.product
  where c.merged_into is null
  group by c.contact_id
),
reposicion as (
  -- la próxima reposición: la más cercana que no lleve más de 30 días vencida
  -- y que no haya sustituido ya por otro producto de la misma categoría
  select contact_id, min(due_date) as next_replenishment
  from contact_replenishment
  where due_date >= current_date - 30
    and not replaced
  group by contact_id
)
select
  c.contact_id,
  c.full_name,
  c.email_norm,
  c.phone_norm,
  c.loyalty_card,
  c.created_at,
  -- se puede escribir solo si dio permiso Y tenemos el dato
  (c.consent_email and c.email_norm is not null)        as can_email,
  (c.consent_whatsapp and c.phone_norm is not null)     as can_whatsapp,
  a.purchases,
  a.consultations,
  a.total_spent,
  a.own_brand_spent,
  a.first_purchase_at,
  a.last_purchase_at,
  a.first_interaction_at,
  a.last_interaction_at,
  (current_date - (a.last_interaction_at at time zone 'Europe/Madrid')::date) as days_since_last,
  a.uses_store,
  a.uses_web,
  a.uses_consultation,
  r.next_replenishment,
  (r.next_replenishment - current_date)                 as days_to_replenishment,
  -- consultas: cuándo fue la última y si compró algo después
  a.last_consultation_at,
  (current_date - (a.last_consultation_at at time zone 'Europe/Madrid')::date) as days_since_consultation,
  coalesce(a.last_purchase_at > a.last_consultation_at, false) as bought_after_consultation,
  -- para la acción "conseguir el email"
  (c.email_norm is not null)                            as has_email,
  (coalesce(a.uses_store, false) and not coalesce(a.uses_web, false)) as store_only,
  -- se le puede escribir por algún canal (permiso + dato)
  ((c.consent_email and c.email_norm is not null)
    or (c.consent_whatsapp and c.phone_norm is not null)) as can_contact,
  -- Grupo de control (10 %): se elige "al azar" pero siempre igual para la misma ficha.
  -- No se usa contact_id % 10 porque los números van por antigüedad y sesgarían el grupo.
  (abs(hashtext('salvia-' || c.contact_id::text)) % 10 = 0) as control_group,
  -- Etapa de la clienta. Inactiva: 12 meses o más sin comprar ni venir
  -- (12 y no 6 porque quien solo compra solar vuelve cada verano).
  case
    when a.last_interaction_at < now() - interval '12 months' then 'inactiva'
    when a.purchases = 0 then 'prospect'
    when a.purchases = 1 then 'nueva'
    else 'recurrente'
  end as lifecycle,
  -- texto para el buscador: nombre sin tildes, email, móvil y tarjeta
  concat_ws(' ', c.name_norm, c.email_norm, c.phone_norm, c.loyalty_card) as search_text
from contact c
join agregado a on a.contact_id = c.contact_id
left join reposicion r on r.contact_id = c.contact_id;

-- ---------- Seguridad de las vistas ----------
-- security_invoker: la vista respeta el RLS de las tablas (no se salta la seguridad).
-- Además, la clave pública del navegador (anon) no puede ni leerlas.
revoke all on contact_replenishment, contact_summary from anon, authenticated;
grant select on contact_replenishment, contact_summary to service_role;

-- Avisar a la API de Supabase de que hay vistas nuevas (si no, tarda en verlas).
notify pgrst, 'reload schema';
