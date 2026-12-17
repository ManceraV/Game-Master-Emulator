# 07 · The One Ring 2e + Strider Mode

Soporte para jugar a *The One Ring* (2ª edición) sin Maestro del Saber. Se puede jugar en solitario o con una Compañía de hasta 4 héroes en una misma pantalla. Se combinan:

- las reglas de **Strider Mode**: Tabla de Respuestas, Tabla del Saber, Fortuna, sucesos de viaje, Ojo de Mordor;
- el emulador **Mythic**, que sigue disponible para las escenas, el Caos y los eventos aleatorios.

Una campaña usa TOR si se crea con `ruleset: 'tor-strider'`. Las campañas `generic` no cambian.

## 1. Política de contenido (D1)

- **Mecánicas y números exactos.** Esto incluye dados, umbrales, costes, bases, equipo y modificadores.
- **Nombres del juego permitidos.** Se usan los nombres de culturas, vocaciones, habilidades, virtudes, recompensas, rasgos y equipo.
- **Textos de redacción propia y breves, en español e inglés.** Son nuestros:
  - las descripciones;
  - las entradas de Fortuna, Mala Fortuna y Revelación;
  - los detalles de los sucesos de viaje;
  - las palabras de la Tabla del Saber, con la misma estructura y los mismos dados que el libro, pero con listas nuestras.
- **El texto literal del libro no entra en el repositorio.** Vive solo en `content-private/tor/spec/`, que está en `.gitignore`. Esa carpeta es la especificación de la que salen los datos.

## 2. Reglas según el tamaño de la Compañía

Se sigue `content-private/tor/spec/company-gmless-proposal.md`. El modo lo decide el número de héroes:

| | `solo` (1) | `pair` (2) | `company` (3-4) |
|---|---|---|---|
| NO | 18 − atributo | 18 − atributo | 20 − atributo |
| Experiencia previa | 15 | 15 | 10 |
| Comunidad | 3 + bonos | 3 + bonos | héroes + bonos |
| Rasgo «Andariego» (Inspirado en tiradas de habilidad viajando) | sí | sí | no |
| Ojo inicial | tabla de Strider (objeto famoso +1) | tabla básica (objeto famoso +2) | tabla básica |
| Foco de Comunidad y apoyo | no | sí | sí |
| Viaje | Strider, tabla de Strider | Strider, tabla básica, el suceso alterna | papeles de viaje, tabla básica |

Notas:

- Los bonos de Comunidad son la Sangre de Bree (+1 por héroe) y el Mecenas.
- Si la Compañía crece y un héroe queda por encima del nuevo presupuesto de experiencia, no se bloquea. El héroe recibe avisos en `problems`.

## 3. Arquitectura

| Capa | Ficheros | Qué hace |
|---|---|---|
| Motor | `packages/engine/src/tor/` | Funciones puras sin efectos. `data.ts`: datos del juego. `dice.ts`: dado de Proeza y dados de Éxito, Favorecida/Desfavorecida, Fatigado, Abatido, Esperanza, éxito mágico. `strider.ts`: tablas de Strider, viaje, Ojo y Caza. `hero.ts`: validación del creador, hoja calculada y condiciones. `advancement.ts`: hitos, Fase de Comunidad, mejoras y empresas (§10). |
| Reglas citables | `TOR_RULE_IDS` en `tor/rules.ts` | Los ids se suman a `RULE_IDS`; cada paso de la traza tiene título y explicación en es/en. |
| Contratos | `packages/contracts/src/tor.ts` y `api.ts` | Construcción del héroe, hoja, estado y Compañía. Evento `systemRoll`, cuya entrada y valor se distinguen por `action`. Endpoints. |
| Contenido | `packages/content/src/tor/` | Nombres y descripciones (`torName`, `torDescription`), textos de tablas, mensajes del creador (`torProblemText`) y explicaciones de los eventos. |
| API | `apps/api/src/modules/tor/` | Casos de uso compartidos por REST y MCP. |
| MCP | `apps/api/src/modules/mcp/tools/tor.ts` | Tools `tor_*`. |

**Datos guardados.** No hace falta migración nueva: se usan las columnas de la migración 0002.

- La Compañía se guarda en `campaigns.system_state`.
- Cada héroe es una fila de `player_characters`:
  - `sheet = { build, state, advancement }`: `advancement` guarda lo ganado después de crearlo (rangos, Virtudes, Recompensas, rasgos cambiados y heredero);
  - `player_name`: quién lo lleva en la mesa;
  - `sort_order`: el orden en la mesa.

**Las tiradas usan la misma `play()` que Mythic.** Cada tirada:

- bloquea la aventura y la campaña;
- deja eventos `systemRoll` encadenados y firmados en el registro;
- admite `Idempotency-Key`.

Una sola acción puede dejar varios eventos, por ejemplo: tirada → Mala Fortuna automática → Revelación.

## 4. Endpoints (`/api/v1`)

