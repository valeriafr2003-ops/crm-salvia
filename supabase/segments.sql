-- =========================================================
-- 13. SEGMENTOS Y ACCIÓN AUTOMÁTICA
-- Se guarda la REGLA (en JSON), nunca la lista de clientas:
-- la lista se calcula en el momento y siempre está al día.
-- El permiso se filtra en la propia consulta: quien no dio
-- permiso no puede aparecer en un segmento de email/WhatsApp.
-- Se puede ejecutar las veces que haga falta.
-- =========================================================

create unique index if not exists segment_name_unique on segment(name);

insert into segment (name, description, rules) values
(
  'Reposición próxima',
  'Clientas a las que se les acaba un producto en los próximos 7 días. Mensaje: recordatorio para reponerlo en tienda o en la web.',
  '{
    "tipo": "segmento",
    "canal": "email_o_whatsapp",
    "condiciones": [
      { "campo": "days_to_replenishment", "op": "entre", "valor": [0, 7] }
    ]
  }'
),
(
  'Consulta sin compra',
  'Vinieron a una consulta hace entre 1 y 3 meses y no han comprado nada después. Mensaje: seguimiento de la consulta con los productos recomendados.',
  '{
    "tipo": "segmento",
    "canal": "email_o_whatsapp",
    "condiciones": [
      { "campo": "days_since_consultation", "op": "entre", "valor": [30, 90] },
      { "campo": "bought_after_consultation", "op": "igual", "valor": false }
    ]
  }'
),
(
  'Conseguir el email en caja',
  'Acción automática. Disparador: una clienta que solo compra en tienda y de la que no tenemos email vuelve a comprar. Acción: el TPV avisa en caja de que se le pida el email a cambio de una muestra de Salvia Botanics. El 10 % (grupo de control) no recibe la acción, para medir su efecto real.',
  '{
    "tipo": "accion",
    "canal": "caja",
    "disparador": "compra en tienda",
    "accion": "pedir el email en caja y ofrecer una muestra de Salvia Botanics",
    "grupo_control": 0.10,
    "condiciones": [
      { "campo": "store_only", "op": "igual", "valor": true },
      { "campo": "has_email", "op": "igual", "valor": false }
    ],
    "excluidas": [
      "quien ya tiene email (no hace falta pedírselo)",
      "quien también compra en la web (ya lo da al hacer el pedido)",
      "el grupo de control (10 %), para poder medir",
      "las ventas anónimas sin tarjeta ni móvil (en caja no se la reconoce)"
    ],
    "medicion": "% de clientas de las que conseguimos el email en 8 semanas: grupo que recibe la acción frente a grupo de control"
  }'
),
(
  'Prospect con permiso que nunca compró',
  'Tienen ficha (sobre todo por una consulta) y permiso, pero nunca han comprado. Mensaje: secuencia de conversión; es la única audiencia en la que se justifica un descuento de bienvenida.',
  '{
    "tipo": "segmento",
    "canal": "email_o_whatsapp",
    "condiciones": [
      { "campo": "purchases", "op": "igual", "valor": 0 }
    ]
  }'
)
on conflict (name) do update
  set description = excluded.description,
      rules       = excluded.rules;

notify pgrst, 'reload schema';
