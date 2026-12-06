# Plan de activación · Parafarmacia Salvia

Todos los segmentos se pueden ver en vivo en [crm-salvia.vercel.app/segmentos](https://crm-salvia.vercel.app/segmentos), con su número de clientas en ese momento y un botón para descargar el CSV. Los números de abajo son los de la última unificación de datos.

**Cómo funciona:** se guarda **la regla** (en JSON), no la lista. Al abrir un segmento se vuelve a calcular, así que el número siempre está al día. El **permiso se filtra en la propia consulta**: nadie sin permiso puede aparecer en un segmento de email o WhatsApp, por ninguna pantalla. Desde «+ Nuevo segmento» se pueden elegir criterios, ver el número al momento, guardar, reabrir y exportar.

## Segmento 1 · Reposición próxima (del menú del brief)

| | |
|---|---|
| **Quién entra** | Clientas a las que se les acaba un producto en los próximos **7 días** y que tienen permiso de email o WhatsApp. **19 clientas.** |
| **Cómo se calcula** | Última compra de ese producto **para ella** (los regalos no cuentan) + los días que dura según el catálogo. Si después compró otro producto de la misma categoría, ya no se le recuerda. |
| **Mensaje** | Recordatorio para reponerlo en tienda o en la web, con el nombre del producto (el CSV lo incluye). |
| **Cómo sabré si funciona** | % de clientas que vuelven a comprar ese producto en los 14 días siguientes. |

## Segmento 2 · Prospect con permiso que nunca compró (del menú del brief)

| | |
|---|---|
| **Quién entra** | Tienen ficha y permiso de email o WhatsApp, pero **ninguna compra**. Casi todas vinieron a una consulta. **146 clientas.** |
| **Mensaje** | Secuencia de conversión. Es la única audiencia en la que se justifica un descuento de bienvenida. |
| **Cómo sabré si funciona** | % que hace su primera compra en 30 días. |

Además hay un tercer segmento propio, **Consulta sin compra** (27 clientas): vinieron a una consulta hace entre 30 y 90 días y no han comprado nada después. Recibe un seguimiento con los productos recomendados.

## Trigger · Conseguir el email en caja (del menú del brief)

| | |
|---|---|
| **Evento que lo dispara** | Una clienta que **solo compra en tienda** y de la que **no tenemos email** vuelve a comprar en caja. |
| **Quién entra** | Las clientas que solo compran en tienda y no tienen email: **750**. |
| **Quién queda fuera** | Quien ya tiene email (no hace falta pedírselo); quien también compra en la web (ya lo da al hacer el pedido); las ventas anónimas sin tarjeta ni móvil (en caja no se las reconoce). |
| **Qué se hace** | El TPV avisa al personal de caja para que le pida el email a cambio de **una muestra de Salvia Botanics**, que además da a conocer la marca propia. No necesita permiso de comunicaciones porque es en persona. |
| **Grupo de control** | El **10 %** (72 clientas) no recibe la acción. Se elige al azar, pero siempre son las mismas. No se usa el número de ficha porque va por antigüedad y sesgaría el grupo. **678** reciben la acción. |
| **Cómo sabré si funciona** | % de clientas de las que conseguimos el email en 8 semanas: grupo que recibe la acción frente a grupo de control. Si la diferencia es clara, se extiende. |

**Por qué este trigger:** el panel de calidad muestra que el **64 %** de las clientas no es contactable por ningún canal y que el **23 %** de las ventas son anónimas. La tienda vende mucho, pero no sabe a quién.

## Exportación

El CSV de cada segmento lleva solo lo que necesita su canal: el email si dio permiso de email, el móvil si dio permiso de WhatsApp y, en la acción de caja, solo la tarjeta. No se exportan importes ni historial, porque la campaña no los necesita (minimización de datos, RGPD).
