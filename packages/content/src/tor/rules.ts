/**
 * Textos y formas de las reglas TOR.* (packages/engine/src/tor/rules.ts). Se suman a los catálogos
 * de rules/es.ts, rules/en.ts y rules/shapes.ts. Redacción propia; las páginas son del libro básico
 * de The One Ring 2e o de Strider Mode, por eso `page` queda en `null` (otro libro).
 */
import type { RuleCopy } from '../rules/types.ts';
import type { RuleShape } from '../rules/shapes.ts';

type TorRuleId =
  | 'TOR.FEAT'
  | 'TOR.HOPE'
  | 'TOR.POOL'
  | 'TOR.MAGICAL'
  | 'TOR.WEARY'
  | 'TOR.MISERABLE'
  | 'TOR.RESULT'
  | 'TOR.TELLING'
  | 'TOR.LORE'
  | 'TOR.FORTUNE'
  | 'TOR.JOURNEY.EVENT'
  | 'TOR.JOURNEY.DETAIL'
  | 'TOR.EYE'
  | 'TOR.REVELATION';

export const TOR_RULE_SHAPES: Readonly<Record<TorRuleId, RuleShape>> = {
  'TOR.FEAT': {
    page: null,
    glossaryId: null,
    formats: { mode: 'torMode', kept: 'torFeat', other: 'torFeat' },
    variants: ['two'],
    variant: (p) => (p['mode'] === 'normal' ? null : 'two'),
  },
  'TOR.HOPE': {
    page: null,
    glossaryId: null,
    variants: ['inspired'],
    variant: (p) => (p['inspired'] ? 'inspired' : null),
  },
  'TOR.POOL': { page: null, glossaryId: null, formats: { modifier: 'signed' } },
  'TOR.MAGICAL': { page: null, glossaryId: null },
  'TOR.WEARY': { page: null, glossaryId: null },
  'TOR.MISERABLE': { page: null, glossaryId: null },
  'TOR.RESULT': {
    page: null,
    glossaryId: null,
    formats: { outcome: 'torOutcome' },
    variants: ['rune', 'eyeMiserable', 'magical'],
    variant: (p) => (typeof p['automatic'] === 'string' ? p['automatic'] : null),
  },
  'TOR.TELLING': {
    page: null,
    glossaryId: null,
    formats: { chance: 'torChance', face: 'torFeat', answer: 'torAnswer' },
    variants: ['extreme'],
    variant: (p) => (p['extreme'] ? 'extreme' : null),
  },
  'TOR.LORE': { page: null, glossaryId: null, formats: { column: 'torColumn', face: 'torFeat' } },
  'TOR.FORTUNE': {
    page: null,
    glossaryId: null,
    formats: { table: 'torTable', face: 'torFeat', eyeAwarenessDelta: 'signed' },
    variants: ['eye'],
    variant: (p) => (p['eyeAwarenessDelta'] !== 0 ? 'eye' : null),
  },
  'TOR.JOURNEY.EVENT': {
    page: null,
    glossaryId: null,
    formats: { region: 'torRegion', face: 'torFeat', event: 'torEvent' },
  },
  'TOR.JOURNEY.DETAIL': {
    page: null,
    glossaryId: null,
    formats: { event: 'torEvent', skill: 'torSkill', skillDiceModifier: 'signed' },
    variants: ['noteworthy'],
    variant: (p) => (p['skill'] === null ? 'noteworthy' : null),
  },
  'TOR.EYE': {
    page: null,
    glossaryId: null,
    formats: { delta: 'signed' },
    variants: ['hunt'],
    variant: (p) => (p['hunt'] ? 'hunt' : null),
  },
  'TOR.REVELATION': { page: null, glossaryId: null, formats: { face: 'torFeat' } },
};

