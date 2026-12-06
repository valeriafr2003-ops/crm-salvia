# CRM Parafarmacia Salvia

**CRM en vivo:** https://crm-salvia.vercel.app · Proyecto académico (Data Driven Marketing, ESIC). **Todos los datos son ficticios.**

| Entrega | Dónde está |
|---|---|
| El CRM en vivo | https://crm-salvia.vercel.app |
| El código | este repositorio (historial de commits visible) |
| El modelo de datos | [página Modelo](https://crm-salvia.vercel.app/modelo) y el resumen de abajo |
| El plan de activación | [docs/plan-de-activacion.md](docs/plan-de-activacion.md) |
| El AI log | [docs/ai-log.md](docs/ai-log.md) |

## El negocio y el problema

Parafarmacia Salvia es una parafarmacia de barrio en Madrid con tres canales: **tienda física**, **tienda online** y **consultas presenciales de asesoramiento** (piel, cabello, solar, bebé y nutrición). Tiene marca propia, **Salvia Botanics**.

El problema: **la farmacia registra ventas, no clientas.** El TPV guarda tickets, la web guarda pedidos y las consultas se apuntan en una agenda. Ninguno de los tres sistemas sabe que la señora que compra crema en la tienda es la misma que pide protector solar por la web y que vino a una consulta de piel. Sin eso no se puede saber quién es buena clienta, a quién se le acaba un producto ni a quién se le puede escribir.

Este CRM une los tres canales en **una ficha por persona** y la usa para activar acciones concretas.

## El modelo, en un diagrama

```mermaid
erDiagram
    source_web_orders ||--o| contact_source_link : "se resuelve en"
    source_store_sales ||--o| contact_source_link : "se resuelve en"
    source_consultations ||--o| contact_source_link : "se resuelve en"
    contact ||--o{ contact_source_link : "1 ficha, muchas filas"
    contact ||--o{ interaction : "historial"
    contact ||--o{ contact_identifier : "emails, móviles, tarjetas"
    contact ||--o{ contact : "fusionada en (merged_into)"
    contact ||--o{ review_queue : "dudas"
    product_catalog ||--o{ interaction : "producto"
```

Las fuentes en bruto **nunca se modifican**. La persona (`contact`) tiene un número propio del CRM que no cambia nunca. Cada fila de origen queda enlazada a su ficha **con la regla que la unió**. El modelo completo, con claves y cardinalidad, está en la página [Modelo de datos](https://crm-salvia.vercel.app/modelo).

## La regla de identidad, en cinco líneas

De **11.374 filas de origen**, procesadas por orden de fecha:

1. **Mismo email** → misma persona (**3.556 filas**).
2. **Misma tarjeta de puntos** → misma persona (**2.548**).
3. **Mismo móvil y mismo nombre completo** → misma persona (**279**). Si la única ficha con ese móvil viene de la tienda y no tiene nombre, también se une, con fiabilidad media (**818**).
4. **Mismo móvil pero el nombre no coincide, o solo coincide el nombre** → **no se une**: ficha nueva y la duda va a revisión (**59** filas, 79 dudas). Un móvil no identifica a una persona: madre e hija suelen dar el mismo.
5. **Nada coincide** → ficha nueva (**1.512**). Las ventas sin datos suficientes quedan sin asignar (**2.602**: 2.592 anónimas y 10 con un móvil compartido, en revisión).

Resultado: **1.567 fichas activas** y **4 fusiones** con rastro (motivo y fecha). Comparado con la verdad de los datos sintéticos (1.412 personas identificables): 5 fichas mezclan a dos personas (familias que comparten móvil) y 152 personas siguen partidas, la mayoría porque no comparten ningún dato entre canales. La regla prefiere **dos fichas de una persona antes que una ficha con dos personas**.

## Los seis números de calidad

| Indicador | Número | Sobre |
|---|---|---|
| Email utilizable | 568 (36 %) | 1.567 fichas activas |
| Con permiso para escribirle | 571 (36 %) | 1.567 fichas activas |
| Duplicados fusionados | 4 (+40 filas idénticas descartadas al cargar) | 1.571 fichas creadas |
| Filas sin asignar a nadie | 2.602 (23 %) | 11.374 filas de origen |
| Sin ninguna interacción en 24 meses | 56 (4 %) | 1.567 fichas activas |
| No se le puede escribir por ningún canal | 996 (64 %) | 1.567 fichas activas |

**Lectura de negocio:** la tienda vende mucho pero no sabe a quién. Casi dos de cada tres clientas no son contactables. Por eso la primera acción es **conseguir el email en caja**.

## Activación

El plan completo, con quién entra, quién queda fuera, el grupo de control y cómo se mide, está en [docs/plan-de-activacion.md](docs/plan-de-activacion.md).

- **Reposición próxima** (19 clientas): se les acaba un producto en 7 días. Se calcula con la duración de cada producto y sin contar los regalos.
- **Consulta sin compra** (27): vinieron a consulta hace 1–3 meses y no han comprado después.
- **Prospect con permiso que nunca compró** (146): secuencia de conversión, la única audiencia donde se justifica un descuento.
- **Acción automática "Conseguir el email en caja"** (750 clientas: 678 la reciben y 72 son grupo de control): cuando una clienta que solo compra en tienda y sin email vuelve a comprar, la caja le pide el email a cambio de una muestra de Salvia Botanics. Se mide el % de emails conseguidos en 8 semanas frente al grupo de control.

El permiso se filtra **en la propia consulta**, no en la pantalla: nadie sin permiso puede entrar en un segmento de email o WhatsApp. Se guarda **la regla, no la lista**, y el CSV exporta solo los datos del canal permitido.

## Qué construiría después

1. Una pantalla para **resolver la cola de revisión** (unir o separar con un clic, dejando rastro).
2. **Subcategorías** en el catálogo (labios, limpieza, hidratante…) para que la reposición no confunda un bálsamo labial con una crema.
3. Medir de verdad la acción de caja durante 8 semanas y, si funciona, extenderla a la **reactivación** de inactivas.

## Cómo funciona por dentro

Next.js (Vercel) + Supabase (Postgres). La seguridad está activada en todas las tablas (RLS) y la web lee solo desde el servidor. Los datos se generan con `npm run data:generate`, se cargan con `npm run data:load` y se unifican con `npm run data:resolve`, que es idempotente: ejecutarlo veinte veces da el mismo resultado. El SQL está en `supabase/`.
