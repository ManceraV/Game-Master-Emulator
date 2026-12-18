# 13. Aventuras pre-hechas

Estado: implementada, pendiente de revisión ([D35](04-decisiones-abiertas.md#d35)) · Actualizado: 2026-12-17

Una aventura publicada (un libro, una caja de inicio, un módulo) se convierte una vez a un archivo de la app, se sube a la **biblioteca** de quien la compró y se juega desde la Mesa: con Claude como GM o sin él, en la web. La mesa descubre la aventura paso a paso; lo que sabe el GM no llega al navegador si nadie lo pide.

## 1. Qué entra en el repositorio y qué no

El repositorio es público y producción se construye desde él. Los libros son contenido comprado, de uso personal.

| En git | Fuera de git (`content-private/`, en `.gitignore`) |
|--------|------------------------------------------------------|
| El formato (`packages/contracts/src/books.ts`) | Las aventuras convertidas: `content-private/adventures/<clave>/` |
| La herramienta que revisa y empaqueta (`tools/pack-adventure.ts`) | El archivo listo para subir: `content-private/adventures/<clave>.aventura.json` |
| La biblioteca, la Mesa, las tools MCP y sus pruebas | Los PDF, el texto extraído, los mapas y retratos del libro |
| Una aventura de ejemplo **inventada**: `tools/adventures/el-molino-que-no-duerme/` | |

Las pruebas, el e2e y estos documentos usan solo la aventura inventada. Ni el texto de un libro, ni un resumen que lo sustituya (escenas, secretos, fichas), ni sus mapas entran en git.

## 2. El formato (`gme-adventure`, versión 1)

Un archivo JSON. En la carpeta de trabajo se reparte en varios (`adventure.json`, `scenes.json`, `pregens.json` e `images/`) y `pack-adventure` los junta: las listas se suman y cada imagen toma como clave su nombre sin extensión.

| Campo | Qué es | Lo ve la mesa |
|-------|--------|---------------|
| `format`, `version`, `key` | `"gme-adventure"`, `1` y la clave (minúsculas, números y guiones). Subir otra vez la misma clave la reemplaza | — |
| `title`, `credit`, `synopsis`, `language`, `ruleset`, `system`, `genres`, `heroes` | Lo que se ve antes de jugarla. `ruleset` es `tor-strider` o `generic`; `heroes` es para cuántos está escrita | Sí |
| `gm` | `background`, `guidance` y `smallTable` (consejos para jugarla con pocos héroes) | No |
| `prepared` | Reglas de aventura preparada de Mythic ([D20](04-decisiones-abiertas.md#d20)): vienen encendidas | — |
| `seeds` | Hilos, personajes y Rasgos con los que empiezan las listas. Sin destripar nada | Sí |
| `start`, `parts`, `scenes` | La escena de inicio, las partes y las escenas | Lo descubierto |
| `places`, `characters`, `treasures` | Fichas para el GM, que las escenas nombran por clave | No |
| `adversaries`, `combats` | Adversarios (los del reglamento por su id, o con sus propias estadísticas) y combates | Al empezar el combate |
| `journeys`, `councils`, `tables` | Viajes por tramos, consejos y tablas de encuentros (también con el dado de Proeza) | Al empezarlos o tirar |
| `handouts` | Cartas, retratos y mapas. `secret: true` para los que tienen secretos a la vista: no se pueden enseñar | Al enseñarlos |
| `pregens` | Héroes del libro, con su construcción completa en The One Ring. Si su hoja trae algo que la creación no permite, va en `build.fromBook`: `experience` (la Experiencia previa que gastó el libro, si pasa de la del modo) y `favoured` (habilidades Favorecidas de más). Solo lo pone la biblioteca: crear un héroe lo ignora y editarlo lo conserva | Sí, para elegir |
| `images` | PNG, JPEG o WebP en base64 | Las enseñadas |

**Una escena** separa lo que se lee de lo que se descubre y de lo que solo sabe el GM:

| Campo | Qué es |
|-------|--------|
| `label` | El nombre que ve la mesa. No cuenta lo que pasa |
| `title`, `summary`, `gm` | Para el GM |
| `read` | Lo que se lee en voz alta, por párrafos |
| `clues` | Lo que pueden intentar, **una cosa por tirada o acción**: `label` (se ve antes: «Examinar las huellas»), `check` (qué se tira: habilidades, VALOR, SABIDURÍA o Sombra, dados de más o de menos, riesgo, «cada héroe» o un texto para otros sistemas), `text` (lo que se sabe al lograrlo), `great` (lo que se suma con gran éxito), `failure` (lo que pasa al fallar), `gm`, `after` (no aparece hasta abrir otra pista), `handouts` (se entregan al lograrlo) y `adds` (entra en las listas) |
| `exits` | Por dónde se sigue: `to`, `label` (no cuenta lo que hay al otro lado), `after` y `gm` |
| `combats`, `journeys`, `councils`, `tables`, `handouts`, `places`, `characters`, `treasures` | Claves de lo que hay en la escena |

Al subirla se revisa todo: la forma (con la ruta de cada error, por ejemplo `scenes.fonda.exits.1.label`) y los enlaces: que cada clave exista, que no se repitan y que todas las escenas se alcancen desde `start`.

## 3. Lo que ve cada quien

| Quién | Qué recibe |
|-------|-----------|
| Cualquiera en la biblioteca | Solo sus propias aventuras: título, sinopsis, para cuántos héroes, los héroes del libro, peso y en qué partidas se juega. La biblioteca no se comparte |
| La mesa (dueña y jugadores) | `GET /adventures/:id/book`: el libro (título y sinopsis), **la escena en curso** (nombre, texto para leer, las pistas con lo que se tira y si ya se intentaron, las salidas a la vista, los combates con cuántos enemigos, los viajes, consejos y tablas por su nombre), las escenas visitadas y lo descubierto |
| Quien subió la aventura | Además, tras pulsar «Ver lo que sabe el GM»: las notas del GM de la escena en curso (`GET /adventures/:id/book/notes`) y sus mapas secretos (`…/book/images/:key`, que el navegador no guarda) |
| Claude | Todo, pero solo con la cuenta que subió la aventura. Con la cuenta de otra persona de la mesa, las tools del libro responden que no |

**Lo descubierto es una copia.** Cada escena visitada, pista abierta, tirada en una tabla, carta entregada o combate empezado se guarda aparte (`adventure_reveals`). Va al feed de la Mesa y al diario, y se queda aunque la aventura se borre de la biblioteca o se reemplace. Las imágenes enseñadas se copian a las ilustraciones ([D26](04-decisiones-abiertas.md#d26)).

**Lo comprueban las pruebas:** `apps/api/test/books.test.ts` pide cada endpoint GET de la partida como dueña y como jugador y busca las notas del GM en la respuesta; también que un desconocido reciba 404 y un jugador 403 en las notas y los mapas.

## 4. Jugar sin Claude

1. **Biblioteca** → «Subir una aventura» y elegir el archivo `.aventura.json`. Si algo no encaja, dice qué y dónde. Si ya existe, pregunta si se reemplaza: las partidas siguen donde iban.
2. «Jugar» → en una campaña nueva o en una que ya existe (con las mismas reglas), con los héroes del libro, ninguno (traen los suyos) o una mezcla. Se encienden las reglas de aventura preparada, las listas empiezan con lo del libro y la primera escena de Mythic se propone con la del libro.
3. En la Mesa, un aviso dice en qué escena están y cuántas cosas quedan por intentar. «Ver la escena» abre el panel:
   - **Para leer en voz alta.**
   - **Lo que pueden intentar**, una cosa cada vez. En The One Ring, «Tirar» abre la tirada con la habilidad y el riesgo que pide el libro; al cerrarla vuelve el panel. Luego se marca «Lo lograron», «Gran éxito» o «Fallaron» y se abre lo que corresponde. También se puede marcar sin tirar, si la mesa lo decide así o juega otro sistema. Fallar después no tapa lo conseguido.
   - **Combates, viajes, consejos y tablas** del libro: se empiezan desde aquí y se abre su panel.
   - **Por dónde seguir**: solo las salidas a la vista y las escenas ya visitadas.
   - **«Ver lo que sabe el GM»**, solo para quien subió la aventura y nunca por defecto: avisa que trae secretos.
4. La posición es la misma para la web y para Claude: si Claude mueve la escena, la Mesa se pone al día por el canal en vivo ([D23](04-decisiones-abiertas.md#d23)). Volver atrás ([D24](04-decisiones-abiertas.md#d24)) también devuelve la escena del libro; lo descubierto no se olvida.

## 5. Mesas pequeñas

Las aventuras publicadas cuentan con un grupo de cierto tamaño (`heroes.min`). Con menos héroes, los combates del libro bajan de dificultad; la historia no cambia. La regla está en `packages/engine/src/small-table.ts` y `packages/engine/src/tor/small-table.ts`:

- **Cuántos enemigos.** Se toma el combate para la mesa más pequeña del libro y se queda la parte que toca: con 1 héroe de 3, un tercio; con 2 de 3, dos tercios, redondeando. Nunca queda menos de uno.
- **Los jefes se quedan, debilitados.** Quien manda o el monstruo de la escena (`leader: true`) no se quita. Su Aguante y su Odio quedan a medio camino entre lo del libro y la parte que toca (con 1 de 3, dos tercios; con 2 de 3, cinco sextos). Con la mitad de los héroes o menos, además pierde 1 de Poder.
- **Los demás sitios** se reparten entre los grupos, sin pasar nunca de lo que diría el libro para esos héroes.
- **Lo que ya va por héroe** («uno por héroe», «uno menos que los héroes») ya se ajusta solo y no se toca.
- **Siempre el mismo combate** para la misma mesa: no hay tiradas.

Se ve y se puede quitar: el panel del libro dice «lucharán 2 de 4 enemigos» y tiene la casilla «Ajustar a la mesa»; el combate en curso dice «Ajustado a la mesa: es 1 héroe y la aventura pide 3» con «Quitar el ajuste», que trae a los que faltaban y devuelve al jefe sus estadísticas. La mesa ve cuántos faltan, no quiénes. Por MCP: `adjust: false` en `tor_combat_start` o `tor_combat_unadjust` a mitad del combate.

## 6. Con Claude (MCP)

| Tool | Qué hace |
|------|----------|
| `library_list` | La biblioteca de la cuenta: id, título, sinopsis, héroes |
| `create_campaign` / `start_adventure` con `book: {bookId, pregens}` | Empieza la aventura con los héroes del libro elegidos |
| `book_outline` | El plan entero: trasfondo, consejos, la regla de mesa pequeña, las partes con sus escenas en una línea, por dónde van y lo ya revelado |
| `book_scene` | Una escena completa, con lo del GM (por defecto, la actual) |
| `book_lookup` | Una ficha por clave: lugar, personaje, adversario, combate, viaje, consejo, tabla, carta o tesoro |
| `book_move` | Apunta en qué escena están. Puede ir a cualquiera: los héroes pueden salirse del camino del libro |
| `book_reveal` | Enseña a la mesa una pista (con lo que salió), una carta, una tabla o un combate |
| `tor_combat_start` con `book` | Empieza un combate del libro, ajustado a la mesa (`adjust: false` para no ajustarlo). Un adversario del libro se usa por su clave en un combate propio con `foes: [{book}]` |
| `tor_combat_unadjust` | Quita el ajuste del combate en curso |
| `tor_council_start` con `book` | Empieza un consejo del libro |
| `tor_update_company` con `bookJourney` | Empieza un viaje del libro, con sus tramos y regiones |

La guía (`how_to_gm` → «Adventures from the library» y `tor_how_to_play`) le pide: leer el plan una vez y luego una escena cada vez; lo que deciden y tiran los jugadores manda sobre el libro; no adelantar secretos; contar con sus propias palabras y en el idioma de la mesa; revelar cada cosa cuando se descubre, para que quede en el diario.

## 7. Convertir otra aventura

1. Crea `content-private/adventures/<clave>/` (fuera de git). Copia la estructura de `tools/adventures/el-molino-que-no-duerme/`.
2. Lee la aventura entera, las reglas que usa y los héroes. Las partes del libro son `parts`; cada lugar o encuentro, una escena.
3. Para cada escena:
   - `read`: el texto para leer en voz alta.
   - Una pista por cada tirada o acción, con su `label` sin destripar y lo que pide la tirada en `check`.
   - Lo que solo sabe el GM, en `gm`.
   - Salidas con nombres que no cuenten lo que hay detrás, y `after` para lo que solo aparece tras descubrir algo.
4. Combates con sus adversarios: marca `leader` en jefes y monstruos y usa `perHero` cuando el libro diga «uno por héroe». Viajes por tramos, consejos y tablas.
5. Imágenes: extrae las que trae el PDF; no uses capturas de página. Los mapas con secretos llevan `secret: true`.
6. **Marca de agua:** muchos PDF comprados llevan el nombre del comprador y el número de pedido en cada página. Búscalos en todos los archivos convertidos, en el texto y en las imágenes, antes de subirla.
7. Revisa y empaqueta: `node tools/pack-adventure.ts content-private/adventures/<clave>`. Dice qué falla y dónde; si todo encaja, escribe `content-private/adventures/<clave>.aventura.json` y cuenta escenas, combates, héroes e imágenes.
8. Súbela en la Biblioteca.

Lo que el formato no expresa se escribe en las notas del GM. Por ejemplo, que la actitud de un consejo dependa de quién hable, o reglas que cambian a mitad de un combate.

## 8. Límites y pendiente

- **Topes:** 12 MB por archivo, 2 MB por imagen, 60 imágenes y 20 aventuras por cuenta. El servidor de producción tiene 512 MB de memoria: el archivo se revisa entero en memoria una vez, y subir está limitado a 10 por minuto.
- **Reemplazar** cambia el archivo en su sitio. Si la escena en la que iban desaparece, la partida vuelve al inicio del libro.
- **Borrar** deja a las partidas solo lo descubierto.
- **Viajes y consejos** solo existen en The One Ring. En el reglamento genérico, los combates del libro se revelan como una tarjeta con los enemigos.
- **Pendiente:**
  - Probar la Mesa con dos pantallas a la vez.
  - Probar la aventura real en la web (por MCP ya se probó).
  - Que los héroes del libro traigan su retrato (hoy va como carta en la primera escena).