| Endpoint | Ruta | Notas |
|---|---|---|
| `getTorCompany` | `GET /campaigns/:campaignId/tor` | Compañía, héroes con su hoja calculada, Comunidad, Ojo y Umbral de Caza. |
| `updateTorCompany` | `PATCH /campaigns/:campaignId/tor` | Pasar a Fase de Comunidad la rellena; volver a Aventuras reinicia el Ojo. `journeyRoles` guarda los papeles de viaje (solo con 3-4 héroes). |
| `previewTorHero` | `POST /tor/heroes/preview` | Hoja y problemas, sin guardar nada. |
| `createTorHero` | `POST /campaigns/:campaignId/tor/heroes` | Responde 201. Con errores, 422 `RULE_VIOLATION` con `details.problems`. Máximo 4 héroes. Con `heirOf: { parentId, heirlooms }`, crea el heredero, que ocupa el lugar del padre (§10). |
| `updateTorHero` / `deleteTorHero` | `PATCH` / `DELETE …/tor/heroes/:heroId` | `state` parcial, recortado a la hoja. |
| `torRoll` | `POST /adventures/:adventureId/tor/roll` | Habilidad, combate, Valor, Sabiduría, Protección o prueba de Sombra. Con `march: true`, Tirada de Marcha: VIAJAR que hace avanzar el viaje. Con `resolveEvent: true`, la tirada que pide el suceso de viaje pendiente (§5). Con `council: true`, tirada del consejo en curso (§11). Con `flaw`, un Defecto del héroe empeora la tirada y la hace Desfavorecida (§12). Con `supportBy`, otro héroe le apoya (§14). Con `virtue`, usa una de sus Virtudes; `dark` y `spirit` avisan de la oscuridad y de los espíritus (§15). Con 3-4 héroes, la Tirada de Marcha la hace el Guía. |
| `torTelling` | `POST …/tor/telling` | Tabla de Respuestas. |
| `torLore` | `POST …/tor/lore` | Tabla del Saber. |
| `torFortune` | `POST …/tor/fortune` | Fortuna o Mala Fortuna. |
| `torJourneyEvent` | `POST …/tor/journey-event` | Suceso de viaje. Con un viaje en marcha, ocurre en el hexágono de la Compañía y queda como parada. Con 3-4 héroes pide los papeles de viaje y un dado elige el papel al que le toca (§14). |
| `torEye` | `POST …/tor/eye` | Cambio o reinicio del Ojo. |
| `torRevelation` | `POST …/tor/revelation` | Episodio de Revelación. |
| `torMilestone` | `POST …/tor/milestone` | Hito de experiencia (§10). |
| `torFellowshipStart` | `POST …/tor/fellowship/start` | Empieza una Fase de Comunidad, normal o de Yule, y aplica el descanso. |
| `torFellowshipShadow` | `POST …/tor/fellowship/shadow` | Recuperación espiritual: cada héroe quita de 0 a 3 de Sombra. |
| `torAdvance` | `POST …/tor/fellowship/advance` | Gasta puntos de Habilidad y de Aventura en un héroe. |
| `torUndertaking` | `POST …/tor/fellowship/undertaking` | Elige una empresa. |
| `torFellowshipEnd` | `POST …/tor/fellowship/end` | Vuelve a la aventura. |
| `torCouncilStart` | `POST …/tor/council/start` | Empieza un consejo: qué piden, Resistencia y actitud, o dos opciones para la Tabla de Respuestas (§11). |
| `torCouncilEnd` | `POST …/tor/council/end` | Termina el consejo: fracaso o éxito con pesar cuando se acabó el tiempo; antes, retirarse. |
| `torMadness` | `POST …/tor/madness` | Ataque de locura de un héroe al límite: quita su Sombra y le da el siguiente Defecto de su Sendero (§12). |
| `torHardenWill` | `POST …/tor/harden-will` | Endurecer la voluntad: toda la Sombra de un héroe por una cicatriz. |
| `torQuestStart` | `POST …/tor/quest/start` | El Mecenas da una misión: la elegida, la del dado o la siguiente que no cumplieron (§13). |
| `torQuestEnd` | `POST …/tor/quest/end` | Termina la misión en curso: cumplida o abandonada. |
| `torRest` | `POST …/tor/rest` | Descanso Corto o Prolongado de toda la Compañía, con o sin refugio y con Comunidad gastada en Esperanza (§16). 422 en combate y en la Fase de Comunidad. |
| `torHarm` | `POST …/tor/harm` | Daño fuera de combate: frío, caída, fuego, asfixia o veneno (§16). |
| `torFocusHarm` | `POST …/tor/focus-harm` | Otro daño serio a un héroe: quienes lo tienen como Foco ganan 1 de Sombra (§14). 409 en solitario o si nadie lo tiene como Foco. |

Las jugadas responden `PlayResponse` más la `company` actualizada. Todas admiten `manualRolls` para dados físicos: d12 de Proeza (11 = Ojo, 12 = runa) y d6 de Éxito, en orden de tirada.

## 5. Decisiones de reglas

Son las respuestas a las preguntas abiertas de `content-private/tor/spec/open-questions.md`.

**Creación de héroes**

- Una competencia va a rango 2 (una de las dos de la cultura) y otra **distinta** a rango 1.
- Se permite un arma de pelea extra (daga, porra o garrote).
- La armadura es opcional.
- El +1 de los Montaraces (Reyes de los Hombres) se aplica antes de calcular los NO y los valores derivados.
- Solo hay un arma por competencia.
- El nivel de vida mínimo se aplica a armaduras y escudos. Hay prohibiciones por cultura: los Enanos no llevan gran arco, gran lanza ni gran escudo; los Hobbits tienen una lista cerrada de armas.

**Tiradas**

- La runa vale 10 en la suma y además es éxito automático.
- Solo cuenta el dado de Proeza que se conserva: para el Ojo de Mordor y para Fortuna/Mala Fortuna.
- **Ojo de Mordor:**
  - Suma +1 por un Ojo en una tirada de habilidad fuera de combate.
  - Suma los puntos de Sombra ganados fuera de combate.
  - No suben el Ojo las tiradas de tablas: Respuestas, Saber, Fortuna, viaje y Revelación.
  - No sube durante la Fase de Comunidad.
- **Fortuna y Mala Fortuna** son automáticas si la Compañía las usa (`useFortuneTables`, activado por defecto):
  - éxito con runa → Fortuna;
  - fallo con Ojo → Mala Fortuna.
  - El Ojo de la tabla de Fortuna da −1 al Ojo de Mordor; el de Mala Fortuna, +2.
