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
  | 'TOR.JOURNEY.TARGET'
  | 'TOR.JOURNEY.EVENT'
  | 'TOR.JOURNEY.DETAIL'
  | 'TOR.SUPPORT'
  | 'TOR.FOCUS.SHADOW'
  | 'TOR.EYE'
  | 'TOR.REVELATION'
  | 'TOR.COMBAT.ROUND'
  | 'TOR.COMBAT.ATTACK'
  | 'TOR.COMBAT.FOE_RESULT'
  | 'TOR.COMBAT.SPECIAL'
  | 'TOR.COMBAT.PIERCING'
  | 'TOR.COMBAT.DAMAGE'
  | 'TOR.COMBAT.WOUND'
  | 'TOR.COMBAT.FELL'
  | 'TOR.COMBAT.POOL'
  | 'TOR.COMBAT.ESCAPE'
  | 'TOR.COMBAT.TASK'
  | 'TOR.COMBAT.END'
  | 'TOR.MILESTONE'
  | 'TOR.FELLOWSHIP'
  | 'TOR.FELLOWSHIP.REST'
  | 'TOR.FELLOWSHIP.YULE'
  | 'TOR.FELLOWSHIP.SHADOW'
  | 'TOR.ADVANCE'
  | 'TOR.UNDERTAKING'
  | 'TOR.FELLOWSHIP.END'
  | 'TOR.COUNCIL.START'
  | 'TOR.COUNCIL.INTRODUCTION'
  | 'TOR.COUNCIL.INTERACTION'
  | 'TOR.COUNCIL.END'
  | 'TOR.MADNESS'
  | 'TOR.HARDEN_WILL'
  | 'TOR.QUEST.START'
  | 'TOR.QUEST.END'
  | 'TOR.VIRTUE'
  | 'TOR.REST'
  | 'TOR.HARM'
  | 'TOR.HARM.ZERO';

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
  'TOR.JOURNEY.TARGET': {
    page: null,
    glossaryId: null,
    formats: { role: 'torRole', skill: 'torSkill' },
  },
  'TOR.SUPPORT': {
    page: null,
    glossaryId: null,
    variants: ['focus'],
    variant: (p) => (p['focus'] ? 'focus' : null),
  },
  'TOR.FOCUS.SHADOW': {
    page: null,
    glossaryId: null,
    variants: ['madness', 'harm'],
    variant: (p) =>
      p['reason'] === 'madness' ? 'madness' : p['reason'] === 'harm' ? 'harm' : null,
  },
  'TOR.JOURNEY.EVENT': {
    page: null,
    glossaryId: null,
    formats: { region: 'torRegion', face: 'torFeat', event: 'torEvent' },
    variants: ['bonus'],
    variant: (p) => (typeof p['bonus'] === 'number' && p['bonus'] > 0 ? 'bonus' : null),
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
  'TOR.COMBAT.ROUND': { page: null, glossaryId: null },
  'TOR.COMBAT.ATTACK': {
    page: null,
    glossaryId: null,
    formats: { parry: 'signed', stanceDice: 'signed', bonusDice: 'signed' },
    variants: ['foe'],
    variant: (p) => (p['foe'] ? 'foe' : null),
  },
  'TOR.COMBAT.FOE_RESULT': {
    page: null,
    glossaryId: null,
    formats: { face: 'torFeat', mode: 'torMode', outcome: 'torOutcome' },
    variants: ['eye'],
    variant: (p) => (p['eye'] ? 'eye' : null),
  },
  'TOR.COMBAT.SPECIAL': { page: null, glossaryId: null, formats: { option: 'torSpecial' } },
  'TOR.COMBAT.PIERCING': { page: null, glossaryId: null, formats: { face: 'torFeat' } },
  'TOR.COMBAT.DAMAGE': {
    page: null,
    glossaryId: null,
    variants: ['out', 'toughness', 'deathless', 'knockback'],
    variant: (p) => (typeof p['effect'] === 'string' ? p['effect'] : null),
  },
  'TOR.COMBAT.WOUND': {
    page: null,
    glossaryId: null,
    variants: ['cancelled', 'slain', 'wounded', 'moderate', 'grievous', 'dying'],
    variant: (p) => (p['severity'] === 'severe' ? null : String(p['severity'])),
  },
  'TOR.COMBAT.FELL': {
    page: null,
    glossaryId: null,
    formats: { ability: 'torFell', pool: 'torFoePool' },
    variants: ['noCost'],
    variant: (p) => (p['from'] === p['to'] ? 'noCost' : null),
  },
  'TOR.COMBAT.POOL': { page: null, glossaryId: null, formats: { pool: 'torFoePool' } },
  'TOR.COMBAT.ESCAPE': {
    page: null,
    glossaryId: null,
    variants: ['noRoll', 'failed'],
    variant: (p) => (!p['roll'] ? 'noRoll' : p['success'] ? null : 'failed'),
  },
  'TOR.COMBAT.TASK': {
    page: null,
    glossaryId: null,
    formats: { task: 'torTask' },
    variants: ['failed'],
    variant: (p) => (p['success'] ? null : 'failed'),
  },
  'TOR.COMBAT.END': { page: null, glossaryId: null, formats: { outcome: 'torCombatOutcome' } },
  'TOR.MILESTONE': { page: null, glossaryId: null, formats: { milestone: 'torMilestone' } },
  'TOR.FELLOWSHIP': {
    page: null,
    glossaryId: null,
    variants: ['yule'],
    variant: (p) => (p['yule'] ? 'yule' : null),
  },
  'TOR.FELLOWSHIP.REST': {
    page: null,
    glossaryId: null,
    variants: ['wounded', 'ranger'],
    variant: (p) => (p['wounded'] ? 'wounded' : p['ranger'] ? 'ranger' : null),
  },
  'TOR.FELLOWSHIP.YULE': { page: null, glossaryId: null },
  'TOR.FELLOWSHIP.SHADOW': {
    page: null,
    glossaryId: null,
    variants: ['elf'],
    variant: (p) => (p['elf'] ? 'elf' : null),
  },
  'TOR.ADVANCE': {
    page: null,
    glossaryId: null,
    formats: { what: 'torAdvance' },
    variants: ['adventure'],
    variant: (p) => (p['kind'] === 'skill' ? null : 'adventure'),
  },
  'TOR.UNDERTAKING': {
    page: null,
    glossaryId: null,
    formats: { undertaking: 'torUndertaking' },
    variants: ['free', 'company'],
    variant: (p) => (p['free'] ? 'free' : p['hero'] === null ? 'company' : null),
  },
  'TOR.FELLOWSHIP.END': { page: null, glossaryId: null },
  'TOR.COUNCIL.START': {
    page: null,
    glossaryId: null,
    formats: { attitude: 'torAttitude' },
    variants: ['told'],
    variant: (p) => (p['told'] ? 'told' : null),
  },
  'TOR.COUNCIL.INTRODUCTION': {
    page: null,
    glossaryId: null,
    variants: ['failed'],
    variant: (p) => (p['success'] ? null : 'failed'),
  },
  'TOR.COUNCIL.INTERACTION': {
    page: null,
    glossaryId: null,
    variants: ['success', 'timeUp', 'disaster'],
    variant: (p) => {
      const result = p['result'];
      return result === 'success' || result === 'timeUp' || result === 'disaster' ? result : null;
    },
  },
  'TOR.COUNCIL.END': {
    page: null,
    glossaryId: null,
    formats: { outcome: 'torCouncilOutcome' },
    variants: ['withdrawn'],
    variant: (p) => (p['withdrawn'] ? 'withdrawn' : null),
  },
  'TOR.MADNESS': {
    page: null,
    glossaryId: null,
    variants: ['last'],
    variant: (p) => (p['lastStep'] ? 'last' : null),
  },
  'TOR.HARDEN_WILL': { page: null, glossaryId: null },
  'TOR.QUEST.START': {
    page: null,
    glossaryId: null,
    formats: { patron: 'torPatron' },
    variants: ['roll', 'next'],
    variant: (p) => (p['how'] === 'roll' ? 'roll' : p['how'] === 'next' ? 'next' : null),
  },
  'TOR.QUEST.END': {
    page: null,
    glossaryId: null,
    formats: { patron: 'torPatron' },
    variants: ['abandoned'],
    variant: (p) => (p['outcome'] === 'abandoned' ? 'abandoned' : null),
  },
  'TOR.VIRTUE': {
    page: null,
    glossaryId: null,
    formats: { virtue: 'torVirtue' },
    variants: [
      'inspired',
      'shadowInspired',
      'magical',
      'favoured',
      'friendly',
      'rumour',
      'pool',
      'foeProtection',
      'parry',
      'wound',
      'destiny',
      'secondary',
      'recover',
      'border',
      'council',
      'rest',
    ],
    variant: (p) => (p['effect'] === 'roll' ? null : String(p['effect'])),
  },
  'TOR.REST': {
    page: null,
    glossaryId: null,
    formats: { kind: 'torRest' },
    variants: ['wounded'],
    variant: (p) => (p['wounded'] ? 'wounded' : null),
  },
  'TOR.HARM': {
    page: null,
    glossaryId: null,
    formats: { source: 'torHarm', level: 'torHarmLevel', face: 'torFeat' },
    variants: ['rune', 'eye'],
    variant: (p) => (p['face'] === 'rune' || p['face'] === 'eye' ? p['face'] : null),
  },
  'TOR.HARM.ZERO': { page: null, glossaryId: null, formats: { source: 'torHarm' } },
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
  'TOR.JOURNEY.TARGET': {
    title: 'Objetivo del suceso',
    line: 'El dado de Éxito saca {die}: el suceso le toca al {role}, que tira {skill}.',
    explanation:
      'Con tres o cuatro héroes, cada uno ocupa un papel de viaje. Antes de cada suceso, un dado de Éxito elige a quién le toca: con 1-2, a los Exploradores; con 3-4, a los Vigías; con 5-6, a los Cazadores. Lo afronta quien ocupa ese papel con la habilidad del papel, y otro con el mismo papel puede apoyarle.',
  },
  'TOR.SUPPORT': {
    title: 'Apoyo',
    line: 'Otro héroe gasta 1 de Esperanza para apoyar la tirada: un dado de Éxito más.',
    variants: {
      focus:
        'Quien tira es el Foco de Comunidad del que apoya: por 1 de Esperanza, dos dados de Éxito más.',
    },
    explanation:
      'Un héroe con rango en una habilidad que encaje puede apoyar la tirada de otro gastando 1 de Esperanza: le da un dado de Éxito más, o dos si el que tira es su Foco de Comunidad. Solo uno puede apoyar cada tirada.',
  },
  'TOR.FOCUS.SHADOW': {
    title: 'Sombra por el Foco',
    line: 'El héroe quedó Herido: quienes lo tienen como Foco de Comunidad ({heroes}) ganan 1 de Sombra sin tirada.',
    variants: {
      madness:
        'El héroe sufrió un ataque de locura: quienes lo tienen como Foco de Comunidad ({heroes}) ganan 1 de Sombra sin tirada.',
      harm: 'El héroe sufrió un daño serio: quienes lo tienen como Foco de Comunidad ({heroes}) ganan 1 de Sombra sin tirada.',
    },
    explanation:
      'Cada héroe puede elegir a otro de la Compañía como Foco de Comunidad. Si su Foco queda Herido, sufre un ataque de locura u otro daño serio, gana 1 de Sombra y no puede tirar para evitarla.',
  },
  'TOR.JOURNEY.EVENT': {
    title: 'Suceso de viaje',
    line: '{region}: el dado de Proeza saca {face}, así que toca «{event}».',
    variants: {
      bonus:
        '{region}: con +1 por los mapas estudiados, el dado de Proeza queda en {face}, así que toca «{event}».',
    },
    explanation:
      'En cada tramo del viaje se tira un dado de Proeza para ver qué pasa: en tierras fronterizas es Favorecido, en tierras oscuras, Desfavorecido. El resultado marca el tipo de suceso y la Fatiga que deja. Un héroe solo usa la tabla de Strider; con dos o más se usa la del libro básico, en la que la Fatiga es para todos.',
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
      hunt: 'La Conciencia del Ojo pasa de {from} a {to} ({delta}) y alcanza el Umbral de Caza ({threshold}): el Enemigo los ha encontrado.',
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
  'TOR.COMBAT.ROUND': {
    title: 'Ronda de combate',
    line: 'Empieza la ronda {round}.',
    explanation:
      'En cada ronda los héroes actúan por orden de postura (Adelantada, Abierta, Defensiva y Retaguardia) y después atacan los adversarios. Al empezar la ronda se aplican efectos como el miedo al fuego o la luz del sol, y quien se ha quedado sin Odio ni Determinación lucha Fatigado.',
  },
  'TOR.COMBAT.ATTACK': {
    title: 'Ataque',
    line: 'Ataque contra NO {tn} (Parada del enemigo {parry}): {stanceDice} dados por la postura y {bonusDice} por otros efectos.',
    variants: {
      foe: 'El adversario ataca contra NO {tn}, la Parada del héroe: {stanceDice} dados por la postura del héroe y {bonusDice} por otros efectos.',
    },
    explanation:
      'Un héroe tira su competencia con el arma contra su NO de FUERZA más la Parada del enemigo. Un adversario tira el valor de su ataque contra la Parada del héroe, escudo incluido. La postura de cada héroe suma o quita dados en los dos sentidos.',
  },
  'TOR.COMBAT.FOE_RESULT': {
    title: 'Tirada del adversario',
    line: 'El adversario saca {face} en el dado de Proeza: {total} contra NO {tn}, {icons} iconos: {outcome}.',
    variants: { eye: 'El adversario saca el Ojo: acierta sin más, con {icons} iconos.' },
    explanation:
      'Los adversarios tiran como los héroes, pero con los símbolos del dado de Proeza al revés: el Ojo vale 10 y es un éxito automático, y la runa vale 0. Sin Odio ni Determinación tiran Fatigados.',
  },
  'TOR.COMBAT.SPECIAL': {
    title: 'Daño especial',
    line: 'Un icono se gasta en {option}.',
    explanation:
      'Cada icono de un ataque que acierta compra un efecto extra: Golpe fuerte, Desviar, Perforar o Empujón con escudo para los héroes, y Golpe fuerte, Perforar, Romper escudo o Agarrar para los adversarios. Sin GM, el motor elige por defecto la opción que más daño hace.',
  },
  'TOR.COMBAT.PIERCING': {
    title: 'Golpe Perforante',
    line: 'Golpe Perforante: el dado de Proeza cuenta {value}.',
    explanation:
      'Si el dado de Proeza de un ataque que acierta llega a 10 (o saca la runa, en un héroe, o el Ojo, en un adversario), el golpe encuentra un hueco en la armadura. El objetivo tira Protección contra la Herida del arma y, si falla, queda herido.',
  },
  'TOR.COMBAT.DAMAGE': {
    title: 'Pérdida de Aguante',
    line: 'Pierde {loss} de Aguante: de {from} a {to}.',
    variants: {
      out: 'Pierde {loss} de Aguante: de {from} a {to}, y queda fuera de combate.',
      toughness:
        'El golpe lo dejaría a 0 de Aguante: por su dureza espantosa se convierte en un Golpe Perforante.',
      deathless: 'Caería a 0 de Aguante, pero gasta Odio y vuelve a {to}.',
      knockback:
        'Retrocede: pierde solo {loss} de Aguante (de {from} a {to}) y gasta su siguiente acción en recuperarse.',
    },
    explanation:
      'Un ataque que acierta resta su Daño del Aguante del objetivo. A 0, un adversario queda fuera de combate y un héroe cae inconsciente. Una vez por ronda, un héroe puede retroceder para perder la mitad, a cambio de su siguiente acción.',
  },
  'TOR.COMBAT.WOUND': {
    title: 'Herida',
    line: 'Herida grave: tarda {days} días en curarse.',
    variants: {
      cancelled: 'La Herida se anula gastando Odio.',
      slain: 'Acumula tantas Heridas como su Poder: muere.',
      wounded: 'Queda herido.',
      moderate: 'Herida leve: se cura al terminar el combate.',
      grievous: 'Herida gravísima: cae a 0 de Aguante y queda moribundo.',
      dying: 'Segunda Herida: queda moribundo.',
    },
    explanation:
      'Un héroe que falla la Protección queda Herido y un dado de Proeza marca la gravedad: con la runa es leve, con un número tarda esos días en curarse y con el Ojo cae moribundo. Una segunda Herida también lo deja moribundo. Un adversario muere cuando acumula tantas Heridas como su Poder.',
  },
  'TOR.COMBAT.FELL': {
    title: 'Habilidad terrible',
    line: '{ability}: {pool} de {from} a {to}.',
    variants: { noCost: '{ability}.' },
    explanation:
      'Los adversarios gastan Odio o Determinación en sus habilidades terribles. Sin GM, las usan siempre que pueden pagarlas y les sirven de algo.',
  },
  'TOR.COMBAT.POOL': {
    title: 'Odio y Determinación',
    line: 'Gasta 1 de {pool} para reforzarse: de {from} a {to}.',
    explanation:
      'Sin GM, un adversario gasta 1 punto para ganar (1d) en su ataque mientras le queden 2 o más, y 1 en cada tirada de Protección. Cuando se queda sin puntos, empieza las rondas Fatigado.',
  },
  'TOR.COMBAT.ESCAPE': {
    title: 'Huida',
    line: 'Logra huir del combate.',
    variants: {
      noRoll: 'Huye desde Retaguardia sin tirar.',
      failed: 'Intenta huir, pero no lo consigue.',
    },
    explanation:
      'Desde Retaguardia se huye sin tirar. Desde Defensiva (o Escaramuza) se hace una tirada de ataque y, si sale bien, el héroe deja el combate en vez de hacer daño.',
  },
  'TOR.COMBAT.TASK': {
    title: 'Tarea de combate',
    line: '{task}: sale bien.',
    variants: { failed: '{task}: no sale.' },
    explanation:
      'Cada postura tiene una tarea que sustituye al ataque: intimidar, reagrupar, proteger a un compañero o preparar un disparo. Se tira la habilidad que corresponde y cada icono mejora el efecto.',
  },
  'TOR.COMBAT.END': {
    title: 'Fin del combate',
    line: 'El combate termina tras {rounds} rondas: {outcome}.',
    explanation:
      'Al terminar, las Heridas leves se curan y los adversarios que quedan huyen o se rinden según la historia. El resultado queda en el registro de la partida.',
  },
  'TOR.MILESTONE': {
    title: 'Hito de experiencia',
    line: 'Hito «{milestone}»: cada héroe gana {skillPoints} puntos de Habilidad y {adventurePoints} de Aventura.',
    explanation:
      'En Strider Mode la experiencia llega con hitos: momentos importantes de la aventura. Cada escena o desafío da un solo hito, que gana cada héroe presente (un objetivo personal, solo quien lo logra). Los puntos se gastan en la Fase de Comunidad.',
  },
  'TOR.FELLOWSHIP': {
    title: 'Fase de Comunidad',
    line: 'Empieza una Fase de Comunidad de {days} días.',
    variants: { yule: 'Llega Yule: la Fase de Comunidad dura todo el invierno ({days} días).' },
    explanation:
      'Entre aventuras la Compañía descansa en un refugio seguro: se recupera, gasta la experiencia y elige empresas. Más o menos una de cada tres Fases es Yule, el fin de año, más larga y con más recompensas.',
  },
  'TOR.FELLOWSHIP.REST': {
    title: 'Descanso',
    line: '{hero} recupera {hope} de Esperanza; queda con {endurance} de Aguante y {fatigue} de Fatiga.',
    variants: {
      ranger:
        '{hero} recupera {hope} de Esperanza (un Montaraz, como mucho la mitad de su CORAZÓN); queda con {endurance} de Aguante y {fatigue} de Fatiga.',
      wounded:
        '{hero} recupera {hope} de Esperanza, pero su herida aún no sana: queda con {endurance} de Aguante y {fatigue} de Fatiga.',
    },
    explanation:
      'Descansar entre aventuras devuelve tanta Esperanza como el CORAZÓN del héroe (toda en Yule). Cada día en un refugio seguro cuenta como un Descanso Prolongado: vuelve el Aguante, baja 1 la Fatiga y las heridas sanan si bastan los días.',
  },
  'TOR.FELLOWSHIP.YULE': {
    title: 'Yule',
    line: '{hero} cumple un año más y gana {wits} puntos de Habilidad (su INGENIO).',
    explanation:
      'En Yule los héroes reflexionan sobre lo vivido: cada uno gana tantos puntos de Habilidad como su INGENIO y suma un año a su edad. Es también el único momento para las empresas más largas, como criar a un heredero o curar cicatrices.',
  },
  'TOR.FELLOWSHIP.SHADOW': {
    title: 'Recuperación espiritual',
    line: '{hero} quita {removed} de Sombra.',
    variants: {
      elf: '{hero} quita {removed} de Sombra: a los Elfos les cuesta olvidar y quitan 1 como mucho.',
    },
    explanation:
      'Si la aventura estorbó al Enemigo, cada héroe quita Sombra: 1 punto si apenas lo frenó, 2 si le hizo daño y 3 si llamó la atención del Señor Oscuro. Sin Maestro del Saber, la Compañía lo decide junta. Las cicatrices no se van así.',
  },
  'TOR.ADVANCE': {
    title: 'Mejora',
    line: '{hero} sube {what} de {from} a {to} ({cost} puntos de Habilidad).',
    variants: { adventure: '{hero} sube {what} de {from} a {to} ({cost} puntos de Aventura).' },
    explanation:
      'En la Fase de Comunidad los puntos se gastan en mejorar: las habilidades con puntos de Habilidad; las competencias, VALOR y SABIDURÍA con puntos de Aventura. Subir a un nivel cuesta 4, 8, 12, 20, 26 o 30 puntos. En cada Fase, un rango como mucho por habilidad y por competencia, y VALOR o SABIDURÍA (no los dos). VALOR trae una Recompensa y SABIDURÍA una Virtud.',
  },
  'TOR.UNDERTAKING': {
    title: 'Empresa',
    line: '{hero} elige la empresa «{undertaking}».',
    variants: {
      free: 'Empresa gratuita: «{undertaking}».',
      company: 'La Compañía elige la empresa «{undertaking}».',
    },
    explanation:
      'Las empresas son proyectos que solo caben en un descanso largo. En una Fase normal la Compañía elige una; en Yule, una cada héroe. Si alguien tiene la vocación adecuada, la Compañía elige además una gratuita. Todas distintas, salvo las de Yule.',
  },
  'TOR.FELLOWSHIP.END': {
    title: 'Vuelta a la aventura',
    line: 'Termina la Fase de Comunidad y la Conciencia del Ojo vuelve a {eye}.',
    explanation:
      'Al volver a la aventura el Ojo pierde la pista de la Compañía y su Conciencia vuelve al valor inicial. Las canciones de la Compañía se pueden cantar otra vez, una vez cada una.',
  },
  'TOR.COUNCIL.START': {
    title: 'Consejo',
    line: 'Empieza un consejo: Resistencia {resistance}, con la audiencia {attitude}.',
    variants: {
      told: 'La Tabla de Respuestas decide: Resistencia {resistance}, con la audiencia {attitude}.',
    },
    explanation:
      'Un consejo es una escena en la que la Compañía pide algo a alguien poderoso o desconfiado. La Resistencia mide la petición: 3 si es razonable, 6 si es audaz y 9 si es descabellada. La actitud de la audiencia pone o quita un dado en cada tirada de Interacción. Si la mesa duda, elige dos opciones, marca una como probable y la Tabla de Respuestas decide.',
  },
  'TOR.COUNCIL.INTRODUCTION': {
    title: 'Presentación',
    line: 'Buena Presentación: tendrán {timeLimit} tiradas de Interacción.',
    variants: {
      failed:
        'La Presentación sale mal: tendrán {timeLimit} tiradas, y si no llegan a la Resistencia, el consejo acabará en desastre.',
    },
    explanation:
      'El portavoz abre el consejo con una tirada de Presencia, Cortesía o Acertijos. El tiempo, es decir, las tiradas de Interacción que tendrán, es igual a la Resistencia, y si la Presentación sale bien cada icono suma una más. Si sale mal el tiempo no cambia, pero quedarse cortos será un desastre.',
  },
  'TOR.COUNCIL.INTERACTION': {
    title: 'Interacción',
    line: 'Suman {gained}: llevan {successes} de {resistance} éxitos tras {attempts} de {timeLimit} tiradas.',
    variants: {
      success: 'Suman {gained} y llegan a {successes} de {resistance}: la audiencia accede.',
      timeUp:
        'Suman {gained} y se acaba el tiempo con {successes} de {resistance} éxitos: la mesa elige cómo termina.',
      disaster:
        'Se acaba el tiempo con {successes} de {resistance} éxitos: el consejo acaba en desastre.',
    },
    explanation:
      'Cada héroe habla con la habilidad que pegue con su manera de convencer: Alentar, Perspicacia, Persuadir, Acertijos o Canto. Cada tirada con éxito suma 1, y cada icono, 1 más. Si llegan a la Resistencia antes de agotar el tiempo, la audiencia accede.',
  },
  'TOR.COUNCIL.END': {
    title: 'Fin del consejo',
    line: 'El consejo termina en {outcome} ({successes} de {resistance} éxitos).',
    variants: {
      withdrawn:
        'La Compañía se retira del consejo con {successes} de {resistance} éxitos: es un fracaso.',
    },
    explanation:
      'Si llegan a la Resistencia, consiguen lo que pedían. Si se acaba el tiempo con algún éxito, la mesa elige entre el fracaso y un éxito con pesar, cuyo precio inspira la Tabla del Saber. Sin ningún éxito, o tras una mala Presentación, el consejo acaba en desastre. Retirarse antes de tiempo es un fracaso.',
  },
  'TOR.MADNESS': {
    title: 'Ataque de locura',
    line: '{hero} pierde el control: quita {removed} de Sombra y da el paso {step} de su Sendero.',
    variants: {
      last: '{hero} pierde el control: quita {removed} de Sombra y da el último paso de su Sendero. La próxima vez caerá ante la Sombra.',
    },
    explanation:
      'Cuando la Sombra de un héroe (puntos y cicatrices) llega a su Esperanza máxima, todas sus tiradas son Desfavorecidas hasta que sufre un ataque de locura. Al pasar, quita todos sus puntos de Sombra, pero no las cicatrices, y gana el siguiente Defecto del Sendero de su vocación. Con los cuatro Defectos, la próxima vez que llegue al límite cae ante la Sombra.',
  },
  'TOR.HARDEN_WILL': {
    title: 'Endurecer la voluntad',
    line: '{hero} endurece su voluntad: cambia {removed} de Sombra por una cicatriz.',
    explanation:
      'Antes de que la Sombra llegue a su Esperanza máxima, un héroe puede sacar fuerzas de lo más hondo y quitarse toda la Sombra a cambio de una sola cicatriz. Las cicatrices cuentan como Sombra y solo se curan en una Fase de Comunidad de Yule.',
  },
  'TOR.QUEST.START': {
    title: 'Misión de Mecenas',
    line: '{patron} encarga la misión {number}, elegida por la mesa.',
    variants: {
      roll: 'Sale un {die} en el dado de Éxito: {patron} encarga la misión {number}.',
      next: '{patron} encarga la siguiente misión que les quedaba: la {number}.',
    },
    explanation:
      'Cada Mecenas tiene seis misiones que encajan con lo que persigue. La mesa elige una, tira un dado de Éxito o acepta la siguiente que aún no cumplió. Después imagina cómo se la encarga el Mecenas y responde a sus preguntas abiertas, con ayuda de la Tabla de Respuestas o la del Saber si quiere.',
  },
  'TOR.QUEST.END': {
    title: 'Fin de la misión',
    line: 'La Compañía cumple la misión {number} de {patron}.',
    variants: {
      abandoned: 'La Compañía abandona la misión {number} de {patron}.',
    },
    explanation:
      'Cumplir la misión de un Mecenas da el hito «Cumplir la misión de un Mecenas», y en la próxima Fase de Comunidad pueden contárselo. Abandonarla no da hito; pueden pedirle otra cuando quieran.',
  },
  'TOR.VIRTUE': {
    title: 'Virtud',
    line: '«{virtue}» mejora la tirada.',
    variants: {
      inspired: '«{virtue}» lo deja Inspirado: la Esperanza suma dos dados en vez de uno.',
      shadowInspired: '«{virtue}»: gana 1 de Sombra y queda Inspirado en esta tirada.',
      magical: '«{virtue}»: gasta 1 de Esperanza y la tirada es un éxito mágico.',
      favoured: '«{virtue}» hace Favorecida la tirada.',
      friendly: '«{virtue}»: la audiencia es Amistosa con él en esta tirada.',
      rumour: '«{virtue}»: si la tirada sale bien, oirá un rumor.',
      pool: '«{virtue}»: el golpe le quita además Odio o Determinación.',
      foeProtection: '«{virtue}» hace Desfavorecida la Protección del enemigo.',
      parry: '«{virtue}» suma 2 a su Parada.',
      wound: '«{virtue}»: dos dados para la gravedad de la Herida, y cuenta el mejor.',
      destiny: '«{virtue}»: la Herida debía matarlo, pero sigue vivo y sube 2 su Esperanza máxima.',
      secondary: '«{virtue}» le deja hacerlo como acción secundaria: aún puede atacar.',
      recover: '«{virtue}»: recobra Aguante al acabar la pelea.',
      border:
        '«{virtue}»: el suceso se tira como en Tierras Fronterizas, con dos dados y el mejor.',
      council: '«{virtue}» da más tiempo para la Interacción del consejo.',
      rest: '«{virtue}» mejora el descanso.',
    },
    explanation:
      'Las Virtudes son los dones de cada héroe. Unas cuentan solas en cuanto se cumple su condición; otras las elige el jugador antes de tirar, y algunas se agotan hasta el siguiente combate, consejo, viaje o Fase de Comunidad.',
  },
  'TOR.REST': {
    title: 'Descanso',
    line: '{kind} de {hero}: recupera {endurance} de Aguante y {hope} de Esperanza, y pierde {fatigue} de Fatiga.',
    variants: {
      wounded:
        '{kind} de {hero}, que está Herido: recupera {endurance} de Aguante y {hope} de Esperanza, y pierde {fatigue} de Fatiga.',
    },
    explanation:
      'En un Descanso Corto, de una hora, se recupera tanto Aguante como la FUERZA. En uno Prolongado, una noche de sueño, se recupera todo. A quien está Herido, el Corto no le devuelve nada y el Prolongado solo su FUERZA. Dormir en un lugar seguro quita además 1 de Fatiga.',
  },
  'TOR.HARM': {
    title: 'Daño fuera de combate',
    line: '{source}, daño {level}: el dado de Proeza saca {face} y pierde {loss} de Aguante ({from} → {to}).',
    variants: {
      rune: '{source}, daño {level}: el dado de Proeza saca {face} y sale ileso.',
      eye: '{source}, daño {level}: el dado de Proeza saca {face} y pierde todo el Aguante ({from} → {to}).',
    },
    explanation:
      'El frío, las caídas, el fuego, la asfixia y el veneno quitan tanto Aguante como saque un dado de Proeza. Con la runa no pasa nada y con el Ojo se pierde todo. Si el daño es moderado se tiran dos dados y cuenta el que menos duele; si es atroz, el que más.',
  },
  'TOR.HARM.ZERO': {
    title: 'Sin Aguante',
    line: '{source}: llega a 0 de Aguante y queda moribundo.',
    explanation:
      'Quien llega a 0 de Aguante por el frío, la asfixia o el veneno queda moribundo: si nadie lo atiende en una hora, muere. Una caída o el fuego dejan, en cambio, una Herida.',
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
  'TOR.JOURNEY.TARGET': {
    title: 'Event target',
    line: 'The Success die shows {die}: the event falls to the {role}, who rolls {skill}.',
    explanation:
      'With three or four heroes, each one takes a journey role. Before each event a Success die picks who faces it: 1-2 the Scouts, 3-4 the Look-outs, 5-6 the Hunters. Whoever holds that role rolls the role’s skill, and another hero in the same role may support them.',
  },
  'TOR.SUPPORT': {
    title: 'Support',
    line: 'Another hero spends 1 Hope to support the roll: one more Success die.',
    variants: {
      focus: 'The roller is the supporter’s Fellowship Focus: for 1 Hope, two more Success dice.',
    },
    explanation:
      'A hero with ranks in a fitting skill may support another hero’s roll by spending 1 Hope: one more Success die, or two if the roller is their Fellowship Focus. Only one hero may support each roll.',
  },
  'TOR.FOCUS.SHADOW': {
    title: 'Shadow for the Focus',
    line: 'The hero was Wounded: those who have them as Fellowship Focus ({heroes}) gain 1 Shadow, no roll allowed.',
    variants: {
      madness:
        'The hero suffered a bout of madness: those who have them as Fellowship Focus ({heroes}) gain 1 Shadow, no roll allowed.',
      harm: 'The hero came to serious harm: those who have them as Fellowship Focus ({heroes}) gain 1 Shadow, no roll allowed.',
    },
    explanation:
      'Each hero may choose another member of the Company as their Fellowship Focus. If their Focus is Wounded, suffers a bout of madness or comes to other serious harm, they gain 1 Shadow and cannot roll to avoid it.',
  },
  'TOR.JOURNEY.EVENT': {
    title: 'Journey event',
    line: '{region}: the Feat die shows {face}, so the event is “{event}”.',
    variants: {
      bonus:
        '{region}: with +1 for the maps pondered, the Feat die stands at {face}, so the event is “{event}”.',
    },
    explanation:
      'Each stage of a journey rolls a Feat die to see what happens: Favoured in border lands, Ill-favoured in dark lands. The result sets the kind of event and the Fatigue it leaves. A lone hero uses the Strider table; two or more use the core table, where everyone gains the Fatigue.',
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
  'TOR.COMBAT.ROUND': {
    title: 'Combat round',
    line: 'Round {round} begins.',
    explanation:
      'Each round the heroes act in stance order (Forward, Open, Defensive and Rearward) and then the adversaries attack. Start-of-round effects such as fear of fire or sunlight apply, and anyone left without Hate or Resolve fights Weary.',
  },
  'TOR.COMBAT.ATTACK': {
    title: 'Attack',
    line: 'Attack against TN {tn} (enemy Parry {parry}): {stanceDice} dice from stance and {bonusDice} from other effects.',
    variants: {
      foe: 'The adversary attacks against TN {tn}, the hero’s Parry: {stanceDice} dice from the hero’s stance and {bonusDice} from other effects.',
    },
    explanation:
      'A hero rolls their weapon proficiency against their STRENGTH TN plus the enemy’s Parry. An adversary rolls its attack rating against the hero’s Parry, shield included. Each hero’s stance adds or removes dice both ways.',
  },
  'TOR.COMBAT.FOE_RESULT': {
    title: 'Adversary roll',
    line: 'The adversary rolls {face} on the Feat die: {total} against TN {tn}, {icons} icons: {outcome}.',
    variants: { eye: 'The adversary rolls the Eye: an automatic hit, with {icons} icons.' },
    explanation:
      'Adversaries roll like heroes, but the Feat die symbols are swapped: the Eye is worth 10 and is an automatic success, and the rune is worth 0. Without Hate or Resolve they roll Weary.',
  },
  'TOR.COMBAT.SPECIAL': {
    title: 'Special damage',
    line: 'An icon is spent on {option}.',
    explanation:
      'Each icon on a successful attack buys an extra effect: Heavy Blow, Fend Off, Pierce or Shield Thrust for heroes, and Heavy Blow, Pierce, Break Shield or Seize for adversaries. Without a GM, the engine picks the most damaging option by default.',
  },
  'TOR.COMBAT.PIERCING': {
    title: 'Piercing Blow',
    line: 'Piercing Blow: the Feat die counts as {value}.',
    explanation:
      'If the Feat die of a successful attack reaches 10 (or shows the rune for a hero, or the Eye for an adversary), the blow finds a gap in the armour. The target rolls Protection against the weapon’s Injury and is wounded on a failure.',
  },
  'TOR.COMBAT.DAMAGE': {
    title: 'Endurance loss',
    line: 'Loses {loss} Endurance: from {from} to {to}.',
    variants: {
      out: 'Loses {loss} Endurance: from {from} to {to}, and is out of the fight.',
      toughness:
        'The blow would drop it to 0 Endurance: its hideous toughness turns it into a Piercing Blow instead.',
      deathless: 'It would drop to 0 Endurance, but spends Hate and returns to {to}.',
      knockback:
        'Knocked back: loses only {loss} Endurance (from {from} to {to}) and spends the next action recovering.',
    },
    explanation:
      'A successful attack subtracts its Damage from the target’s Endurance. At 0, an adversary is out of the fight and a hero falls unconscious. Once per round, a hero can be knocked back to lose half, at the cost of their next action.',
  },
  'TOR.COMBAT.WOUND': {
    title: 'Wound',
    line: 'Severe injury: it takes {days} days to heal.',
    variants: {
      cancelled: 'The Wound is cancelled by spending Hate.',
      slain: 'As many Wounds as its Might: it is slain.',
      wounded: 'It is wounded.',
      moderate: 'Moderate injury: it heals when the fight ends.',
      grievous: 'Grievous injury: drops to 0 Endurance and is dying.',
      dying: 'Second Wound: the hero is dying.',
    },
    explanation:
      'A hero who fails Protection is Wounded and a Feat die sets the severity: the rune means moderate, a number is the days it takes to heal and the Eye leaves them dying. A second Wound also leaves them dying. An adversary is slain once it has as many Wounds as its Might.',
  },
  'TOR.COMBAT.FELL': {
    title: 'Fell ability',
    line: '{ability}: {pool} from {from} to {to}.',
    variants: { noCost: '{ability}.' },
    explanation:
      'Adversaries spend Hate or Resolve on their fell abilities. Without a GM, they use them whenever they can pay and it helps them.',
  },
  'TOR.COMBAT.POOL': {
    title: 'Hate and Resolve',
    line: 'Spends 1 {pool} to press on: from {from} to {to}.',
    explanation:
      'Without a GM, an adversary spends 1 point to gain 1d on its attack while it has 2 or more, and 1 on every Protection roll. Once it runs out, it starts each round Weary.',
  },
  'TOR.COMBAT.ESCAPE': {
    title: 'Escape',
    line: 'Gets away from the fight.',
    variants: {
      noRoll: 'Leaves from Rearward without rolling.',
      failed: 'Tries to get away, but fails.',
    },
    explanation:
      'From Rearward a hero leaves without rolling. From Defensive (or Skirmish) they make an attack roll and, on a success, leave the fight instead of dealing damage.',
  },
  'TOR.COMBAT.TASK': {
    title: 'Combat task',
    line: '{task}: it works.',
    variants: { failed: '{task}: it fails.' },
    explanation:
      'Each stance has a task that replaces the attack: intimidate, rally, protect a companion or prepare a shot. You roll the matching skill and every icon improves the effect.',
  },
  'TOR.COMBAT.END': {
    title: 'End of combat',
    line: 'The fight ends after {rounds} rounds: {outcome}.',
    explanation:
      'When it ends, moderate injuries heal and the remaining adversaries flee or surrender as the story says. The outcome is kept in the game log.',
  },
  'TOR.MILESTONE': {
    title: 'Experience milestone',
    line: 'Milestone “{milestone}”: each hero gains {skillPoints} Skill points and {adventurePoints} Adventure points.',
    explanation:
      'In Strider Mode experience comes from milestones: important moments of the adventure. Each scene or challenge gives a single milestone, earned by every hero present (a personal goal, only by whoever achieves it). Points are spent in the Fellowship Phase.',
  },
  'TOR.FELLOWSHIP': {
    title: 'Fellowship Phase',
    line: 'A {days}-day Fellowship Phase begins.',
    variants: { yule: 'Yule comes: the Fellowship Phase lasts the whole winter ({days} days).' },
    explanation:
      'Between adventures the Company rests in a safe haven: it recovers, spends experience and chooses undertakings. About one phase in three is Yule, the end of the year, longer and more rewarding.',
  },
  'TOR.FELLOWSHIP.REST': {
    title: 'Rest',
    line: '{hero} regains {hope} Hope; Endurance is now {endurance} and Fatigue {fatigue}.',
    variants: {
      ranger:
        '{hero} regains {hope} Hope (a Ranger, at most half their HEART); Endurance is now {endurance} and Fatigue {fatigue}.',
      wounded:
        '{hero} regains {hope} Hope, but the wound has not healed yet: Endurance is now {endurance} and Fatigue {fatigue}.',
    },
    explanation:
      'Resting between adventures gives back as much Hope as the hero’s HEART (all of it at Yule). Each day in a safe haven counts as a Prolonged Rest: Endurance returns, Fatigue drops by 1 and wounds heal if the days are enough.',
  },
  'TOR.FELLOWSHIP.YULE': {
    title: 'Yule',
    line: '{hero} grows a year older and gains {wits} Skill points (their WITS).',
    explanation:
      'At Yule heroes reflect on what they lived through: each gains as many Skill points as their WITS and adds a year to their age. It is also the only time for the longest undertakings, such as raising an heir or healing scars.',
  },
  'TOR.FELLOWSHIP.SHADOW': {
    title: 'Spiritual recovery',
    line: '{hero} removes {removed} Shadow.',
    variants: {
      elf: '{hero} removes {removed} Shadow: Elves find it hard to forget and remove 1 at most.',
    },
    explanation:
      'If the adventure hindered the Enemy, each hero removes Shadow: 1 point if it barely slowed it, 2 if it did it harm and 3 if it caught the Dark Lord’s attention. Without a Loremaster, the Company decides together. Scars do not go this way.',
  },
  'TOR.ADVANCE': {
    title: 'Advancement',
    line: '{hero} raises {what} from {from} to {to} ({cost} Skill points).',
    variants: { adventure: '{hero} raises {what} from {from} to {to} ({cost} Adventure points).' },
    explanation:
      'In the Fellowship Phase points buy improvements: skills with Skill points; combat proficiencies, VALOUR and WISDOM with Adventure points. Reaching a level costs 4, 8, 12, 20, 26 or 30 points. Each phase, at most one rank per skill and per proficiency, and VALOUR or WISDOM (not both). VALOUR brings a Reward and WISDOM a Virtue.',
  },
  'TOR.UNDERTAKING': {
    title: 'Undertaking',
    line: '{hero} takes up the undertaking “{undertaking}”.',
    variants: {
      free: 'Free undertaking: “{undertaking}”.',
      company: 'The Company takes up the undertaking “{undertaking}”.',
    },
    explanation:
      'Undertakings are projects that only fit in a long rest. In an ordinary phase the Company picks one; at Yule, one per hero. If someone has the right calling, the Company also picks a free one. All must differ, except Yule ones.',
  },
  'TOR.FELLOWSHIP.END': {
    title: 'Back to adventure',
    line: 'The Fellowship Phase ends and Eye Awareness returns to {eye}.',
    explanation:
      "Back on the road the Eye loses track of the Company, and its Awareness returns to the starting value. The Company's songs can be sung again, once each.",
  },
  'TOR.COUNCIL.START': {
    title: 'Council',
    line: 'A council begins: Resistance {resistance}; the audience is {attitude}.',
    variants: {
      told: 'The Telling Table decides: Resistance {resistance}; the audience is {attitude}.',
    },
    explanation:
      'A council is a scene where the Company asks something of someone powerful or wary. Resistance measures the request: 3 if reasonable, 6 if bold and 9 if outrageous. The attitude of the audience adds or removes one die on each Interaction roll. If the table is unsure, it picks two options, marks one as likely and lets the Telling Table decide.',
  },
  'TOR.COUNCIL.INTRODUCTION': {
    title: 'Introduction',
    line: 'A good Introduction: they will have {timeLimit} Interaction rolls.',
    variants: {
      failed:
        'The Introduction goes badly: they will have {timeLimit} rolls, and falling short of the Resistance will end in disaster.',
    },
    explanation:
      'The spokesperson opens the council with an Awe, Courtesy or Riddle roll. The time limit, the number of Interaction rolls they get, equals the Resistance, and on a successful Introduction each icon adds one more. On a failure the limit stays the same, but falling short becomes a disaster.',
  },
  'TOR.COUNCIL.INTERACTION': {
    title: 'Interaction',
    line: 'They gain {gained}: {successes} of {resistance} successes after {attempts} of {timeLimit} rolls.',
    variants: {
      success: 'They gain {gained} and reach {successes} of {resistance}: the audience agrees.',
      timeUp:
        'They gain {gained} and time runs out with {successes} of {resistance} successes: the table chooses the ending.',
      disaster:
        'Time runs out with {successes} of {resistance} successes: the council ends in disaster.',
    },
    explanation:
      'Each hero speaks with the skill that fits their way of convincing: Enhearten, Insight, Persuade, Riddle or Song. Each successful roll adds 1, and each icon 1 more. If they reach the Resistance before time runs out, the audience agrees.',
  },
  'TOR.COUNCIL.END': {
    title: 'End of the council',
    line: 'The council ends in {outcome} ({successes} of {resistance} successes).',
    variants: {
      withdrawn:
        'The Company withdraws from the council with {successes} of {resistance} successes: a failure.',
    },
    explanation:
      'Reaching the Resistance gets them what they asked for. If time runs out with some successes, the table chooses between failure and success with woe, whose price the Lore Table inspires. With no successes, or after a failed Introduction, the council ends in disaster. Withdrawing early is a failure.',
  },
  'TOR.MADNESS': {
    title: 'Bout of madness',
    line: '{hero} loses control: {removed} Shadow is removed and they take step {step} of their Shadow Path.',
    variants: {
      last: '{hero} loses control: {removed} Shadow is removed and they take the last step of their Shadow Path. Next time they will fall to the Shadow.',
    },
    explanation:
      "When a hero's Shadow (points and scars) reaches their maximum Hope, all their rolls are Ill-favoured until they suffer a bout of madness. Afterwards they remove all their Shadow points, but not the scars, and gain the next Flaw of their calling's Shadow Path. With all four Flaws, the next time they reach the limit they fall to the Shadow.",
  },
  'TOR.HARDEN_WILL': {
    title: 'Harden will',
    line: '{hero} hardens their will: {removed} Shadow becomes a single scar.',
    explanation:
      'Before their Shadow reaches their maximum Hope, a hero may dig deep and remove all of it in exchange for a single Shadow scar. Scars count as Shadow and only heal in a Yule Fellowship Phase.',
  },
  'TOR.QUEST.START': {
    title: 'Patron quest',
    line: '{patron} gives quest {number}, chosen by the table.',
    variants: {
      roll: 'The Success die shows {die}: {patron} gives quest {number}.',
      next: '{patron} gives the next quest still left to them: number {number}.',
    },
    explanation:
      'Each patron has six quests that fit their aims. The table picks one, rolls a Success die or accepts the next one not yet completed. Then it pictures how the patron hands it over and answers its open questions, with help from the Telling Table or the Lore Table if it likes.',
  },
  'TOR.QUEST.END': {
    title: 'End of the quest',
    line: 'The Company completes quest {number} from {patron}.',
    variants: {
      abandoned: 'The Company abandons quest {number} from {patron}.',
    },
    explanation:
      'Completing a patron’s quest earns the “Complete a patron’s mission” milestone, and the Company can report it in the next Fellowship Phase. Abandoning it earns no milestone; they can ask for another whenever they like.',
  },
  'TOR.VIRTUE': {
    title: 'Virtue',
    line: '“{virtue}” improves the roll.',
    variants: {
      inspired: '“{virtue}” leaves them Inspired: Hope adds two dice instead of one.',
      shadowInspired: '“{virtue}”: they gain 1 Shadow and are Inspired on this roll.',
      magical: '“{virtue}”: they spend 1 Hope and the roll is a Magical success.',
      favoured: '“{virtue}” makes the roll Favoured.',
      friendly: '“{virtue}”: the audience is Friendly to them on this roll.',
      rumour: '“{virtue}”: if the roll succeeds, they hear a rumour.',
      pool: '“{virtue}”: the blow also costs Hate or Resolve.',
      foeProtection: '“{virtue}” makes the enemy’s Protection Ill-favoured.',
      parry: '“{virtue}” adds 2 to their Parry.',
      wound: '“{virtue}”: two dice for the severity of the Wound, and the best one counts.',
      destiny:
        '“{virtue}”: the Wound should have killed them, but they live and their maximum Hope rises by 2.',
      secondary: '“{virtue}” lets them do it as a secondary action: they can still attack.',
      recover: '“{virtue}”: they regain Endurance when the fight ends.',
      border:
        '“{virtue}”: the event is rolled as in a Border Land, with two dice and the best one.',
      council: '“{virtue}” gives more time for the council’s Interaction.',
      rest: '“{virtue}” improves the rest.',
    },
    explanation:
      'Virtues are each hero’s gifts. Some count by themselves as soon as their condition is met; others are chosen by the player before rolling, and a few run out until the next combat, council, journey or Fellowship Phase.',
  },
  'TOR.REST': {
    title: 'Rest',
    line: '{kind} for {hero}: regains {endurance} Endurance and {hope} Hope, and sheds {fatigue} Fatigue.',
    variants: {
      wounded:
        '{kind} for {hero}, who is Wounded: regains {endurance} Endurance and {hope} Hope, and sheds {fatigue} Fatigue.',
    },
    explanation:
      'On a Short Rest, one hour, heroes regain Endurance equal to their STRENGTH. On a Prolonged Rest, a night’s sleep, they regain it all. For the Wounded, a Short Rest gives nothing back and a Prolonged one only their STRENGTH. Sleeping in a safe place also removes 1 Fatigue.',
  },
  'TOR.HARM': {
    title: 'Harm outside combat',
    line: '{source}, {level} harm: the Feat die shows {face} and they lose {loss} Endurance ({from} → {to}).',
    variants: {
      rune: '{source}, {level} harm: the Feat die shows {face} and they come out unharmed.',
      eye: '{source}, {level} harm: the Feat die shows {face} and they lose all their Endurance ({from} → {to}).',
    },
    explanation:
      'Cold, falls, fire, suffocation and poison take as much Endurance as a Feat die shows. The rune means no harm and the Eye takes it all. On moderate harm two dice are rolled and the one that hurts less counts; on grievous harm, the one that hurts more.',
  },
  'TOR.HARM.ZERO': {
    title: 'No Endurance left',
    line: '{source}: they drop to 0 Endurance and are dying.',
    explanation:
      'Whoever drops to 0 Endurance from cold, suffocation or poison is dying: unless someone tends to them within the hour, they die. A fall or fire leaves a Wound instead.',
  },
};
