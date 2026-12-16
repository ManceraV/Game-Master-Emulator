import type { GlossaryTexts } from './meta.ts';

/** Glosario en español (redacción propia). */
export const GLOSSARY_ES: GlossaryTexts = {
  'fate-question': {
    term: 'Pregunta de Destino',
    summary: 'Una pregunta de sí o no al oráculo cuando no sabes qué pasa.',
    body: `Cuando la respuesta a una duda importa y no la tienes clara, se la preguntas al oráculo en forma de sí o no: «¿Hay alguien en la cripta?».

Eliges la probabilidad según lo que sabes y tiras. El resultado puede ser Sí, No o una de sus versiones excepcionales. Interpretarlo es cosa tuya: la app solo te da la respuesta y el porqué.

Si la respuesta es obvia o no importa, no hace falta preguntar: sigue lo que esperas.`,
  },
  odds: {
    term: 'Probabilidad',
    summary: 'Lo probable que te parece un Sí antes de tirar, de Imposible a Seguro.',
    body: `Hay nueve probabilidades: Imposible, Casi imposible, Muy improbable, Improbable, 50/50, Probable, Muy probable, Casi seguro y Seguro.

Elige la que encaje con la ficción, no con lo que te gustaría que pasara. Si dudas entre dos, quédate con 50/50 o con la más cercana a tu expectativa.

Junto a cada probabilidad la app muestra el porcentaje de Sí con el Caos actual.`,
  },
  'fate-chart': {
    term: 'Tabla del Destino',
    summary: 'Cruza probabilidad y Caos para dar los umbrales del d100.',
    body: `La Tabla del Destino da, para cada probabilidad y Factor de Caos, tres números: hasta dónde un d100 es Sí excepcional, hasta dónde es Sí y desde dónde es No excepcional.

Tiras el d100 y comparas. Con más Caos los umbrales suben y el Sí es más fácil; con menos, el mundo se resiste más.`,
  },
  'fate-check': {
    term: 'Tirada del Destino',
    summary: 'Alternativa a la tabla: 2d10 más modificadores.',
    body: `En lugar de consultar una tabla, tiras 2d10 y sumas un modificador por la probabilidad y otro por el Factor de Caos.

- 11 o más: Sí (de 18 a 20, Sí excepcional).
- 10 o menos: No (de 2 a 4, No excepcional).

Si los dos dados salen iguales y su valor no supera el Caos, ocurre además un Evento Aleatorio.`,
  },
  'exceptional-answers': {
    term: 'Respuestas excepcionales',
    summary: 'Un Sí o un No que van más allá de lo esperado.',
    body: `El Sí excepcional confirma tu expectativa y la supera: la puerta no solo está abierta, también está desatendida.

El No excepcional la contradice con fuerza: o pasa lo contrario, o lo siguiente más esperable con más intensidad.

Úsalos para dar color a la escena sin perder la lógica de la ficción.`,
  },
  'chaos-factor': {
    term: 'Factor de Caos',
    summary: 'Un número del 1 al 9 que mide cuánto se descontrola la historia.',
    body: `El Factor de Caos refleja lo agitada que está la aventura. Empieza en 5 y cambia al cerrar cada escena: sube si tu PJ no tuvo el control y baja si lo tuvo.

Un Caos alto hace más probables los Sí, las escenas alteradas o interrumpidas y los Eventos Aleatorios. Un Caos bajo da una historia más ordenada.

Nunca baja de 1 ni sube de 9.`,
  },
  'chaos-flavors': {
    term: 'Variantes de caos',
    summary: 'Caos medio, bajo o nulo: el Caos pesa menos en las respuestas.',
    body: `Estas variantes comprimen el efecto del Factor de Caos al consultar la Tabla o la Tirada del Destino, para historias más previsibles.

Solo afectan a las respuestas. Los Eventos Aleatorios y la prueba de escena siguen usando el Caos real.`,
  },
  'random-event': {
    term: 'Evento Aleatorio',
    summary: 'Algo inesperado que entra en la historia.',
    body: `Un Evento Aleatorio aparece cuando una Pregunta de Destino sale doble dentro del Caos, cuando una escena se interrumpe o cuando lo pides tú.

Se compone de un contexto (lo que estaba pasando), un foco (de qué trata) y un significado (dos palabras de inspiración). Juntos te dan una pista; la interpretación es tuya.`,
  },
  'event-focus': {
    term: 'Foco del evento',
    summary: 'De qué trata un Evento Aleatorio: un PNJ, un hilo, tu PJ…',
    body: `El foco se tira en una tabla y apunta a una parte de la historia: un PNJ nuevo, la acción de un PNJ, el avance o alejamiento de un hilo, algo bueno o malo para tu PJ, un suceso lejano o el contexto actual.

Si el foco necesita una lista que está vacía, se cambia a Contexto actual. Según los ajustes, a veces puedes elegirlo en lugar de tirarlo.`,
  },
  'meaning-tables': {
    term: 'Tablas de Significado',
    summary: 'Pares de palabras al azar para inspirar la interpretación.',
    body: `Las Tablas de Significado dan dos palabras: Acciones (verbo y tema), Descripciones (cómo y de qué manera) o una tabla temática de Elementos (lugares, personajes, objetos…).

No son instrucciones: léelas a la luz de la escena y quédate con la primera idea que encaje. En una tabla de Elementos, si sale dos veces la misma palabra, esa idea pesa el doble.`,
  },
  lists: {
    term: 'Listas',
    summary: 'Hilos y personajes de la aventura, con pesos y secciones.',
    body: `Cada lista tiene 25 renglones en cinco secciones de cinco. Un elemento importante puede ocupar hasta tres renglones, y así sale más al tirar.

- Al tirar se elige primero la sección y luego el renglón.
- Si cae en un renglón vacío o tachado, eliges tú (o se repite).
- Cuando la lista se llena, se limpia y se rehace más corta.

En una historia grande puedes tener varias listas del mismo tipo, por ejemplo «Ciudad» y «Mazmorra». Solo una de cada tipo está en uso: la que usan los eventos al azar y la que editas al cerrar la escena.`,
  },
  'threads-list': {
    term: 'Lista de Hilos',
    summary: 'Los objetivos y tramas abiertas de tu aventura.',
    body: `Un hilo es algo que tu PJ quiere conseguir o resolver: rescatar a alguien, encontrar un objeto, descubrir un secreto.

Los Eventos Aleatorios que mueven o cierran un hilo tiran en esta lista. Al cerrar cada escena puedes reforzar los hilos que han importado y tachar los que ya no cuentan.`,
  },
  'characters-list': {
    term: 'Lista de Personajes',
    summary: 'Los PNJ y fuerzas que importan en la aventura.',
    body: `Aquí van los personajes no jugadores, grupos u organizaciones con peso en la historia. Tu PJ no se apunta aquí.

Los Eventos Aleatorios de PNJ tiran en esta lista para saber a quién afectan. Refuerza a los que aparecen a menudo y tacha a los que salen de escena para siempre.`,
  },
  'first-scene': {
    term: 'Primera escena',
    summary: 'Cómo arrancar la aventura: idea propia, evento, palabras o 4W.',
    body: `La primera escena no se prueba contra el Caos. Puedes empezar con tu propia idea, con un Evento Aleatorio, con pares de palabras de las Tablas de Significado o con 4W: una palabra para quién, qué, dónde y por qué.

Es buen momento para apuntar los primeros hilos y personajes en las listas.`,
  },
  'expected-scene': {
    term: 'Escena Esperada',
    summary: 'La escena que imaginas que viene a continuación.',
    body: `Antes de cada escena piensas cómo empezará según lo ocurrido y tiras 1d10 contra el Factor de Caos.

Si el dado supera el Caos, la escena empieza como esperabas. Si no, sale Alterada (impar) o Interrumpida (par).`,
  },
  'altered-scene': {
    term: 'Escena Alterada',
    summary: 'La escena esperada, pero con algo distinto.',
    body: `Cuando la prueba sale impar dentro del Caos, la escena cambia en algo importante. Lo más sencillo es tomar la siguiente expectativa más probable.

Si no se te ocurre nada, la Tabla de Ajuste de Escena propone un cambio concreto, o puedes usar una Pregunta de Destino o las Tablas de Significado.`,
  },
  'interrupt-scene': {
    term: 'Escena Interrumpida',
    summary: 'Algo inesperado sustituye a la escena que esperabas.',
    body: `Cuando la prueba sale par dentro del Caos, la escena esperada no ocurre: un Evento Aleatorio marca cómo empieza en su lugar.

Es la forma en que la historia te lleva por caminos que no habías previsto.`,
  },
  'scene-adjustment-table': {
    term: 'Tabla de Ajuste de Escena',
    summary: 'Un d10 que propone cómo alterar una escena.',
    body: `La tabla sugiere quitar o añadir un personaje o un objeto, o reducir o intensificar una actividad. Con 7–10 se hacen dos ajustes.

- Si un ajuste no tiene sentido en la escena, se repite.
- Si los dos ajustes se contradicen, se queda el primero.`,
  },
  bookkeeping: {
    term: 'Cierre de escena',
    summary: 'La contabilidad al terminar cada escena.',
    body: `Al cerrar una escena:

1. Escribe un resumen para el diario.
2. Actualiza las listas: añade lo nuevo, refuerza lo importante y tacha lo que ya no cuenta.
3. Indica si tu PJ tuvo el control: el Factor de Caos sube o baja en consecuencia.

Después piensas cómo empieza la siguiente escena.`,
  },
  'npc-behavior': {
    term: 'Comportamiento de PNJ',
    summary: '«¿Hace el PNJ lo que espero?» como Pregunta de Destino.',
    body: `Si no está claro qué hará un PNJ, formula lo que esperas como pregunta. Con Sí lo hace; con Sí excepcional, con más intensidad; con No, hace lo siguiente más esperable; con No excepcional, lo contrario o algo más fuerte.

Si además sale un Evento Aleatorio, el PNJ hace algo extra: tira en las Tablas de Significado para descubrir qué.`,
  },
  'npc-statistics': {
    term: 'Estadísticas de PNJ',
    summary: 'Para estimar una característica de un PNJ.',
    body: `Propones el valor que esperas y preguntas si el PNJ lo tiene. El Sí lo mantiene, el Sí excepcional lo sube un cuarto, el No lo baja un cuarto y el No excepcional lo deja a la mitad.

Un Evento Aleatorio indica algo especial relacionado con esa característica.`,
  },
  'rpg-rule': {
    term: 'Pregunta como regla del juego',
    summary: 'Cuando el oráculo hace de regla que tu sistema no tiene.',
    body: `A veces usas una Pregunta de Destino para resolver algo que tu juego no cubre. En ese caso el Factor de Caos de la aventura no debe influir: se trata como un 5 neutro y los Eventos Aleatorios se ignoran salvo que tengan sentido.

Si tu juego no usa grados de éxito, puedes tratar los excepcionales como un Sí o un No normales.`,
  },
  'progress-track': {
    term: 'Marcador de progreso',
    summary: 'Mide el avance de un hilo largo hasta su conclusión.',
    body: `Un hilo largo puede tener un marcador de 10, 15 o 20 puntos dividido en fases de cinco. Los avances suman puntos y cada fase debería tener un Punto crítico; si no lo tiene, el marcador lo provoca.

Mientras el marcador está activo, el hilo no puede cerrarse por accidente. Cuando la investigación se atasca, una Prueba de descubrimiento puede hacerlo avanzar.`,
  },
  'keyed-scenes': {
    term: 'Escenas programadas',
    summary: '«Si pasa X, entonces ocurre Y», preparado por ti.',
    body: `Defines un disparador (un contador de escenas, una tirada o ambos) y lo que ocurrirá cuando se cumpla. Al cerrar cada escena se revisan los contadores.

Cuando se dispara, el evento entra en la escena siguiente, sea Esperada, Alterada o Interrumpida.`,
  },
  'peril-points': {
    term: 'Puntos de Peligro',
    summary: 'Unos pocos puntos para esquivar un final abrupto.',
    body: `Cuando un resultado acabaría la aventura de golpe, puedes gastar un Punto de Peligro para que ocurra algo menos grave.

Son pocos (dos por defecto) y, según los ajustes, se reponen al empezar cada sesión.`,
  },
  'prepared-adventure': {
    term: 'Aventura preparada',
    summary: 'Jugar con Mythic una aventura escrita de antemano.',
    body: `Las escenas siguen tu guion: en lugar de alterarse o interrumpirse, si la prueba sale dentro del Caos la escena empieza con un Evento Aleatorio.

Los eventos usan una tabla de foco propia que incluye los Rasgos de la aventura.`,
  },
  'dice-roller': {
    term: 'Tirador de dados',
    summary: 'Los dados de tu propio sistema (1d20+5, 4d6kh3…).',
    body: `Además del oráculo, puedes tirar los dados de tu juego con expresiones como 2d6+1, 1d100 o 4d6kh3 (quedarse con los tres más altos).

No es una regla de Mythic, pero la tirada queda en el registro de la aventura igual que las demás.`,
  },
  'verified-log': {
    term: 'Registro verificado',
    summary: 'Cada tirada queda encadenada y firmada en el servidor.',
    body: `El servidor hace todas las tiradas y guarda cada resultado en un registro donde cada entrada depende de la anterior y lleva una firma digital. Si alguien cambiara o borrara una tirada, la cadena dejaría de cuadrar.

Puedes descargar el registro de una aventura y comprobarlo sin conexión. Las tiradas con dados físicos se marcan como manuales.`,
  },
};