export const TOR_RULES_ES: Readonly<Record<TorRuleId, RuleCopy>> = {
  'TOR.FEAT': {
    title: 'Dado de Proeza',
    line: 'El dado de Proeza saca {kept}.',
    variants: {
      two: 'Tirada {mode}: dos dados de Proeza; te quedas con {kept} y descartas {other}.',
    },
    explanation:
      'El d12 de Proeza va del 1 al 10, más el Ojo de Sauron (vale 0) y la runa de Gandalf (éxito automático). Si la tirada es Favorecida se tiran dos y te quedas con el mejor; si es Desfavorecida, con el peor.',
  },
  'TOR.HOPE': {
    title: 'Esperanza',
    line: 'Gastas 1 de Esperanza: +{bonus} dado de Éxito.',
    variants: { inspired: 'Gastas 1 de Esperanza estando Inspirado: +{bonus} dados de Éxito.' },
    explanation:
      'Antes de tirar puedes gastar 1 punto de Esperanza para sumar un dado de Éxito, o dos si estás Inspirado. Solo se gasta uno por tirada.',
  },
  'TOR.POOL': {
    title: 'Reserva de dados',
    line: '{dice} dados de Éxito ({base} de base, {modifier} por modificadores, {hope} por Esperanza) contra NO {tn}.',
    explanation:
      'Tiras tantos d6 de Éxito como tu rango en la habilidad (o tu Valor, Sabiduría, Protección…), más los que añadan la Esperanza, el apoyo de un compañero o el equipo. El Número Objetivo sale de tu atributo.',
  },
  'TOR.MAGICAL': {
    title: 'Éxito mágico',
    line: 'Éxito mágico: no se tira el dado de Proeza y la tirada sale bien; solo cuentan los iconos.',
    explanation:
      'Con ciertas virtudes o objetos maravillosos, una tirada sale bien sin tirar el dado de Proeza. Los dados de Éxito se tiran solo para ver cuántos iconos (6) hay y lo bien que sale.',
  },
  'TOR.WEARY': {
    title: 'Fatigado',
    line: 'Fatigado: {lost} dados con 1, 2 o 3 no suman.',
    explanation:
      'Un héroe está Fatigado cuando su Aguante baja hasta su Carga (más la Fatiga del viaje). Mientras dure, los dados de Éxito que sacan 1, 2 o 3 cuentan como 0.',
  },
  'TOR.MISERABLE': {
    title: 'Abatido',
    line: 'Abatido: el Ojo es un fallo automático.',
    explanation:
      'Un héroe está Abatido cuando su Sombra (con cicatrices) iguala o supera su Esperanza actual. Entonces, si el dado de Proeza saca el Ojo, la tirada falla pase lo que pase.',
  },
  'TOR.RESULT': {
    title: 'Resultado',
    line: '{total} contra NO {tn}, {icons} iconos: {outcome}.',
    variants: {
      rune: 'La runa de Gandalf es éxito automático; {icons} iconos: {outcome}.',
      eyeMiserable: 'El Ojo estando Abatido: {outcome}.',
      magical: 'Éxito mágico con {icons} iconos: {outcome}.',
    },
    explanation:
      'Sumas el dado de Proeza y los de Éxito: si igualas o superas el NO, sale bien. Cada icono (un 6 en un dado de Éxito) mejora el éxito: uno da un gran éxito y dos o más, un éxito extraordinario.',
  },
  'TOR.TELLING': {
    title: 'Tabla de Respuestas',
    line: '{chance}: Sí con {threshold} o más. El dado de Proeza saca {face}: {answer}.',
    variants: {
      extreme:
        '{chance}: Sí con {threshold} o más. El dado de Proeza saca {face}: {answer}, y de forma rotunda.',
    },
    explanation:
      'Sin Maestro del Saber, las preguntas de sí o no se responden con un dado de Proeza: cuanto más probable, más bajo el número que hace falta. La runa siempre es un Sí rotundo y el Ojo, un No rotundo con complicaciones.',
  },
  'TOR.LORE': {
    title: 'Tabla del Saber',
    line: '{column}: dado de Proeza {face} y dado de Éxito {row}.',
    explanation:
      'Para inspirarte, cada columna (Acción, Aspecto, Foco) se tira con un dado de Proeza, que elige la sección, y un dado de Éxito, que elige la palabra. Junta las palabras e interprétalas según la escena.',
  },
  'TOR.FORTUNE': {
    title: 'Fortuna',
    line: '{table}: el dado de Proeza saca {face}.',
    variants: {
      eye: '{table}: el dado de Proeza saca {face}; la Conciencia del Ojo cambia {eyeAwarenessDelta}.',
    },
    explanation:
      'Cuando una tirada sale bien con la runa, se tira en la Tabla de Fortuna para añadir un giro a favor; cuando falla con el Ojo, en la de Mala Fortuna para añadir uno en contra. Es opcional.',
  },
  'TOR.JOURNEY.EVENT': {
    title: 'Suceso de viaje',
    line: '{region}: el dado de Proeza saca {face}, así que toca «{event}».',
    explanation:
      'En cada tramo del viaje se tira un dado de Proeza para ver qué pasa: en tierras fronterizas es Favorecido, en tierras oscuras, Desfavorecido. El resultado marca el tipo de suceso y la Fatiga que deja.',
  },
  'TOR.JOURNEY.DETAIL': {
    title: 'Detalle del suceso',
    line: '«{event}», fila {row}: se resuelve con {skill} ({skillDiceModifier} dados por el terreno); Fatiga {fatigue}.',
    variants: {
      noteworthy:
        '«{event}», fila {row}: Encuentro Notable, se juega como una escena; Fatiga {fatigue}.',
    },
    explanation:
      'Un dado de Éxito elige el detalle del suceso y la habilidad con la que el héroe lo afronta (Explorar, Alerta o Caza). Algunas filas son un Encuentro Notable: una escena con personajes que se juega aparte.',
  },
  'TOR.EYE': {
    title: 'Conciencia del Ojo',
    line: 'La Conciencia del Ojo pasa de {from} a {to} ({delta}); el Umbral de Caza es {threshold}.',
    variants: {
      hunt: 'La Conciencia del Ojo pasa de {from} a {to} ({delta}) y alcanza el Umbral de Caza ({threshold}): el Enemigo os ha encontrado.',
    },
    explanation:
      'El Ojo de Mordor vigila a la Compañía. Cada Ojo que sale en una tirada fuera de combate y cada punto de Sombra ganado lo acercan. Si llega al Umbral de Caza de la región, ocurre un Episodio de Revelación.',
  },
  'TOR.REVELATION': {
    title: 'Episodio de Revelación',
    line: 'Episodio de Revelación: el dado de Proeza saca {face}.',
    explanation:
      'Cuando el Ojo encuentra a la Compañía, un dado de Proeza elige cómo se manifiesta la amenaza. Después, la Conciencia del Ojo vuelve a su valor inicial.',
  },
};

