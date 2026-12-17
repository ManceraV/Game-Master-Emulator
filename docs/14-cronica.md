# 14. La crónica

Cada aventura se puede leer como un libro: un capítulo por escena, con lo que narró el GM, las notas de la mesa, las ilustraciones y, al margen, las tiradas que importaron. Se escribe sola mientras se juega. La mesa o Claude pueden pulir un capítulo para que se lea como una novela, y el libro se imprime o se guarda en PDF desde el navegador. Decisión: [D33](04-decisiones-abiertas.md#d33).

## 1. Qué lleva el libro

| Parte | De dónde sale |
|-------|---------------|
| Portada | Título de la aventura y de la campaña, fechas de la primera y la última escena, la primera ilustración apaisada y los héroes con su retrato |
| Índice | Solo con tres capítulos o más |
| Prólogo | Lo que se narró antes de abrir la primera escena |
| Un capítulo por escena | Su resumen (el del cierre de escena, o el que se corrigió en el diario), y en orden: narraciones, notas, ilustraciones y momentos clave |
| Notas sueltas | Las notas del diario que no son de ninguna escena |

- **Las narraciones** se leen sin las marcas de voz (`[pausa]`, `[susurro]`…). Si habla un personaje (`[voz: Lila]`), su nombre va delante en versalitas.
- **Las ilustraciones** van detrás de la tarjeta que retratan, o donde se pintaron. Solo entran las que están listas.
- **Los momentos clave** son pocos: resultados excepcionales, la runa de Gandalf, el Ojo de Sauron, el enemigo que cae y los golpes de mala suerte. Las demás tiradas no salen. En pantalla ancha y en papel van en el margen izquierdo, en letra pequeña; en el móvil, entre párrafos.
- **Lo deshecho no cuenta.** Si se volvió atrás ([D24](04-decisiones-abiertas.md#d24)) o una narración sustituye a otra, el libro cuenta solo lo que quedó.
- **Si el resumen es lo único que hay**, porque no se narró nada, el resumen es el texto del capítulo. Si hay narración, va arriba en cursiva, como un epígrafe.
- Una escena sin nada que contar no es capítulo.

Arriba de la página hay dos casillas: «Los dados, al margen» y «Las notas». Se recuerdan en ese navegador.

## 2. Pulir un capítulo

Cada capítulo puede tener una versión pulida aparte de lo jugado. Lo jugado no se toca nunca.

- **Desde la web**, el botón «Pulir…» abre un diálogo con dos caminos. El primero da la frase para pedírselo a Claude: «Pule el capítulo 2 de la crónica de «La torre» como un capítulo de novela.». El segundo es escribirlo a mano, partiendo de lo jugado.
- **Desde Claude**, `read_chronicle` con la escena da todo lo jugado en orden y `gm_write_chapter` guarda el capítulo. La guía le pide los mismos hechos, en el mismo orden y con los mismos resultados, sin tiradas ni números; acordar la voz del libro con una pregunta antes del primer capítulo, y ofrecerlo una vez, al terminar la aventura.
- **Formato del texto:** una línea en blanco entre párrafos. `* * *` en una línea sola es un corte de escena (se ve como ⁂). `[ilustración 2]` en una línea sola es el sitio de la segunda ilustración del capítulo; las que no se colocan van al final. También vale `[illustration 2]`.
- **Qué versión se lee:** al guardar una versión pulida, pasa a ser la que se lee. El selector «Lo jugado / Versión pulida» del capítulo la cambia para toda la mesa.
- **Desactualizada:** si después de escribirla se narra, se corrige o se deshace algo en esa escena, el capítulo avisa y Claude lo ve en `read_chronicle`.
- **Lo escrito a mano manda.** Claude no puede reemplazar un capítulo que escribió una persona salvo que la mesa lo pida (`overwrite`).
- Pueden pulir quienes juegan; quien solo mira ve el libro y nada más.

## 3. Imprimir o guardar en PDF

«Imprimir o guardar en PDF» abre el diálogo de impresión del navegador; para el PDF se elige «Guardar como PDF». El nombre del archivo que propone es «‹aventura› · Crónica».

- Antes de imprimir se cargan todas las imágenes (hasta 15 s; con mala conexión, imprime con las que hayan llegado).
- En papel no sale la interfaz: ni la barra, ni los botones, ni los avisos.
- Tinta sobre blanco aunque se use el tema oscuro; la portada y el índice van en su propia página y cada capítulo empieza en una página nueva.
- El texto va justificado y con guiones, sin párrafos huérfanos, y ninguna imagen se parte entre dos páginas.

No se genera un PDF en el servidor: el del navegador sale con buena tipografía, no cuesta nada y no hay que guardarlo en ningún sitio.

## 4. Quién lo ve

El libro es de la mesa: lo leen sus miembros desde la app, como el diario ([D14](04-decisiones-abiertas.md#d14)). No hay enlace público. Para compartirlo fuera, se guarda el PDF.

Dónde está: en el diario («Leer la crónica»), en cada aventura de la campaña que tenga escenas, en la paleta de comandos de la Mesa (Ctrl K) y al final de una aventura terminada.

## 5. Por dentro

| Pieza | Dónde |
|-------|-------|
| Momentos clave (qué señal da cada suceso) | `packages/content/src/moments.ts`, compartido con los efectos de la Mesa ([D25](04-decisiones-abiertas.md#d25)) |
| Partir un capítulo pulido en párrafos, cortes e imágenes | `packages/content/src/chronicle.ts` |
| Contrato | `packages/contracts/src/chronicle.ts` |
| Armar el libro y guardar los capítulos pulidos | `apps/api/src/modules/chronicle/service.ts`; tabla `chronicle_chapters` (una fila por escena con versión pulida) |
| Tools MCP | `apps/api/src/modules/mcp/tools/chronicle.ts` |
| Página | `apps/web/src/routes/chronicle.tsx` y `apps/web/src/chronicle/` |

El libro se arma al pedirlo, a partir del registro, el diario y las ilustraciones; no se guarda nada más. Por eso siempre está al día, y por eso la versión pulida es lo único que tiene tabla propia. Pulir no es una jugada: no pasa por el registro firmado.

API: [doc 5 §5.10](05-api.md#510-crónica). Tools: [doc 6 §6.2](06-mcp.md#62-tools).
