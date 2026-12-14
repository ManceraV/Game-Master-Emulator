import { TOR_RULES_ES } from '../tor/rules.ts';
import type { RuleCatalog } from './types.ts';

/** Catálogo de reglas en español (redacción propia). */
export const RULES_ES: RuleCatalog = {
  'DICE.ROLL': {
    title: 'Tirada de dado',
    line: 'd{sides} para {purpose}: {result}.',
    explanation:
      'Cada tirada la hace el servidor con un generador criptográfico y queda guardada en el registro de la aventura. Si usas dados físicos, la tirada se marca como manual.',
  },

  'FATE.ODDS': {
    title: 'Probabilidad',
    line: 'Probabilidad elegida: {odds} ({method}).',
    explanation:
      'Antes de tirar decides lo probable que te parece un Sí según lo que sabes de la escena. Tu expectativa fija el punto de partida; el dado solo la confirma o te sorprende.',
  },
  'FATE.CHART.LOOKUP': {
    title: 'Tabla del Destino',
    line: '{odds} con Caos {effectiveChaosFactor}: Sí con {yes} o menos (excepcional hasta {exceptionalYes}); No excepcional desde {exceptionalNo}.',
    variants: {
      noExceptionalYes:
        '{odds} con Caos {effectiveChaosFactor}: Sí con {yes} o menos (no hay Sí excepcional); No excepcional desde {exceptionalNo}.',
      noExceptionalNo:
        '{odds} con Caos {effectiveChaosFactor}: Sí con {yes} o menos (excepcional hasta {exceptionalYes}); no hay No excepcional.',
    },
    explanation:
      'La Tabla del Destino cruza la probabilidad con el Factor de Caos y da tres umbrales para el d100: hasta dónde es Sí excepcional, hasta dónde es Sí y desde dónde es No excepcional. Con más Caos, el Sí es más fácil.',
  },
  'FATE.CHAOS_FLAVOR': {
    title: 'Variante de caos',
    line: '{flavor}: el Caos {chaosFactor} cuenta como {effectiveChaosFactor} al consultar la tabla.',
    explanation:
      'Las variantes de caos medio, bajo o nulo suavizan el efecto del Factor de Caos en las respuestas, para historias más previsibles. Solo cambian la consulta de la tabla: los Eventos Aleatorios y la prueba de escena siguen usando el Caos real.',
  },
  'FATE.CHECK.MODIFIERS': {
    title: 'Modificadores de la Tirada del Destino',
    line: 'Modificadores: {oddsModifier} por la probabilidad y {chaosModifier} por el Caos; en total {modifier}.',
    explanation:
      'La Tirada del Destino usa 2d10 en lugar de la tabla. La probabilidad y el Factor de Caos se convierten en modificadores que se suman a los dados: cuanto más altos, más fácil es el Sí.',
  },
  'FATE.ANSWER': {
    title: 'Respuesta',
    line: 'Salió {roll} en el d100 (Sí hasta {yes}) → {answer}.',
    variants: { check: 'Los 2d10 suman {dice}; con {modifier} da {total} → {answer}.' },
    explanation:
      'La tirada se compara con los umbrales. Un Sí confirma lo que esperabas y un No da paso a lo siguiente más esperable. Los excepcionales van más allá: el Sí excepcional supera la expectativa y el No excepcional la contradice con fuerza.',
  },
  'FATE.EXCEPTIONAL_IGNORED': {
    title: 'Sin grados de éxito',
    line: 'Sin grados de éxito: {rawAnswer} cuenta como {answer}.',
    explanation:
      'Cuando la pregunta sustituye una regla de tu juego y prefieres no usar grados de éxito, los resultados excepcionales se tratan como un Sí o un No normales. Así la respuesta encaja con un sistema que solo distingue éxito y fallo.',
  },
  'FATE.RANDOM_EVENT.CHECK': {
    title: '¿Hay Evento Aleatorio?',
    line: 'Doble de {doubles}, mayor que el Caos {chaosFactor}: no hay Evento Aleatorio.',
    variants: {
      noDoubles: 'La tirada no es un doble: no hay Evento Aleatorio.',
      triggered: 'Doble de {doubles} ≤ Caos {chaosFactor}: ¡hay Evento Aleatorio!',
    },
    explanation:
      'Si el d100 sale doble (11, 22, 33…) y su cifra no supera el Factor de Caos, además de la respuesta ocurre un Evento Aleatorio. En la Tirada del Destino cuenta que los dos d10 salgan iguales. Con más Caos, más sorpresas.',
  },
  'FATE.AS_RPG_RULE': {
    title: 'Pregunta como regla del juego',
    line: 'La pregunta sustituye una regla de tu juego: el Caos {chaosFactor} se trata como {treatedAs} y los eventos se ignoran.',
    explanation:
      'A veces una Pregunta de Destino hace de regla que tu sistema no tiene (¿encuentro la pista?, ¿cede la cerradura?). El Factor de Caos de la aventura no debe influir, así que se usa un 5 neutro, y un Evento Aleatorio solo cuenta si tiene sentido.',
  },

  'EVENT.FOCUS.ROLL': {
    title: 'Foco del evento',
    line: 'Foco del evento: d100 = {roll} → {focus}.',
    explanation:
      'El foco dice de qué trata el Evento Aleatorio: un PNJ, un hilo, tu PJ, algo lejano o lo que pasa ahora mismo. Se tira en la tabla de foco y después se interpreta con las Tablas de Significado.',
  },
  'EVENT.FOCUS.CHOSEN': {
    title: 'Foco elegido',
    line: 'Foco elegido por ti: {focus}.',
    explanation:
      'Según los ajustes de la campaña puedes elegir el foco en lugar de tirarlo, siempre o una vez cada cinco escenas. Sirve para orientar la historia sin renunciar a la sorpresa del significado.',
  },
  'EVENT.FOCUS.EMPTY_LIST_FALLBACK': {
    title: 'Lista vacía',
    line: '{focus} necesita la {list}, pero está vacía: el foco pasa a Contexto actual.',
    explanation:
      'Algunos focos señalan un elemento de una lista. Si esa lista aún no tiene nada, el evento se centra en lo que está pasando en la escena.',
  },
  'EVENT.FOCUS.PREPARED': {
    title: 'Foco en aventura preparada',
    line: 'Foco (tabla de aventura preparada): d100 = {roll} → {focus}.',
    explanation:
      'En una aventura preparada los eventos se apoyan en lo que ya escribiste: su tabla de foco incluye los Rasgos de la aventura y deja fuera los focos que romperían el guion. Lo que salga se interpreta a partir de tus notas, no desde cero.',
  },

  'MEANING.ROLL': {
    title: 'Tablas de Significado',
    line: '{tableId}: {first} · {second}.',
    explanation:
      'Dos palabras al azar sirven de inspiración para interpretar un evento, una escena o cualquier duda abierta. No son una orden: léelas a la luz de lo que está pasando y quédate con la primera idea que encaje.',
  },
  'MEANING.DOUBLED': {
    title: 'Doble resultado',
    line: '«{word}» ha salido dos veces: interprétalo con más intensidad.',
    explanation:
      'En una tabla de Elementos se tira dos veces en la misma lista. Si sale la misma palabra, esa idea pesa el doble: dale más fuerza.',
  },
  'MEANING.4W': {
    title: '4W',
    line: '4W con quién: {who}; qué: {what}; dónde: {where}; por qué: {why}.',
    explanation:
      'Para arrancar una aventura sin idea previa se tira una palabra para quién, qué, dónde y por qué. Juntas dan el esqueleto de la primera escena.',
  },

  'LIST.ROLL.SECTION': {
    title: 'Sección de la lista',
    line: 'Dado de sección d{die} = {roll} → sección {section}.',
    explanation:
      'Las listas tienen 25 renglones en cinco secciones. Primero se tira para saber en qué sección cae; el dado depende de cuántas secciones están en uso.',
  },
  'LIST.ROLL.LINE': {
    title: 'Renglón de la lista',
    line: 'd10 = {roll} → renglón {line}: sale el elemento apuntado ahí.',
    explanation:
      'Dentro de la sección se tira un d10 y se divide entre dos para elegir el renglón. Un elemento apuntado varias veces ocupa más renglones y por eso sale más.',
  },
  'LIST.ROLL.CHOOSE': {
    title: 'Renglón vacío',
    line: 'd10 = {roll} → el renglón {line} está vacío o tachado: elige tú un elemento de la lista.',
    explanation:
      'Si la tirada cae en un renglón sin elemento, eliges el que mejor encaje con la escena, o se vuelve a tirar si así lo configuraste. Los huecos dan margen para que decidas tú qué pesa más ahora.',
  },
  'LIST.ROLL.EMPTY': {
    title: 'Lista vacía',
    line: 'La {list} está vacía: no hay nada que tirar.',
    explanation:
      'No se puede elegir al azar en una lista sin elementos. Añade hilos o personajes a medida que aparezcan en la historia.',
  },
  'LIST.ADD': {
    title: 'Añadir a la lista',
    line: 'Apuntado en la {list}, renglón {line} ({entries} de 3 entradas).',
    explanation:
      'Al cerrar una escena apuntas los hilos y personajes que han importado. Cada entrada extra de un mismo elemento lo hace más probable al tirar, hasta un máximo de tres.',
  },
  'LIST.MAX_WEIGHT': {
    title: 'Máximo de entradas',
    line: 'Ya tiene {entries} entradas y el máximo es {max}: no se añade otra.',
    explanation:
      'Un elemento no puede ocupar más de tres renglones, para que ninguno acapare la lista. La entrada nueva no se apunta, pero el elemento sigue en juego con las que ya tiene.',
  },
  'LIST.FULL': {
    title: 'Lista llena',
    line: 'La {list} está llena: toca limpiarla.',
    explanation:
      'Cuando los 25 renglones están ocupados, la lista se rehace: se quitan los elementos que ya no importan y cada uno queda con una entrada, o dos si tenía tres. Mientras tanto no cabe nada nuevo.',
  },
  'LIST.REMOVE': {
    title: 'Quitar de la lista',
    line: 'Se tachan {removedEntries} entradas de la {list}.',
    explanation:
      'Un elemento que deja de ser relevante se tacha. Sus renglones quedan vacíos hasta la próxima limpieza, y si una tirada cae en ellos eliges tú.',
  },
  'LIST.CLEANUP': {
    title: 'Limpieza de la lista',
    line: 'Limpieza de la {list}: de {before} entradas a {after}.',
    explanation:
      'La limpieza deja una lista nueva y compacta: una entrada por elemento y dos para los que tenían tres. Es buen momento para agrupar o retirar elementos.',
  },

  'SCENE.TEST': {
    title: 'Prueba de la Escena Esperada',
    line: '1d10 = {roll}, mayor que el Caos {chaosFactor} → {type}.',
    variants: {
      altered: '1d10 = {roll} ≤ Caos {chaosFactor} e impar → {type}.',
      interrupt: '1d10 = {roll} ≤ Caos {chaosFactor} y par → {type}.',
    },
    explanation:
      'Antes de cada escena imaginas cómo empezará y tiras 1d10. Si supera el Factor de Caos, la escena es la que esperabas. Si no, sale Alterada (impar: algo cambia) o Interrumpida (par: un Evento Aleatorio la sustituye).',
  },
  'SCENE.ADJUSTMENT': {
    title: 'Tabla de Ajuste de Escena',
    line: 'Ajuste de escena: d10 = {roll} → {adjustments}.',
    variants: { makeTwo: 'Ajuste de escena: d10 = {roll}, dos ajustes → {adjustments}.' },
    explanation:
      'Si una escena alterada no te sugiere nada, esta tabla propone un cambio concreto: quitar o añadir un personaje o un objeto, o variar la intensidad de una actividad. Con 7–10 se hacen dos ajustes.',
  },
  'SCENE.ADJUSTMENT.REROLL': {
    title: 'Ajuste repetido',
    line: 'Se repite el ajuste: {reason}.',
    variants: {
      makeTwoAgain: 'Otro {roll} mientras se hacían dos ajustes: se ignora y se vuelve a tirar.',
    },
    explanation:
      'Un ajuste sin sentido en la escena (quitar un personaje que no está, por ejemplo) se vuelve a tirar. También se repite el 7–10 si sale mientras ya se están haciendo dos ajustes.',
  },
  'SCENE.ADJUSTMENT.CONFLICT': {
    title: 'Ajustes contradictorios',
    line: '«{second}» contradice a «{first}»: se queda solo el primero.',
    explanation:
      'Si los dos ajustes se anulan entre sí (añadir y quitar lo mismo), gana el primero. El segundo se descarta para que el cambio tenga sentido.',
  },
  'SCENE.PREPARED_TEST': {
    title: 'Prueba de escena en aventura preparada',
    line: '1d10 = {roll}, mayor que el Caos {chaosFactor} → la escena es la que tenías preparada.',
    variants: {
      randomEvent:
        '1d10 = {roll} ≤ Caos {chaosFactor} → la escena preparada empieza con un Evento Aleatorio.',
    },
    explanation:
      'En una aventura preparada las escenas siguen tu guion. En lugar de alterarse o interrumpirse, si el dado no supera el Caos la escena empieza con un Evento Aleatorio.',
  },

  'CHAOS.ADJUST': {
    title: 'Ajuste del Factor de Caos',
    line: 'Modo {mode}: tu PJ no tuvo el control de la escena → Caos {delta}.',
    variants: {
      inControl: 'Modo {mode}: tu PJ tuvo el control de la escena → Caos {delta}.',
      randomDown: 'Modo {mode}: d10 = {roll} ≤ Caos {chaosFactor} → Caos {delta}.',
      randomUp: 'Modo {mode}: d10 = {roll} > Caos {chaosFactor} → Caos {delta}.',
    },
    explanation:
      'Al cerrar cada escena el Factor de Caos sube si la situación se te fue de las manos y baja si la controlaste. Un Caos alto hace más probables los Sí, las escenas alteradas y los Eventos Aleatorios.',
  },
  'CHAOS.CLAMP': {
    title: 'Límite del Caos',
    line: 'El Caos pasaría a {attempted}, fuera de 1–9: se queda en {chaosFactor}.',
    explanation:
      'El Factor de Caos siempre está entre 1 y 9. Un ajuste que lo sacaría de ese rango no se aplica.',
  },

  'NPC.BEHAVIOR': {
    title: 'Comportamiento de un PNJ',
    line: '{answer} → {guidance}.',
    variants: {
      additionalAction:
        '{answer} → {guidance}. Además, el Evento Aleatorio es una acción extra del PNJ.',
    },
    explanation:
      'Para saber si un PNJ hace lo que esperas, se le pregunta al oráculo. Un No no significa que se quede quieto: hace lo siguiente más esperable, y si no se te ocurre qué, las Tablas de Significado ayudan.',
  },
  'NPC.STATISTIC': {
    title: 'Estadística de un PNJ',
    line: 'Valor esperado {expected} × {multiplier} = {suggestedValue}.',
    variants: {
      specialCondition:
        'Valor esperado {expected} × {multiplier} = {suggestedValue}, y el Evento Aleatorio añade una condición especial.',
    },
    explanation:
      'Cuando no sabes cuánto vale una característica de un PNJ, propones un valor y preguntas si lo tiene. El Sí lo mantiene, el No lo rebaja y los excepcionales lo llevan a los extremos.',
  },

  'TRACK.PROGRESS': {
    title: 'Avance del marcador',
    line: 'Marcador de progreso ({kind}): +{points} puntos.',
    explanation:
      'El Marcador de progreso mide cuánto falta para resolver un hilo largo. Cada avance importante suma puntos; al llenarlo llega la conclusión.',
  },
  'TRACK.FLASHPOINT': {
    title: 'Punto crítico',
    line: 'Punto crítico en la fase {phase}: +{points} puntos.',
    explanation:
      'Un Punto crítico es un momento dramático decisivo para el hilo. Suma puntos y marca la fase en la que ocurre.',
  },
  'TRACK.PHASE_FLASHPOINT': {
    title: 'Punto crítico provocado por el marcador',
    line: 'Se llega a {threshold} puntos sin Punto crítico en la fase {phase}: lo provoca el marcador (Evento Aleatorio en el contexto actual).',
    explanation:
      'Cada fase de cinco puntos debería tener su Punto crítico. Si se completa sin ninguno, el propio marcador lo provoca como un Evento Aleatorio ligado al hilo.',
  },
  'TRACK.CONCLUSION': {
    title: 'Conclusión',
    line: '{points} de {length} puntos: el marcador está completo y llega la conclusión del hilo.',
    explanation:
      'Al llenar el marcador se genera un Evento Aleatorio centrado en el contexto actual que lleva el hilo a su desenlace. A partir de ahí el marcador ya no admite más progreso.',
  },
  'TRACK.PLOT_ARMOR': {
    title: 'Hilo protegido',
    line: 'Este hilo tiene un Marcador de progreso activo: no puede cerrarse; interpreta el evento sin cerrarlo.',
    explanation:
      'Mientras un hilo tenga su marcador abierto, nada lo cierra antes de tiempo. Si un evento pide cerrarlo, léelo como un giro que lo complica o lo acerca, sin terminarlo.',
  },
  'TRACK.DISCOVERY.QUESTION': {
    title: 'Prueba de descubrimiento',
    line: '¿Se descubre algo? Probabilidad: {odds}.',
    explanation:
      'Cuando la investigación se atasca, preguntas si descubres algo útil. La probabilidad nunca es menor que 50/50: buscar activamente siempre tiene alguna opción.',
  },
  'TRACK.DISCOVERY.TABLE': {
    title: 'Tabla de descubrimiento',
    line: '1d10 = {roll} + {progressPoints} puntos = {total} → {kind} (+{points}).',
    explanation:
      'Con un Sí se tira 1d10 y se suman los puntos del marcador: cuanto más avanzado vas, mejores hallazgos. Después interpreta el descubrimiento con las Tablas de Significado.',
  },
  'TRACK.DISCOVERY.BLOCKED': {
    title: 'Sin más descubrimientos',
    line: 'No excepcional: no hay más pruebas de descubrimiento en esta escena.',
    explanation:
      'Un No excepcional cierra esa vía por ahora: hasta la escena siguiente no puedes volver a intentarlo. Representa una pista que se enfría o una puerta que se cierra.',
  },

  'KEYED.COUNTER': {
    title: 'Contador de escena programada',
    line: 'Contador {delta}: va por {value} de {threshold}.',
    explanation:
      'Una escena programada es un «si pasa X, ocurre Y» que preparas tú. Su contador avanza al cerrar las escenas en las que se cumple la condición.',
  },
  'KEYED.TRIGGER': {
    title: 'Disparo de escena programada',
    line: 'Tirada {roll} ≤ {atMost}: la escena programada ocurre en la próxima escena.',
    variants: {
      notTriggered: 'Tirada {roll} > {atMost}: la escena programada aún no se dispara.',
      counterOnly: 'Se cumple la condición: la escena programada ocurre en la próxima escena.',
    },
    explanation:
      'Cuando el contador llega a su objetivo, la escena programada se dispara (a veces con una tirada extra) y su evento entra en la escena siguiente, sea del tipo que sea. Si la tirada extra falla, sigue esperando.',
  },

  'PERIL.SPENT': {
    title: 'Punto de Peligro',
    line: 'Gastas un Punto de Peligro: quedan {remaining}.',
    explanation:
      'Los Puntos de Peligro evitan un desenlace que acabaría la aventura de golpe: en lugar de la catástrofe ocurre algo menos grave. Son pocos, así que úsalos con cabeza.',
  },
  'PERIL.REPLENISH': {
    title: 'Reposición de Puntos de Peligro',
    line: 'Nueva sesión: los Puntos de Peligro pasan de {from} a {to}.',
    explanation:
      'Si así lo configuraste, al empezar cada sesión de juego recuperas todos los Puntos de Peligro. Si no lo activaste, los que gastes no vuelven.',
  },

  'DICE.EXPRESSION': {
    title: 'Tirada de tu sistema',
    line: '{expression} = {total}.',
    explanation:
      'Un tirador genérico para los dados de tu propio juego (por ejemplo 1d20+5 o 4d6kh3). No es una regla del oráculo, pero queda en el registro como cualquier otra tirada.',
  },
  ...TOR_RULES_ES,
};