- **Caza:** al alcanzar el Umbral de Caza se tira la Revelación automáticamente y el Ojo vuelve a su valor inicial.
- **Prueba de Sombra:** el Pavor se resiste con VALOR; la Codicia y la Hechicería, con SABIDURÍA. Un éxito quita 1 de la Sombra ganada, más 1 por cada icono.
- **Qué hacer con el resultado de una tirada de habilidad** (reglas básicas, pp. 17-19 y 130). La tirada no aplica nada más a la hoja: el resultado se narra. La tarjeta y el panel «¿Por qué?» lo dicen así:
  - **Éxito:** lo consigue. No hace falta preguntar nada más.
  - **Iconos:** cada uno compra una ventaja. La tarjeta las lista: descubrir algo, sin que lo noten, más rápido, llegar a más, un éxito más y cubrir a un compañero. La última se oculta si la Compañía tiene un solo héroe. Las ventajas se eligen al narrar; no se guardan.
  - **Fallo:** depende del **riesgo**, que se elige antes de tirar (`risk`; si falta, cuenta como normal):
    - normal: fallo sin más, o éxito con un contratiempo (a elección de quien juega);
    - arriesgada: fallo y además un problema nuevo;
    - temeraria: desastre.

    Si la mesa no sabe qué riesgo poner, «Que lo decidan los dados» pregunta a la Tabla de Respuestas si es un riesgo normal (probable): sí, normal; no, arriesgada; si sale el Ojo, temeraria. El libro no trae una tabla para esto: es un añadido propio.
  - Tras un fallo, «Intentarlo de otra forma» abre otra tirada con el mismo héroe y el mismo objetivo. Pide otra habilidad: es otro enfoque, y lo que salió mal sigue ahí.
  - Si viene detrás una Fortuna o una Mala Fortuna automática, la tarjeta de la tirada lo avisa, y la de Fortuna dice de qué tirada viene.
- **Protección:** el NO es la Herida del arma enemiga. Una armadura o un yelmo «Ajustado» restan 2 a ese NO, que equivale al +2 a la tirada.
- **Condiciones automáticas:**
  - Fatigado: Aguante ≤ Carga + Fatiga.
  - Abatido: Sombra + cicatrices ≥ Esperanza.
  - Desfavorecida en todo: Sombra ≥ Esperanza máxima.

**Viaje**

- La Fatiga de los sucesos de viaje **no** se aplica sola: se informa y la mesa la aplica con `updateTorHero`.
- Si hay un viaje activo y no hay papeles (pareja), el objetivo del suceso alterna entre héroes. Con 3-4 héroes lo eligen los papeles (§14).
- Con 2 o más héroes, el suceso sale de la tabla básica: la Fatiga es para todos, y la Desesperanza y la Visión alegre también.
- **Planear.** `updateTorCompany` con `journey: { from, to, season }`. Entre dos lugares de Eriador, la API traza la ruta y cuenta los hexágonos. Si alguno no está en el mapa, se dan `hexes` y `hardHexes`. Cambiar el origen o el destino empieza el viaje de nuevo; `journey: null` lo termina.
- **Tirada de Marcha.** Si falla, la Compañía avanza 2 hexágonos (1 en otoño o invierno); si tiene éxito, 3, y 1 más por icono. Los días suman 1 por hexágono, o 2 si es difícil. Sin viaje en marcha, o con el viaje terminado, responde 422.
- **Etapas** de 20 hexágonos como mucho. Al final de cada una, y al llegar, cada héroe tira VIAJAR para quitarse Fatiga.
- **Resolver el suceso.** El suceso deja en `journey.pending` la habilidad que pide, los dados del terreno y a quién le toca. `torRoll` con `resolveEvent: true` comprueba la habilidad y el héroe, suma esos dados y aplica la tabla:
  - un Contratiempo fallado suma 1 día al viaje y un Atajo logrado lo quita, sin hacer nada más;
  - lo que le pase al héroe (Herida, Sombra, Fatiga de más, Esperanza) se dice en la tarjeta y se apunta en la ficha, como el resto de la Fatiga.

  Otra Tirada de Marcha u otro suceso dejan atrás el pendiente.
- **A caballo.** `journey.mounted: true` si cabalga toda la Compañía: el total de días se divide entre dos y se redondea hacia arriba (p. 111). El medio día se guarda en `halfDay`, así que no se redondea en cada marcha. En las Zonas Peligrosas no se puede cabalgar.
- **Marcha forzada** (p. 111). `journey.forced: true`: medio día por hexágono, como a caballo, y 1 de Fatiga por día de marcha para cada héroe. La tarjeta de la Tirada de Marcha dice cuánta y trae un botón para aplicarla. No se combina con los caballos: elegir una cosa quita la otra.
- **Zonas Peligrosas** (p. 111). La mesa las marca en `journey.perils` con nombre, hexágonos y Peligro (de 1 a 6):
  - la Compañía se detiene en el primer hexágono de la zona, aunque la tirada dé para más;
  - no puede hacer otra Tirada de Marcha hasta vivir tantos sucesos como el Peligro (422);
  - después, la marcha se cuenta desde el primer hexágono de fuera;
  - su terreno es difícil (dos días por hexágono y un dado menos), salvo donde pase un camino.