export const TOR_RULES_EN: Readonly<Record<TorRuleId, RuleCopy>> = {
  'TOR.FEAT': {
    title: 'Feat die',
    line: 'The Feat die shows {kept}.',
    variants: { two: '{mode} roll: two Feat dice; you keep {kept} and drop {other}.' },
    explanation:
      'The d12 Feat die runs from 1 to 10, plus the Eye of Sauron (worth 0) and the Gandalf rune (automatic success). A Favoured roll uses two dice and keeps the best; an Ill-favoured roll keeps the worst.',
  },
  'TOR.HOPE': {
    title: 'Hope',
    line: 'You spend 1 Hope: +{bonus} Success die.',
    variants: { inspired: 'You spend 1 Hope while Inspired: +{bonus} Success dice.' },
    explanation:
      'Before rolling you can spend 1 Hope point to add a Success die, or two if you are Inspired. Only one point per roll.',
  },
  'TOR.POOL': {
    title: 'Dice pool',
    line: '{dice} Success dice ({base} base, {modifier} from modifiers, {hope} from Hope) against TN {tn}.',
    explanation:
      'You roll as many d6 Success dice as your rank in the skill (or your Valour, Wisdom, Protection…), plus any added by Hope, a companion’s support or gear. The Target Number comes from your attribute.',
  },
  'TOR.MAGICAL': {
    title: 'Magical success',
    line: 'Magical success: no Feat die and the roll succeeds; only icons count.',
    explanation:
      'Some virtues and wondrous items make a roll succeed without the Feat die. The Success dice are rolled only to count icons (6s) and see how well it goes.',
  },
  'TOR.WEARY': {
    title: 'Weary',
    line: 'Weary: {lost} dice showing 1, 2 or 3 count as nothing.',
    explanation:
      'A hero is Weary when their Endurance drops to their Load (plus journey Fatigue). While Weary, Success dice showing 1, 2 or 3 count as 0.',
  },
  'TOR.MISERABLE': {
    title: 'Miserable',
    line: 'Miserable: the Eye is an automatic failure.',
    explanation:
      'A hero is Miserable when their Shadow (scars included) equals or exceeds their current Hope. Then an Eye on the Feat die fails the roll no matter what.',
  },
  'TOR.RESULT': {
    title: 'Result',
    line: '{total} against TN {tn}, {icons} icons: {outcome}.',
    variants: {
      rune: 'The Gandalf rune is an automatic success; {icons} icons: {outcome}.',
      eyeMiserable: 'The Eye while Miserable: {outcome}.',
      magical: 'Magical success with {icons} icons: {outcome}.',
    },
    explanation:
      'Add the Feat die to the Success dice: meet or beat the TN and you succeed. Each icon (a 6 on a Success die) improves it: one gives a great success, two or more an extraordinary one.',
  },
  'TOR.TELLING': {
    title: 'Telling Table',
    line: '{chance}: Yes on {threshold} or more. The Feat die shows {face}: {answer}.',
    variants: {
      extreme:
        '{chance}: Yes on {threshold} or more. The Feat die shows {face}: an emphatic {answer}.',
    },
    explanation:
      'With no Loremaster, yes/no questions are answered with a Feat die: the likelier it is, the lower the number you need. The rune is always an emphatic Yes and the Eye an emphatic No with trouble attached.',
  },
  'TOR.LORE': {
    title: 'Lore Table',
    line: '{column}: Feat die {face} and Success die {row}.',
    explanation:
      'For inspiration, each column (Action, Aspect, Focus) is rolled with a Feat die, which picks the section, and a Success die, which picks the word. Put the words together and read them in light of the scene.',
  },
  'TOR.FORTUNE': {
    title: 'Fortune',
    line: '{table}: the Feat die shows {face}.',
    variants: {
      eye: '{table}: the Feat die shows {face}; Eye Awareness changes by {eyeAwarenessDelta}.',
    },
    explanation:
      'When a roll succeeds with the rune, roll on the Fortune Table for a twist in your favour; when it fails with the Eye, roll on the Ill-Fortune Table for one against you. This is optional.',
  },
  'TOR.JOURNEY.EVENT': {
    title: 'Journey event',
    line: '{region}: the Feat die shows {face}, so the event is “{event}”.',
    explanation:
      'Each stage of a journey rolls a Feat die to see what happens: Favoured in border lands, Ill-favoured in dark lands. The result sets the kind of event and the Fatigue it leaves.',
  },
  'TOR.JOURNEY.DETAIL': {
    title: 'Event detail',
    line: '“{event}”, row {row}: faced with {skill} ({skillDiceModifier} dice for terrain); Fatigue {fatigue}.',
    variants: {
      noteworthy:
        '“{event}”, row {row}: a Noteworthy Encounter, played out as a scene; Fatigue {fatigue}.',
    },
    explanation:
      'A Success die picks the detail of the event and the skill the hero uses to face it (Explore, Awareness or Hunting). Some rows are a Noteworthy Encounter: a scene with characters, played on its own.',
  },
  'TOR.EYE': {
    title: 'Eye Awareness',
    line: 'Eye Awareness goes from {from} to {to} ({delta}); the Hunt threshold is {threshold}.',
    variants: {
      hunt: 'Eye Awareness goes from {from} to {to} ({delta}) and reaches the Hunt threshold ({threshold}): the Enemy has found you.',
    },
    explanation:
      'The Eye of Mordor watches the Company. Every Eye rolled outside combat and every Shadow point gained brings it closer. When it reaches the region’s Hunt threshold, a Revelation Episode happens.',
  },
  'TOR.REVELATION': {
    title: 'Revelation Episode',
    line: 'Revelation Episode: the Feat die shows {face}.',
    explanation:
      'When the Eye finds the Company, a Feat die picks how the threat shows itself. Afterwards, Eye Awareness returns to its starting value.',
  },
};
