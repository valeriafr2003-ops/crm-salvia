# Verdad de los datos sintéticos (ground truth)

Generado por `scripts/generate-data.mjs` con la semilla 20261204. Todos los datos son **ficticios**.
Periodo: 2024-10-01 a 2026-11-30.

## Filas por archivo
| Archivo | Filas |
|---|---|
| web_orders.csv | 4152 |
| store_sales.csv | 6664 |
| consultations.csv | 598 |
| product_catalog.csv | 119 |

## Personas reales detrás de los datos
| Concepto | Número |
|---|---|
| Personas distintas que aparecen en los datos | **1412** |
| Aparecen en pedidos web | 566 |
| Aparecen en ventas en tienda (identificadas) | 850 |
| Aparecen en consultas | 391 |
| En una sola fuente | 1028 |
| En dos fuentes | 373 |
| En las tres fuentes | 11 |
| Prospectos (consulta sin ninguna compra) | 141 |

## Ventas en tienda
| Tipo de línea | Número |
|---|---|
| Con tarjeta de puntos | 3125 |
| Sin tarjeta pero con móvil | 907 |
| Anónimas (sin tarjeta ni móvil) | 2592 (39.1 %) |

## Errores inyectados a propósito
| # | Error | Cantidad |
|---|---|---|
| 1 | Email en mayúsculas o con espacios (filas) | 332 |
| 2 | Personas con dos emails distintos y el mismo móvil | 30 |
| 3 | Teléfono en formato no estándar (filas) | 2074 |
| 4 | Nombre con tildes o mayúsculas alteradas (filas) | 293 |
| 5 | Nombre sin segundo apellido (filas) | 229 |
| 6 | Formatos de fecha | web: AAAA-MM-DD HH:MM:SS · tienda: DD/MM/AAAA HH:MM · consultas: DD-MM-AAAA HH:MM |
| 7 | Filas duplicadas exactas en tienda | 40 |
| 8 | Parejas familiares que comparten móvil | 10 (de ellas, 2 con el mismo nombre de pila) |
| 9 | Móvil escrito en el campo del nombre (consultas) | 12 |
| 10 | Emails inválidos (filas) | 15 |
| 11 | Líneas de tienda anónimas | 2592 |
| 12 | Personas que empiezan a dar su tarjeta en la web más tarde (provocan fusiones de fichas) | 13 |

El archivo `truth_rows.csv` indica qué persona real hay detrás de cada fila. Sirve para comprobar si la resolución de identidad del CRM acierta.