- **A mano.** Los días, el hexágono, la estación y el paso (a pie, a caballo o en marcha forzada) se corrigen con `updateTorCompany`.
- El mapa, la ruta y su maqueta 3D: [doc 9 §6](09-graficos-3d.md#6-mapa-de-viaje-en-3d).

## 6. Tools MCP

Aparte de las tools de Mythic, que siguen disponibles:

| Tool | Para qué |
|---|---|
| `tor_how_to_play` | Guía de juego para el modelo. También está como recurso `gme://tor-guide` y como prompt `tor_session`, que retoma la partida donde quedó. |
| `tor_get_company` | Estado de la Compañía. |
| `tor_roll` | Tiradas del héroe, también la Tirada de Marcha (`march`) y la que resuelve un suceso de viaje (`resolveEvent`). |
| `tor_ask` | Tabla de Respuestas; admite probabilidades de Mythic. |
| `tor_lore` | Tabla del Saber. |
| `tor_journey_event` | Suceso de viaje, en el hexágono de la Compañía. |
| `tor_fortune` | Fortuna o Mala Fortuna. |
| `tor_eye` | Cambiar o reiniciar el Ojo. |
| `tor_revelation` | Episodio de Revelación. |
| `tor_update_hero` | Marcadores del héroe. |
| `tor_update_company` | Comunidad, región, fase y viaje (planear, corregir o terminar). |
| `tor_preview_hero` | Comprobar una construcción sin guardarla. |
| `tor_create_hero` | Crear un héroe. |
| `tor_retire_hero` | Retirar a un héroe de la Compañía, solo si el jugador lo pide. |
| `tor_milestone` | Dar un hito de experiencia. |
| `tor_fellowship_start` | Empezar una Fase de Comunidad (normal o Yule). |
| `tor_spiritual_recovery` | Quitar Sombra al empezar la Fase. |
| `tor_advance` | Gastar puntos de Habilidad y de Aventura. |
| `tor_undertaking` | Elegir una empresa. |
| `tor_fellowship_end` | Volver a la aventura. |
| `tor_council_start` | Empezar un consejo. |
| `tor_council_roll` | Presentación o Interacción en el consejo en curso. |
| `tor_council_end` | Elegir el final cuando se acaba el tiempo, o retirarse. |
| `tor_bout_of_madness` | Jugar el ataque de locura de un héroe al límite, después de narrarlo. |
| `tor_harden_will` | Endurecer la voluntad de un héroe antes de llegar al límite. |
| `tor_patron_quest` | Pedir una misión al Mecenas: tirar, elegir o la siguiente. |
| `tor_quest_end` | Terminar la misión en curso: cumplida o abandonada. |
| `tor_rest` | Descanso Corto o Prolongado de la Compañía. |
| `tor_harm` | Daño por frío, caída, fuego, asfixia o veneno. |
| `tor_focus_harm` | Otro daño serio al Foco de alguien: quienes lo tienen como Foco ganan 1 de Sombra. |
| `tor_combat_unadjust` | Quita el ajuste a mesa pequeña de un combate de una aventura de la biblioteca. |

Con una aventura de la biblioteca ([doc 13](13-aventuras-pre-hechas.md)): `tor_combat_start` acepta `book` (un combate del libro, ajustado a la mesa salvo `adjust: false`) y adversarios del libro por su clave en `foes`; `tor_council_start` acepta `book`; `tor_update_company` acepta `bookJourney`. Los héroes del libro se eligen al empezar.

El Foco se elige con `fellowshipFocus` en `tor_update_hero`; los papeles de viaje, con `journeyRoles` en `tor_update_company`; el apoyo, con `supportBy` en `tor_roll`. Una Virtud que se elige va en `virtue`, en las tiradas, los ataques, las tareas y los consejos. El resumen de la Compañía trae el Foco de cada héroe, los papeles, las Virtudes que puede elegir (`virtuesToChoose`), los usos gastados y los adversarios guardados (`savedFoes`).

Las tools generales del ciclo de la partida también sirven para The One Ring: `create_campaign` con `ruleset: "tor-strider"`, `start_adventure` tras la Fase de Comunidad, `read_events` y `retcon` de la Tabla de Respuestas y la del Saber ([doc 6](06-mcp.md#62-tools)). Para que la narración se oiga en la Mesa, Claude la publica con `gm_narrate` ([doc 8](08-voz-del-gm.md#0-lo-implementado)).

Cada resultado trae:

- el id de cada evento y la explicación en el idioma del usuario;
- una pista en inglés para que el modelo interprete el resultado;
- la Compañía resumida.

## 7. Pendiente

- Cinco Virtudes siguen siendo solo texto, entera o parcialmente (§15).
- Los descansos no cuentan los días que faltan para curar una Herida: se bajan a mano en la hoja.

## 8. Glosario de la Tierra Media

Para quien juega sin conocer el mundo de Tolkien: un glosario es/en de pueblos, lugares, personajes de la época, criaturas, objetos y lenguas, historia y términos del juego.

- **Fuentes**: la ambientación del libro básico (Eriador hacia el año 2965 de la Tercera Edad) y [Tolkien Gateway](https://tolkiengateway.net) para verificar y como «Leer más».
- **Redacción**: propia (política D1). Nombres en español de la traducción canónica, siempre con el original en inglés al lado.
- **Sin spoilers**: el mundo tal como lo conocen los héroes en 2965. Nada de lo que ocurre en El Señor de los Anillos. El enlace «Leer más» avisa de que la wiki sí puede contenerlos.
- **Código**: los datos están en `packages/content/src/tolkien/`, una carpeta por categoría en `data/`.
  - `searchTolkienGlossary` busca por nombre en ambos idiomas o por alias, sin tildes ni mayúsculas.
  - `findTolkienTerms` localiza nombres propios en un texto para enlazarlos. Exige mayúscula inicial y no enlaza términos del juego ni palabras comunes (`noLink`).
- **Web**: un botón «Glosario» abre un panel lateral con buscador, categorías y relacionados. Está en la Mesa de las campañas TOR, en la Compañía, en el creador de héroes y en la hoja.
- **Nombres enlazados**: en las tarjetas TOR (pregunta, contexto y pistas), los nombres del glosario llevan subrayado punteado. Al pulsarlos se abre una ficha emergente con la frase corta y «Ver en el glosario» (`GlossaryText`). En el creador, el paso de cultura ofrece «¿Quiénes son los…?».
- **MCP**: `tor_glossary` (query, category, locale, limit) es de solo lectura y devuelve las mismas entradas. Las instrucciones del servidor piden a Claude glosar en media frase, dentro de la narración, los nombres que un novato no conozca.

## 9. Combate (motor, API, MCP y web)

El combate sigue el libro básico y el modo Strider: posturas, adversarios del libro con sus estadísticas y habilidades terribles, golpes perforantes, Odio o Determinación y huida.

- **Estado**: un único combate activo por Compañía, en `system_state.combat` (rondas, posturas, Aguante, Odio/Determinación, heridas y quién está trabado con quién). El Aguante, la Esperanza, la Sombra y las Heridas de los héroes se guardan tras cada tirada.
- **Registro**: ocho acciones `systemRoll` nuevas (`combatStart`, `combatStance`, `combatAttack`, `combatFoeAttack`, `combatFell`, `combatRound`, `combatTask`, `combatEnd`), firmadas como el resto. El contenido las explica en lenguaje llano (es/en) y la Mesa las muestra con la tarjeta genérica de TOR.
- **Endpoints** (`/api/v1/adventures/:adventureId/tor/combat/…`): `start`, `stance`, `attack`, `foes` (actúan los adversarios), `task` (tareas de combate), `round` y `end`. Mismo `play()` que el resto: idempotencia, CSRF y roles de la mesa compartida.
- **Tools MCP**: `tor_adversaries`, `tor_combat_start`, `tor_set_stance`, `tor_attack`, `tor_combat_task`, `tor_adversary_attack`, `tor_combat_round`, `tor_combat_status` y `tor_combat_end`. La guía de `tor_how_to_play` explica a Claude el orden de una ronda: posturas → héroes por orden de postura → adversarios → ronda siguiente.
- **Adversarios propios, nombres y «Odio».** Al empezar, en el panel se inventan adversarios (`own-foe.ts`, `own-foe-form.tsx`): se copian los números de uno del libro y se cambian. Los del libro admiten nombre propio y, los orcos, un pueblo odiado, contra el que sus ataques son Favorecidos (p. 148). Con «Guardarlo para otros combates», el inventado queda en la Compañía (`ownFoes`, hasta 30) y sale en la lista al empezar el siguiente; desde ahí se agrega o se olvida. Si se guarda otro con el mismo nombre, lo reemplaza.
- **Sitio estrecho.** Al empezar se marca si el combate es bajo tierra o dentro de un edificio (`cramped`): hay Virtudes que solo sirven ahí y otras que solo sirven al aire libre.
- **A dos manos** (p. 47). La espada larga, la lanza y el hacha de asta larga van a dos manos si el héroe no lleva escudo: hieren más y el Golpe fuerte suma 1. Se puede desmarcar, por ejemplo si lleva una antorcha.
- **Iconos.** Cada icono de un ataque que acierta compra un daño especial. El orden se elige **antes** de tirar, para que la tirada se resuelva y se firme de una vez; si no se elige, la app busca el Golpe Perforante o el mayor daño. Solo se ofrecen los que sirven con esa arma (`heroSpecialsFor`).
- **Web**: el botón «Combate» de la Mesa abre un panel (`apps/web/src/table/tor/combat-panel.tsx`) para empezar un combate con adversarios del libro y jugarlo entero (posturas, ataques, tareas, huida, turno de los enemigos, rondas y final), con una frase en cada control que explica qué hace. El campo de batalla 2D es un componente aparte (`CombatStage`) que solo recibe la foto del combate. Con los efectos 3D encendidos, `CombatStageView` lo cambia por un tablero con miniaturas ([doc 9 §5](09-graficos-3d.md#5-combate-en-3d)) sin tocar los controles, y el 2D queda para los lectores de pantalla.

## 10. Experiencia y Fase de Comunidad

Así sube de nivel un héroe: gana puntos con hitos durante la aventura y los gasta entre aventuras, en la Fase de Comunidad. Las reglas vienen de Strider Mode (hitos, p. 7) y del libro básico (Fase de Comunidad, pp. 118-123). Las decisiones de diseño están en [D17](04-decisiones-abiertas.md#d17).

**Hitos.** En el modo Strider la experiencia no se da por sesión: cada escena o desafío importante da un hito, que ganan todos los héroes presentes.

- Hay 10 hitos, cada uno con sus puntos de Habilidad y de Aventura; «Lograr un objetivo personal» es de un solo héroe.
- La tarjeta del feed propone uno cuando toca y la mesa lo confirma con «Dar el hito»:
  - fin de un viaje → «Completar un viaje importante»;
  - suceso de viaje que pide escena → «Afrontar un Encuentro Notable»;
  - fin de un combate → «Sobrevivir a un combate peligroso»;
  - Episodio de Revelación → «Afrontar un Episodio de Revelación»;
  - fin de un consejo → «Participar en un Consejo»;
  - misión de Mecenas pedida → «Aceptar la misión de un Mecenas», y cumplida → «Cumplir la misión de un Mecenas» (§13). La tarjeta de «Visitar a un Mecenas» ofrece pedirle una misión.
- La herramienta «Hito» los da a mano. Si la escena ya tuvo uno, avisa, pero no lo impide.

**Fase de Comunidad.** Se abre con la herramienta «Comunidad» o, entre escenas, con el aviso que sale sobre la pregunta. Es un panel lateral, como el de «Viaje», con estos pasos:

1. **Empezar.** Fase normal (de 7 a 120 días) o de Yule (el invierno). El descanso se aplica solo:
   - Esperanza: +CORAZÓN, o toda en Yule; los Montaraces, como mucho la mitad de CORAZÓN.
   - Aguante, Fatiga y heridas, con un Descanso Prolongado por día en un refugio seguro.
   - En Yule, además, +INGENIO puntos de Habilidad y un año más de edad.
2. **Recuperación espiritual.** La mesa dice cuánto estorbó la aventura a la Sombra (0 a 3) y cada héroe quita esa Sombra; los Elfos, como mucho 1. Las cicatrices no se van así.
3. **Mejoras.** Las habilidades cuestan puntos de Habilidad. Las competencias, VALOR y SABIDURÍA cuestan puntos de Aventura. Los precios por nivel son 4, 8, 12, 20, 26 y 30, hasta el 6. En cada Fase, como mucho:
   - un rango por habilidad y por competencia;
   - VALOR o SABIDURÍA, no los dos. VALOR trae una Recompensa para una pieza del equipo; SABIDURÍA, una Virtud de la lista.
4. **Empresas.** En una Fase normal, una para la Compañía. En Yule, una por héroe. En los dos casos se suma una gratuita si alguien tiene la vocación que la permite. Están todas:
   - Reunir rumores: tira la Tabla del Saber.
   - Curar cicatrices: 5 puntos de Aventura por cicatriz.
   - Visitar a un Mecenas: puede quedar como Mecenas de la Compañía.
   - Estudiar mapas: +1 al dado de Proeza de los sucesos de viaje.
   - Criar un heredero: aporta a su reserva.
   - Contar una historia: cambia un rasgo.
   - Fortalecer la Comunidad: +1 a la Comunidad.
   - Estudiar objetos mágicos.
   - Escribir una canción: entra en la lista de canciones.
5. **Volver a la aventura.** El Ojo vuelve a su valor inicial y las canciones se pueden cantar otra vez.

**Efectos.** Los efectos con número se aplican en la hoja, en las tiradas y en el combate:

- Virtudes: Esperanza y Aguante máximos, Parada, Destreza (baja un NO) y Maestría (dos habilidades Favorecidas). Algunas culturales afectan al descanso o a la Comunidad.
- Recompensas: todas tienen número. En armaduras y escudos cambian el NO de Protección, la Carga o la Parada; en armas, el daño, la herida y el umbral del golpe perforante.

Las Virtudes que cambian una tirada, un combate, un viaje o un descanso: §15.

**Canciones.** Cada canción se canta una vez por aventura con una tirada de CANTAR. La lista está en el panel de la Compañía, con un botón para marcarla como cantada.

**Heredero.** La empresa «Criar un heredero» llena una reserva de hasta 20 puntos. Con 10 o más, la hoja del héroe ofrece «Crear heredero»:

- El heredero se crea con el asistente y ocupa el lugar del padre: mismo jugador, mismo puesto en la mesa.
- Gasta la reserva en lugar de los 10 puntos de experiencia previa.
- Hereda el nivel de vida y recibe como Favorecida una habilidad Favorecida del padre.
- Hereda una pieza con Recompensas con 15 puntos de reserva, o dos con 20.

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/advancement.ts` |
| Explicaciones | `packages/content/src/tor/fellowship-explain.ts` |
| Casos de uso | `torMilestone`, `torFellowshipStart`, `torFellowshipShadow`, `torAdvance`, `torUndertaking` y `torFellowshipEnd` en `apps/api/src/modules/tor/service.ts` |
| Web | `apps/web/src/table/tor/fellowship-panel.tsx` |
| Prueba e2e | `e2e/tests/fase-comunidad.spec.ts` |

## 11. Consejos

Un consejo es una escena en la que la Compañía pide algo a alguien poderoso o desconfiado. Las reglas vienen del libro básico (pp. 104-108) y de Strider Mode (p. 15), que reparte las decisiones del Maestro del Saber entre la mesa y la Tabla de Respuestas. Las decisiones de diseño están en [D18](04-decisiones-abiertas.md#d18).

1. **Empezar.** La mesa dice qué piden y a quién, y elige:
   - la **Resistencia**: 3 si la petición es razonable, 6 si es audaz y 9 si es descabellada;
   - la **actitud** de la audiencia: reacia (un dado menos en cada tirada de Interacción), abierta o amistosa (un dado más).

   Si la mesa duda, marca una opción como probable y elige otra; la Tabla de Respuestas, con probabilidad «Probable», decide entre las dos.
2. **Presentación.** El portavoz tira, normalmente, Presencia, Cortesía o Acertijos. El tiempo, es decir, las tiradas de Interacción que tendrán, es igual a la Resistencia y, si sale bien, suma una por icono. Si sale mal, el tiempo no cambia, pero quedarse cortos será un desastre.
3. **Interacción.** Cada héroe habla y tira la habilidad que pegue con lo que dice (Alentar, Perspicacia, Persuadir, Acertijos, Canto…). Cada éxito suma 1 y cada icono, 1 más. Si el discurso toca lo que de verdad le importa a la audiencia, el panel deja sumar 1 o 2 dados (libro básico, p. 107).
4. **Final.**
   - Llegar a la Resistencia: **éxito**. El consejo se cierra solo.
   - Se acaba el tiempo sin ningún éxito, o tras una mala Presentación: **desastre**. También se cierra solo.
   - Se acaba el tiempo con algún éxito: la mesa elige entre **fracaso** y **éxito con pesar**. Con pesar, la app tira la Tabla del Saber para inspirar el precio.
   - Antes de que se acabe el tiempo, la Compañía puede **retirarse**: es un fracaso.

La tarjeta del final sugiere el hito «Participar en un consejo». Mientras dura un consejo no se puede empezar un combate ni la Fase de Comunidad.

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/council.ts` (`startCouncil`, `councilRoll`, `endCouncil`) |
| Estado | `system_state.council`; las tiradas son `torRoll` con `council: true`, que guardan el progreso en el valor (`council`) |
| Explicaciones | `packages/content/src/tor/council-explain.ts` y las reglas `TOR.COUNCIL.*` |
| Casos de uso | `torCouncilStart`, `torRoll` y `torCouncilEnd` en `apps/api/src/modules/tor/service.ts` |
| MCP | `tor_council_start`, `tor_council_roll` y `tor_council_end`; el resumen de la Compañía trae el consejo y qué toca |
| Web | `apps/web/src/table/tor/council-panel.tsx`: herramienta «Consejo», aviso en la Mesa y panel lateral |
| Prueba e2e | `e2e/tests/consejo.spec.ts` |

## 12. Sombra, locura y Sendero de la Sombra

La Sombra llega por Pavor, Codicia, Hechicería y Fechorías (libro básico, pp. 137-141). Cuando los puntos de Sombra más las cicatrices llegan a la Esperanza máxima, todas las tiradas del héroe son Desfavorecidas. Las decisiones de diseño están en [D18](04-decisiones-abiertas.md#d18).

1. **Endurecer la voluntad.** Antes de llegar al límite, un héroe puede cambiar toda su Sombra por una sola cicatriz (p. 137). Las cicatrices solo se curan en la Fase de Comunidad.
2. **Al borde de la locura.** La Mesa y la hoja del héroe lo avisan. La mesa, o Claude, narra cómo pierde el control un momento y hace algo de lo que luego se arrepentirá, y lo confirma con un botón. Para inspirarla, el panel muestra:
   - de dónde vino la última Sombra (si una tirada de Sombra lo dejó anotado, viene ya elegido);
   - una idea de ataque según ese origen: miedo (Pavor), codicia (Codicia), ira (Fechoría), traición (Hechicería) o, si no se sabe, una agresión contra quien esté más cerca;
   - el Defecto que va a ganar.
3. **El ataque.** La app quita la Sombra (las cicatrices se quedan), quita el estado Desfavorecida y añade el siguiente Defecto del Sendero de su vocación. Cada Sendero tiene cuatro Defectos, en orden.
4. **Defectos en las tiradas.** Si un Defecto empeora lo que intenta el héroe, la mesa lo marca al tirar («Le afecta un Defecto») y la tirada es Desfavorecida (p. 141). Claude hace lo mismo con `flaw` en `tor_roll`.
5. **Caer ante la Sombra.** Con los cuatro Defectos, la próxima vez que la Sombra llega al límite el héroe sale del juego (p. 140). Quien termina la Fase de Aventuras al borde de la locura, sin jugar su ataque, también deja la Compañía (p. 139). En los dos casos la app avisa y ofrece retirar al héroe o crear a su heredero; nunca borra a nadie por su cuenta. En la Fase de Comunidad ya no hay ataque de locura (409).

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/madness.ts` (`boutOfMadness`, `hardenWill`, `atMadness`, `shadowPathComplete`) |
| Estado | `hero.state.flaws`, `shadow` y `shadowScars`; el ataque y el endurecimiento son eventos `systemRoll` |
| Explicaciones | `packages/content/src/tor/madness-explain.ts`, las reglas `TOR.MADNESS` y `TOR.HARDEN_WILL` y las descripciones de Defectos y ataques en `names.ts` |
| Casos de uso | `torMadness`, `torHardenWill` y `torRoll` (con `flaw`) en `apps/api/src/modules/tor/service.ts` |
| MCP | `tor_bout_of_madness` y `tor_harden_will`; el resumen de cada héroe trae su Sendero, sus Defectos y, si está al límite, qué toca |
| Web | `apps/web/src/table/tor/shadow-panel.tsx`: herramienta «Sombra», aviso en la Mesa y panel lateral; la casilla del Defecto está en la tirada |
| Prueba e2e | `e2e/tests/locura.spec.ts` |

## 13. Misiones de Mecenas

Strider Mode (pp. 5-7) da a cada Mecenas seis misiones que encajan con lo que persigue. Sirven para empezar una campaña, al visitar al Mecenas en la Fase de Comunidad o como siguiente objetivo. Los textos son de redacción propia (§1): el encargo y sus preguntas abiertas. Las decisiones de diseño están en [D18](04-decisiones-abiertas.md#d18).

1. **Pedirla.** En el panel «Misión», la mesa elige Mecenas y, de sus seis misiones:
   - elige una;
   - tira un dado de Éxito (d6);
   - o acepta la siguiente que aún no cumplió.

   Si la Compañía no tiene Mecenas, el que da la misión pasa a serlo, con su bono de Comunidad. La tarjeta de la empresa «Visitar a un Mecenas» también abre el panel.
2. **Las preguntas.** La mesa imagina cómo se la encarga el Mecenas y responde a sus preguntas. Cada pregunta tiene un botón para inspirarla con la Tabla del Saber; las de sí o no van a la Tabla de Respuestas. Si hay que viajar, deciden el destino. Lo que vayan sabiendo se apunta en las notas de la misión.
3. **Una a la vez.** La misión en curso se ve en un aviso de la Mesa y en el resumen de Claude. Para pedir otra hay que terminarla antes.
4. **Terminarla.** Cumplida, queda apuntada (y «la siguiente» la salta); abandonada, no cuenta. Las tarjetas sugieren los hitos «Aceptar la misión de un Mecenas» al pedirla y «Cumplir la misión de un Mecenas» al cumplirla.

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/patron.ts` (`patronQuest`, `endQuest`) |
| Estado | `system_state.quest` (Mecenas, misión y notas) y `system_state.questsDone` |
| Textos y explicaciones | `packages/content/src/tor/quests.ts`, `quest-explain.ts` y las reglas `TOR.QUEST.*` |
| Casos de uso | `torQuestStart` y `torQuestEnd` en `apps/api/src/modules/tor/service.ts`; las notas, con `questNotes` en `updateTorCompany` |
| MCP | `tor_patron_quest` y `tor_quest_end`; las notas, con `questNotes` en `tor_update_company`; el resumen de la Compañía trae la misión, sus preguntas y qué toca |
| Web | `apps/web/src/table/tor/quest-panel.tsx`: herramienta «Misión», aviso en la Mesa y panel lateral |
| Prueba e2e | `e2e/tests/mision.spec.ts` |

## 14. Foco de Comunidad y papeles de viaje

Reglas básicas (pp. 20-21, 55, 108-111) y Strider Mode (p. 5). En solitario no hay ni Foco ni papeles. Las decisiones de diseño están en [D18](04-decisiones-abiertas.md#d18).

**Foco de Comunidad** (2 o más héroes)

- Cada héroe elige en su hoja a otro de la Compañía como Foco. La hoja dice también quién lo tiene a él como Foco.
- **Apoyo.** En una tirada de habilidad, otro héroe gasta 1 de Esperanza y quien tira suma 1 dado de Éxito, o 2 si es su Foco. Solo apoya uno, y no a sí mismo. La tarjeta lo apunta.
- **Sombra por el Foco.** Si el Foco queda Herido en combate o sufre un ataque de locura, quienes lo tienen como Foco ganan 1 de Sombra sin prueba: la app lo aplica sola. Para otro daño serio (una herida de viaje, una captura…) está el botón del panel «Sombra» (`torFocusHarm`). Fuera de combate y de la Fase de Comunidad, esa Sombra sube el Ojo; la de una herida en combate, no.
- Marcar Herido a mano en la hoja no lo dispara: para eso, el botón.
- Al retirar a un héroe, quien lo tenía como Foco se queda sin él.

**Papeles de viaje** (3-4 héroes)

- Guía (VIAJAR), Cazador (CAZA), Vigía (ALERTA) y Explorador (EXPLORAR). Un único Guía; cada papel con al menos un héroe y cada héroe con al menos uno.
- Se reparten al preparar el viaje. La app propone el reparto que suma más rango en las habilidades de cada papel y recuerda el último.
- La Tirada de Marcha la hace el Guía.
- En cada suceso, un dado de Éxito elige el papel: 1-2 Exploradores, 3-4 Vigías, 5-6 Cazadores. La tirada del suceso usa la habilidad de ese papel y la hace uno de quienes lo tienen.
- Sin papeles válidos, la API responde 422 y el panel pide repartirlos.

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/focus.ts` (`support`, `focusShadow`); papeles y propuesta en `journey.ts`; el dado del papel en `journeyEvent` (`strider.ts`) |
| Estado | `state.fellowshipFocus` de cada héroe y `system_state.journeyRoles` |
| Explicaciones | `packages/content/src/tor/focus-explain.ts` y las reglas `TOR.SUPPORT`, `TOR.FOCUS.SHADOW` y `TOR.JOURNEY.TARGET` |
| Casos de uso | `torRoll` (`supportBy`, el Guía), `torJourneyEvent`, `torFocusHarm` y `focusShadowFor` en `apps/api/src/modules/tor/service.ts` |
| MCP | `tor_focus_harm`; `supportBy`, `fellowshipFocus` y `journeyRoles` en sus tools |
| Web | `apps/web/src/table/tor/roles-panel.tsx` (papeles, en el panel «Viaje»); el apoyo en la tirada; el Foco en la hoja; el botón en el panel «Sombra» |
| Prueba e2e | `e2e/tests/foco.spec.ts` |

## 15. Virtudes en juego

Reglas básicas (pp. 81-89). Las Virtudes que solo suben un número ya están en la hoja (§10). El resto funciona de tres maneras. Las decisiones de diseño están en [D30](04-decisiones-abiertas.md#d30).

**Se aplican solas.** La tarjeta de la tirada dice cuál contó.

| Cuándo | Virtudes |
|---|---|
| Pruebas de Sombra | Espíritu indomable, Fuerza de voluntad, Contra lo invisible (un dado más si la causa un espíritu: casilla `spirit`) |
| Gastar Esperanza | Valiente en un apuro y Oscuridad para asuntos oscuros (casilla `dark`): da 2 dados en lugar de 1 |
| Combate | Matadragones, Puntería certera, Destello de ira, Disparo feroz, Duro como la piedra, Gente pequeña, El camino de Durin (solo en sitio estrecho), Duro como raíces viejas (gravedad de la Herida), Desafío (Aguante al terminar) y Alto destino (una sola vez) |
| Viaje | Aguante del Montaraz (sin Fatiga) y Memoria de los Días Antiguos (sucesos como en Tierra Fronteriza) |
| Consejo | Amistoso y familiar |
| Descanso | Cram, Sueños élficos, El arte de fumar y Duro como raíces viejas |

**Las elige el jugador al tirar**, una por tirada, en «Usar una Virtud». Solo salen las que sirven en ese momento.

| Virtud | Efecto | Límite |
|---|---|---|
| Valor desesperado | 1 de Esperanza y 1 de Sombra: 2 dados | Ninguno |
| ¡Elbereth Gilthoniel! | 1 de Esperanza: 2 dados | Tantas como la SABIDURÍA, por Fase de Aventuras |
| El lenguaje de las aves | 1 de Esperanza: 2 dados | Una por combate, consejo y viaje; nunca en sitio estrecho |
| Hechizos rotos | 1 de Esperanza: éxito mágico | Una habilidad por atributo; queda marcada la primera vez que se usa |
| Caminos de lo salvaje | 1 de Esperanza: éxito mágico | EXPLORAR, CAZA y VIAJAR |
| ¡Baruk Khazâd! | Ataque Favorecido | Una por combate, en postura Adelantada |
| Amigo de los Enanos | El público cuenta como Amistoso en esa tirada | Interacción de un consejo, si el público son Enanos |
| Extraño como noticias de Bree | Con éxito, tira la Tabla del Saber para inventar un rumor | Una por Fase de Comunidad, con PERSPICACIA o ACERTIJOS |

En un éxito mágico los dados solo dicen los iconos. Las cinco que gastan Esperanza ya la incluyen: no se suma otra.

**Dan una acción secundaria.** Con ¡Baruk Khazâd!, Realeza revelada, Arquería letal o Amigo de los Enanos, la tarea de combate se puede hacer además de atacar («Hacerlo además de atacar»). Tras Realeza revelada, en la ronda siguiente la Esperanza da 2 dados a toda la Compañía.

**Siguen siendo texto:** Heredero de Arnor, El arte de desaparecer, Presciencia de su linaje (para repetir los dados, la mesa puede volver atrás con «Corregir» y tirar otra vez), el segundo Foco de Tres son compañía y el papel de viaje de más de Caminos de lo salvaje.

**Dónde está.**

| Capa | Ubicación |
|---|---|
| Motor | `packages/engine/src/tor/virtues.ts`; las del combate, en `combat.ts`; las del descanso, en `rest.ts` |
| Estado | `virtueUses` y `brokenSpells` en `state` del héroe; `highDestiny` en `advancement`; `cramped` e `inspiredRound` en el combate |
| Explicaciones | `packages/content/src/tor/virtue-explain.ts` y la regla `TOR.VIRTUE` |
| Web | `apps/web/src/table/tor/virtue-state.ts` (qué sale y cuándo) y `roll-help.tsx` (el selector y la casilla de Esperanza); los usos, en la hoja |
| Pruebas | `tor-virtues` en el motor, la API y la web; `e2e/tests/tor-completo.spec.ts` |

## 16. Descansos y daño fuera de combate

**Descansar** (reglas básicas, p. 71). El botón «Descansar» de la Mesa enseña lo que recupera cada héroe antes de confirmar.

| | Héroe sano | Héroe Herido |
|---|---|---|
| Descanso Corto (una hora) | Aguante igual a su FUERZA | Nada |
| Descanso Prolongado (una noche) | Todo el Aguante | Aguante igual a su FUERZA |

- En un Descanso Prolongado, quien está a 0 de Esperanza recupera 1.
- En un lugar seguro, el Prolongado quita además 1 de Fatiga (p. 111).
- Cada punto de Comunidad que se gaste devuelve 1 de Esperanza a un héroe.
- No se puede descansar en combate ni en la Fase de Comunidad, que ya trae su descanso.

**Daño** (p. 134). El botón «Daño» tira por lo que no viene de una pelea. El dado de Proeza dice cuánto Aguante se pierde: con la runa el héroe sale ileso y con el Ojo lo pierde todo.

- **Gravedad.** Moderado: dos dados y cuenta el que menos duele. Severo: un dado. Atroz: dos dados y cuenta el que más duele.
- **A 0 de Aguante**, una caída o el fuego dejan al héroe Herido; el frío, la asfixia y el veneno, moribundo.
- **Mientras dure el peligro** se tira otra vez: el frío cada media hora, el fuego y la asfixia cada ronda, el veneno al acabar el día. La tarjeta lo recuerda.

**Dónde está.** `packages/engine/src/tor/rest.ts`, `packages/content/src/tor/rest-explain.ts`, `torRest` y `torHarm` en `apps/api/src/modules/tor/service.ts` y `apps/web/src/table/tor/rest-panel.tsx`.
