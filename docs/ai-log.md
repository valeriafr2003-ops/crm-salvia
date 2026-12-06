# AI log · CRM Parafarmacia Salvia

## Para qué usé la IA

Usé Claude como apoyo técnico durante todo el proyecto. Las decisiones de negocio fueron mías: qué es una clienta, qué datos se unen y cuáles no, qué segmentos tienen sentido para una parafarmacia y cómo se mide cada acción. A partir de esas decisiones, la IA me explicaba cada paso y escribía el código y el SQL. Yo revisé cada resultado con los datos y lo comprobé en la web publicada.

## Lo que la IA dio por seguro y estaba mal, y cómo lo detecté

La IA propuso generar los datos entre **enero de 2025 y noviembre de 2026**. Lo presentó como un rango normal, sin avisar de nada. Le pregunté por qué ese rango y no otro, y al pensarlo detecté el problema: con menos de dos años de datos, el indicador de calidad «sin ninguna interacción en 24 meses» saldría **siempre 0**, pasara lo que pasara. Habría entregado un número que parece un buen resultado pero no puede medir nada. Pedí ampliar el periodo a **octubre de 2024**, y ahora el indicador mide algo real: **56 fichas**.

## Otros fallos que corregí

- **Permisos.** Dio por hecho que la clave del servidor podía escribir en las tablas. La carga de datos falló con «permission denied» y hubo que dar permisos al rol del servidor.
- **La regla de identidad.** Su primera versión partía a **208 personas** en varias fichas, porque las clientas de tienda no tienen nombre y nunca coincidían con nadie. Lo vimos al comparar con la verdad de los datos inventados. Con un paso nuevo (3b) bajó a **152**. La IA me planteó dos opciones y **la decisión fue mía**: acepto que 5 familias que comparten móvil queden unidas a cambio de evitar 57 clientas duplicadas, porque cada unión queda registrada y se puede deshacer.
- **Un 0 que no era verdad.** La pantalla de Resumen mostraba 0 clientas sin dar ningún error, mientras abajo ponía 1.567 fichas. No cuadraba: Supabase todavía no «veía» las vistas nuevas. Se arregló, y ahora la pantalla avisa del error en vez de enseñar un 0 falso.
- **El archivo de claves.** Las instrucciones para crear `.env.local` no tuvieron en cuenta que el editor lo crea dentro de la carpeta seleccionada, y quedó en `supabase/` en vez de en la raíz. Lo detecté por la ruta del archivo y lo moví.

## Lo que decidí o arreglé yo

- Al revisar el primer modelo detecté cuatro huecos: las **compras como invitado**, las **compras para otra persona** (las excluí de la reposición), las **familias que comparten móvil** (propuse comparar los dos apellidos antes de unir) y que las **consultas** no son solo de piel, sino también de cabello, solar, bebé y nutrición.
- **Una persona puede tener varios emails, móviles y tarjetas**: la tabla `contact_identifier` salió de esa idea.
- **No quitar los puntos de los emails de Gmail**: comprobé que uniría a dos personas distintas.
- Corregir un email **solo si el arreglo es seguro**; si hay duda, mejor descartarlo.
- Inactiva a los **12 meses** y no a los 6, porque en farmacia hay compras de temporada (el solar se compra cada verano).
- Reposición avisando con **7 días**; consulta sin compra a partir de **un mes**; la **muestra de Salvia Botanics** como incentivo en caja.
- Pedí un **catálogo realista** (119 productos de las categorías de una parafarmacia real) en vez de uno mínimo.
- El contexto del problema es real: una amiga que trabaja en una farmacia me contó que **registran ventas, no clientes**.

## Algo que ahora entiendo

Por qué el email no puede ser el identificador de una clienta: cambia, se comparte y a veces no existe. Por eso el CRM crea su propio número de ficha y guarda qué registro se unió a quién y con qué regla, para poder explicar y deshacer cualquier unión. Y por qué un segmento guarda la regla y no la lista: así el número siempre está al día y el permiso se aplica siempre.
