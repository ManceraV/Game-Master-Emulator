/**
 * Nivel 1 de explicación (docs/03 §3.5): una línea factual bajo cada tarjeta del feed.
 * Sin narrativa: qué se tiró, contra qué y qué salió.
 */
import type { OracleEvent } from '@gme/contracts';
import {
  CHAOS_MODIFIER,
  type FateQuestionResult,
  type ListKind,
  ODDS_MODIFIER,
  type RuleId,
} from '@gme/engine';
import { internalLabel, label, type LabelGroup } from './labels.ts';
import { capitalize, formatNumber, formatSigned, joinList, type Locale } from './locale.ts';
import { tableName } from './packs/index.ts';
import { torEventLine } from './tor/explain.ts';

export interface ExplainContext {
  /** Nombre de un elemento de lista (hilo, personaje) a partir de su id. */
  elementName?: (elementId: string) => string | undefined;
}

type EventOf<K extends OracleEvent['kind']> = Extract<OracleEvent, { kind: K }>;

/** Primer parámetro numérico `name` de la primera regla `rule` de la traza. */
function traceNumber(event: OracleEvent, rule: RuleId, name: string): number | null {
  const step = event.trace.find((s) => s.rule === rule);
  const value = step?.params[name];
  return typeof value === 'number' ? value : null;
}

function traceString(event: OracleEvent, rule: RuleId, name: string): string | null {
  const step = event.trace.find((s) => s.rule === rule);
  const value = step?.params[name];
  return typeof value === 'string' ? value : null;
}

const hasRule = (event: OracleEvent, rule: RuleId): boolean =>
  event.trace.some((s) => s.rule === rule);

function truncate(text: string, max = 80): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

const words = (pair: readonly [string, string]): string => `${pair[0]} · ${pair[1]}`;

class Explainer {
  private readonly locale: Locale;
  private readonly context: ExplainContext;

  constructor(locale: Locale, context: ExplainContext) {
    this.locale = locale;
    this.context = context;
  }

  l(group: LabelGroup, value: string): string {
    return label(group, value, this.locale);
  }

  n(value: number): string {
    return formatNumber(value, this.locale);
  }

  s(value: number): string {
    return formatSigned(value, this.locale);
  }

  name(elementId: string | null): string {
    const known = elementId === null ? undefined : this.context.elementName?.(elementId);
    return known ?? (this.locale === 'es' ? 'un elemento de la lista' : 'a list item');
  }

  /** «Nombre del hilo», o «el hilo» si no se conoce. */
  thread(threadId: string): string {
    const known = this.context.elementName?.(threadId);
    if (known !== undefined) return this.locale === 'es' ? `«${known}»` : `"${known}"`;
    return this.locale === 'es' ? 'el hilo' : 'the thread';
  }

  /** "Sí" o "Sí excepcional, que cuenta como Sí". */
  answer(fate: FateQuestionResult): string {
    const answer = this.l('answer', fate.answer);
    if (fate.rawAnswer === fate.answer) return answer;
    const raw = this.l('answer', fate.rawAnswer);
    return this.locale === 'es'
      ? `${raw}, que cuenta como ${answer}`
      : `${raw}, counted as ${answer}`;
  }

  /** "42" con la tabla; "13 en 2d10" con la tirada. */
  fateRoll(fate: FateQuestionResult): string {
    if (fate.chart) return this.n(fate.chart.roll);
    const total = fate.check?.total ?? 0;
    return this.locale === 'es' ? `${this.n(total)} en 2d10` : `${this.n(total)} on 2d10`;
  }

  chaos(fate: FateQuestionResult, asRpgRule: boolean): string {
    const es = this.locale === 'es';
    const word = es ? 'Caos' : 'Chaos';
    if (asRpgRule) {
      return es
        ? `${word} ${fate.effectiveChaosFactor} (regla del juego)`
        : `${word} ${fate.effectiveChaosFactor} (game rule)`;
    }
    if (fate.effectiveChaosFactor !== fate.chaosFactor) {
      return es
        ? `${word} ${fate.chaosFactor} (cuenta como ${fate.effectiveChaosFactor})`
        : `${word} ${fate.chaosFactor} (counts as ${fate.effectiveChaosFactor})`;
    }
    return `${word} ${fate.chaosFactor}`;
  }

  randomEventSuffix(fate: FateQuestionResult): string {
    const es = this.locale === 'es';
    if (fate.randomEvent.suppressed) {
      return es
        ? ' Salió un doble, pero el Evento Aleatorio se ignora por ser regla del juego.'
        : ' Doubles came up, but the Random Event is ignored because this is a game rule.';
    }
    if (fate.randomEvent.triggered) return es ? ' ¡Evento Aleatorio!' : ' Random Event!';
    return '';
  }

  fateQuestion(event: EventOf<'fateQuestion'>): string {
    const fate = event.value;
    const es = this.locale === 'es';
    const odds = this.l('odds', fate.odds);
    const answer = this.answer(fate);
    let main: string;
    if (fate.check) {
      const [a, b] = fate.check.dice;
      const oddsMod = this.s(ODDS_MODIFIER[fate.odds]);
      const chaosMod = this.s(CHAOS_MODIFIER[fate.effectiveChaosFactor]);
      main = es
        ? `2d10 = ${a} + ${b} (${oddsMod} probabilidad, ${chaosMod} caos) = ${fate.check.total} → ${answer}.`
        : `2d10 = ${a} + ${b} (${oddsMod} odds, ${chaosMod} chaos) = ${fate.check.total} → ${answer}.`;
    } else {
      const chaos = this.chaos(fate, event.input.asRpgRule === true);
      const yes = fate.chart?.cell.yes ?? 0;
      const roll = fate.chart?.roll ?? 0;
      main = es
        ? `${odds} con ${chaos} da ${yes} %; salió ${roll} → ${answer}.`
        : `${odds} at ${chaos} gives ${yes}%; rolled ${roll} → ${answer}.`;
    }
    return main + this.randomEventSuffix(fate);
  }

  randomEvent(event: EventOf<'randomEvent'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const focus = this.l('focus', v.focus);
    let text: string;
    if (v.emptyListFallback && v.rolledFocus !== null) {
      const rolled = this.l('focus', v.rolledFocus);
      text = es
        ? `Foco: ${rolled}, pero la lista está vacía → ${focus}`
        : `Focus: ${rolled}, but the list is empty → ${focus}`;
    } else if (FORCED_FOCUS_CAUSES.has(event.input.cause)) {
      text = es ? `Foco fijado por la regla: ${focus}` : `Focus set by the rule: ${focus}`;
    } else if (v.chosen) {
      text = es ? `Foco elegido: ${focus}` : `Chosen focus: ${focus}`;
    } else {
      text = es ? `Foco: ${focus}` : `Focus: ${focus}`;
    }
    if (v.listPick?.kind === 'element') {
      text += ` → ${this.name(v.listPick.elementId)}`;
    } else if (v.listPick?.kind === 'choose' && v.listKind !== null) {
      const noun = this.l('listSingular', v.listKind).toLowerCase();
      text += es
        ? ` → elige un ${noun} (renglón ${v.listPick.line} vacío)`
        : ` → choose a ${noun} (line ${v.listPick.line} is empty)`;
    }
    if (v.plotArmor) {
      text += es ? ' (hilo protegido: no se cierra)' : ' (protected thread: it does not close)';
    }
    if (FORCED_FOCUS_CAUSES.has(event.input.cause)) {
      text = `${this.l('randomEventCause', event.input.cause)} (${event.input.context ?? ''}). ${text}`;
    }
    if (v.meaning) {
      text += es
        ? `. Significado: ${words(v.meaning.words)}`
        : `. Meaning: ${words(v.meaning.words)}`;
      if (v.meaning.doubled) text += es ? ' (doble)' : ' (doubled)';
    }
    return `${text}.`;
  }

  meaning(event: EventOf<'meaning'>): string {
    const v = event.value;
    const doubled = v.doubled
      ? this.locale === 'es'
        ? ' (doble: más intensidad)'
        : ' (doubled: more intensity)'
      : '';
    return `${tableName(v.tableId)}: ${words(v.words)}${doubled}.`;
  }

  fourW(event: EventOf<'fourW'>): string {
    const v = event.value;
    return this.locale === 'es'
      ? `Quién: ${words(v.who.words)}; qué: ${words(v.what.words)}; dónde: ${words(v.where.words)}; por qué: ${words(v.why.words)}.`
      : `Who: ${words(v.who.words)}; what: ${words(v.what.words)}; where: ${words(v.where.words)}; why: ${words(v.why.words)}.`;
  }

  firstScene(event: EventOf<'firstScene'>): string {
    const es = this.locale === 'es';
    const strategy = this.l('firstSceneStrategy', event.input.strategy);
    const scene = es ? `Escena ${event.value.sceneNumber}` : `Scene ${event.value.sceneNumber}`;
    const idea = event.input.idea;
    return idea !== undefined && idea.trim().length > 0
      ? `${scene} (${strategy}): «${truncate(idea)}».`
      : `${scene}: ${strategy}.`;
  }

  sceneTest(event: EventOf<'sceneTest'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const scene = es ? `Escena ${v.sceneNumber}` : `Scene ${v.sceneNumber}`;
    const word = es ? 'Caos' : 'Chaos';
    const prepared = hasRule(event, 'SCENE.PREPARED_TEST');
    const cf =
      traceNumber(event, prepared ? 'SCENE.PREPARED_TEST' : 'SCENE.TEST', 'chaosFactor') ?? null;
    const type = this.l('sceneType', v.type);
    if (v.roll === null) {
      return es
        ? `${scene}: sin prueba; la Conclusión del marcador la abre como se esperaba.`
        : `${scene}: not tested; the track Conclusion opens it as expected.`;
    }
    if (cf === null) return `${scene}: 1d10 = ${v.roll} → ${type}.`;
    const cmp = v.roll <= cf ? '≤' : '>';
    if (prepared) {
      const result = v.startsWithRandomEvent
        ? es
          ? `${type}, empieza con un Evento Aleatorio`
          : `${type}, it begins with a Random Event`
        : type;
      return `${scene}: 1d10 = ${v.roll} ${cmp} ${word} ${cf} → ${result}.`;
    }
    if (v.type === 'expected') return `${scene}: 1d10 = ${v.roll} > ${word} ${cf} → ${type}.`;
    const parity = v.type === 'altered' ? (es ? 'e impar' : 'and odd') : es ? 'y par' : 'and even';
    return `${scene}: 1d10 = ${v.roll} ≤ ${word} ${cf} ${parity} → ${type}.`;
  }

  sceneAdjustment(event: EventOf<'sceneAdjustment'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const roll = traceNumber(event, 'SCENE.ADJUSTMENT', 'roll');
    const list = joinList(
      v.adjustments.map((a) => this.l('adjustment', a)),
      this.locale,
    );
    let text = roll === null ? list : `d10 = ${roll} → ${list}`;
    if (v.conflictDropped) {
      text += es
        ? ' (el segundo ajuste contradecía al primero y se descartó)'
        : ' (the second adjustment contradicted the first and was dropped)';
    }
    return (es ? 'Ajuste de escena: ' : 'Scene adjustment: ') + `${text}.`;
  }

  sceneEnd(event: EventOf<'sceneEnd'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const { before, after, delta, clamped } = v.chaos;
    const mode = traceString(event, 'CHAOS.ADJUST', 'mode');
    let chaos: string;
    if (clamped || delta === 0) {
      chaos = es
        ? `el Caos se queda en ${before} (no puede salir de 1–9)`
        : `Chaos stays at ${before} (it cannot leave 1–9)`;
    } else {
      const up = delta > 0;
      chaos = es
        ? `el Caos ${up ? 'sube' : 'baja'} de ${before} a ${after}`
        : `Chaos goes ${up ? 'up' : 'down'} from ${before} to ${after}`;
      if (mode === 'random') {
        const roll = traceNumber(event, 'CHAOS.ADJUST', 'roll');
        const rollText = roll === null ? '' : ` (d10 = ${roll})`;
        chaos += es ? ` por la tirada aleatoria${rollText}` : ` from the random roll${rollText}`;
      } else {
        const inControl = event.input.pcInControl;
        if (inControl !== undefined) {
          chaos += es
            ? inControl
              ? ' porque tu PJ tuvo el control'
              : ' porque tu PJ no tuvo el control'
            : inControl
              ? ' because your PC was in control'
              : ' because your PC was not in control';
        }
        if (mode === 'revertToMean') {
          chaos += ` (${this.l('chaosAdjustment', 'revertToMean').toLowerCase()})`;
        }
      }
    }
    const changes = v.listChanges.filter((c) => c.applied).length;
    const lists =
      changes === 0
        ? ''
        : es
          ? `; ${changes} ${changes === 1 ? 'cambio' : 'cambios'} en las listas`
          : `; ${changes} list ${changes === 1 ? 'change' : 'changes'}`;
    const scene = es ? `Escena ${v.sceneNumber} cerrada` : `Scene ${v.sceneNumber} closed`;
    return `${scene}: ${chaos}${lists}.`;
  }

  chaosOverride(event: EventOf<'chaosOverride'>): string {
    const { before, after } = event.value;
    const reason = truncate(event.input.reason);
    return this.locale === 'es'
      ? `Caos cambiado a mano de ${before} a ${after}: ${reason}.`
      : `Chaos set by hand from ${before} to ${after}: ${reason}.`;
  }

  listRoll(event: EventOf<'listRoll'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const list = this.l('list', event.input.list);
    switch (v.kind) {
      case 'element':
        return es
          ? `${list}: renglón ${v.line} → ${this.name(v.elementId)}.`
          : `${list}: line ${v.line} → ${this.name(v.elementId)}.`;
      case 'choose':
        return es
          ? `${list}: el renglón ${v.line} está vacío → elige tú.`
          : `${list}: line ${v.line} is empty → you choose.`;
      case 'emptyList':
        return es ? `${list}: vacía, no hay nada que tirar.` : `${list}: empty, nothing to roll.`;
    }
  }

  /** «Lista de Hilos «Mazmorra»» o «Lista de Hilos principal» (listas múltiples, p. 169). */
  listRef(ref: { kind: ListKind; label: string | null }): string {
    const list = this.l('list', ref.kind);
    if (ref.label !== null)
      return this.locale === 'es' ? `${list} «${ref.label}»` : `${list} "${ref.label}"`;
    return this.locale === 'es' ? `${list} principal` : `main ${list}`;
  }

  listSet(event: EventOf<'listSet'>): string {
    const es = this.locale === 'es';
    const v = event.value;
    const refs = v.lists.map((l) => this.listRef(l));
    const all = refs.join(es ? ' y ' : ' and ');
    const first = refs[0] ?? '';
    const last = refs.at(-1) ?? '';
    const name = 'elementId' in event.input ? this.name(event.input.elementId) : '';
    switch (v.op) {
      case 'create':
        return es ? `Lista nueva: ${all}.` : `New list: ${all}.`;
      case 'rename': {
        const before = v.previousLabel
          ? es
            ? ` (antes, «${v.previousLabel}»)`
            : ` (was "${v.previousLabel}")`
          : '';
        return es ? `Nombre nuevo: ${first}${before}.` : `New name: ${first}${before}.`;
      }
      case 'remove':
        return es ? `Se quita la ${first}.` : `The ${first} is removed.`;
      case 'use':
        return es ? `En uso: ${all}.` : `In use: ${all}.`;
      case 'move':
        return es
          ? `${name} pasa de la ${first} a la ${last}.`
          : `${name} moves from the ${first} to the ${last}.`;
      case 'copy':
        return es ? `${name} está también en la ${last}.` : `${name} is also on the ${last}.`;
    }
  }

  listUpdate(event: EventOf<'listUpdate'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const everywhere = event.input.op === 'remove' && event.input.everywhere === true;
    const list =
      v.listLabel === undefined
        ? this.l('list', v.list)
        : this.listRef({ kind: v.list, label: v.listLabel });
    const name = event.input.op === 'create' ? event.input.name : this.name(v.elementId);
    if (!v.applied) {
      if (v.reason === 'listFull') {
        return es
          ? `La ${list} está llena: ${name} no cabe; toca limpiarla.`
          : `The ${list} is full: ${name} does not fit; time to clean it up.`;
      }
      return es
        ? `${name} ya tiene 3 entradas en la ${list}: no se añade otra.`
        : `${name} already has 3 entries on the ${list}: no more are added.`;
    }
    const line = v.line === null ? '' : es ? ` (renglón ${v.line})` : ` (line ${v.line})`;
    switch (v.op) {
      case 'create':
        return es ? `${name} entra en la ${list}${line}.` : `${name} joins the ${list}${line}.`;
      case 'reinforce':
        return es
          ? `${name} gana otra entrada en la ${list}${line}.`
          : `${name} gets another entry on the ${list}${line}.`;
      case 'remove':
        if (everywhere) {
          return es
            ? `${name} se tacha de todas las listas.`
            : `${name} is crossed out on every list.`;
        }
        return es ? `${name} se tacha de la ${list}.` : `${name} is crossed out on the ${list}.`;
      case 'cleanup':
        return es ? `Limpieza de la ${list}.` : `${list} cleanup.`;
    }
  }

  npcBehavior(event: EventOf<'npcBehavior'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const odds = this.l('odds', v.fate.odds);
    const guidance = this.l('npcGuidance', v.guidance);
    const main = es
      ? `${this.answer(v.fate)} (${odds}, salió ${this.fateRoll(v.fate)}) → ${guidance}.`
      : `${this.answer(v.fate)} (${odds}, rolled ${this.fateRoll(v.fate)}) → ${guidance}.`;
    if (!v.additionalAction) return main;
    return (
      main +
      (es
        ? ' El Evento Aleatorio es una acción extra del PNJ.'
        : ' The Random Event is an extra action by the NPC.')
    );
  }

  npcStatistic(event: EventOf<'npcStatistic'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const stat = truncate(event.input.statistic, 40);
    const calc = `${this.n(event.input.expectedValue)} × ${this.n(v.multiplier)} = ${this.n(v.suggestedValue)}`;
    const special = v.specialCondition
      ? es
        ? ', con una condición especial'
        : ', with a special condition'
      : '';
    return `${stat}: ${this.answer(v.fate)} → ${calc}${special}.`;
  }

  dice(event: EventOf<'dice'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const rolled = v.terms.flatMap((t) => t.rolls);
    const detail = rolled.length > 1 ? ` (${es ? 'dados' : 'dice'}: ${rolled.join(', ')})` : '';
    const prefix = event.input.label === undefined ? '' : `${truncate(event.input.label, 40)}: `;
    return `${prefix}${v.expression} = ${v.total}${detail}.`;
  }

  retcon(event: EventOf<'retcon'>): string {
    const reason = truncate(event.input.reason);
    return this.locale === 'es'
      ? `Retcon de una jugada anterior: ${reason}.`
      : `Retcon of an earlier play: ${reason}.`;
  }

  backtrack(event: EventOf<'backtrack'>): string {
    const { undone, scene, chaos } = event.value;
    const es = this.locale === 'es';
    const where = scene
      ? es
        ? `La aventura queda en la escena ${scene.number}${scene.open ? '' : ', ya cerrada'}`
        : `The adventure is back at scene ${scene.number}${scene.open ? '' : ', already closed'}`
      : es
        ? 'La aventura queda sin empezar'
        : 'The adventure has not started yet';
    const caos =
      chaos.before === chaos.after
        ? ''
        : es
          ? `, con el Caos en ${chaos.after}`
          : `, with Chaos at ${chaos.after}`;
    const count = es
      ? `${undone} ${undone === 1 ? 'jugada deshecha' : 'jugadas deshechas'}`
      : `${undone} ${undone === 1 ? 'play' : 'plays'} undone`;
    const { reason } = event.input;
    const why = reason ? ` ${es ? 'Motivo' : 'Reason'}: ${truncate(reason)}.` : '';
    return `${count}. ${where}${caos}.${why}`;
  }

  gmCorrection(event: EventOf<'gmCorrection'>): string {
    const text = truncate(event.value.text);
    if (event.input.op === 'resolve') {
      return this.locale === 'es'
        ? `Corrección resuelta: ${text}.`
        : `Correction settled: ${text}.`;
    }
    return this.locale === 'es'
      ? `Corrección para el GM: ${text}.`
      : `Correction for the GM: ${text}.`;
  }

  trackUpdate(event: EventOf<'trackUpdate'>): string {
    const v = event.value;
    const thread = this.thread(v.threadId);
    if (v.op === 'remove') {
      return this.locale === 'es'
        ? `${capitalize(thread)} se queda sin marcador de progreso.`
        : `${capitalize(thread)} no longer has a progress track.`;
    }
    return this.locale === 'es'
      ? `Marcador de progreso de ${v.length} puntos para ${thread}.`
      : `${v.length}-point progress track for ${thread}.`;
  }

  trackProgress(event: EventOf<'trackProgress'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const kind = internalLabel('progressKind', event.input.kind, this.locale);
    const thread = this.thread(v.threadId);
    let text = es
      ? `Progreso en ${thread}: ${kind} +${event.input.points} → ${v.after} de ${v.length}`
      : `Track for ${thread}: ${kind} +${event.input.points} → ${v.after} of ${v.length}`;
    const later = event.input.atSceneEnd === true;
    if (v.triggeredFlashpointPhases.length > 0) {
      text += es
        ? later
          ? '; el marcador provoca un Punto crítico al empezar la escena siguiente'
          : '; el marcador provoca un Punto crítico'
        : later
          ? '; the track causes a Flashpoint at the start of the next scene'
          : '; the track causes a Flashpoint';
    }
    if (v.concluded) {
      text += es
        ? later
          ? '; la Conclusión abre la escena siguiente'
          : '; llega la Conclusión'
        : later
          ? '; the Conclusion opens the next scene'
          : '; the Conclusion arrives';
    }
    return `${text}.`;
  }

  discoveryCheck(event: EventOf<'discoveryCheck'>): string {
    const v = event.value;
    const es = this.locale === 'es';
    const odds = this.l('odds', v.fate.odds);
    const head = es
      ? `¿Se descubre algo? ${this.answer(v.fate)} (${odds}, salió ${this.fateRoll(v.fate)})`
      : `Is something discovered? ${this.answer(v.fate)} (${odds}, rolled ${this.fateRoll(v.fate)})`;
    if (v.discoveries.length === 0) {
      const blocked = v.fate.answer === 'exceptionalNo';
      return `${head}${
        blocked
          ? es
            ? ': nada, y no hay más pruebas en esta escena.'
            : ': nothing, and no more checks this scene.'
          : es
            ? ': nada útil.'
            : ': nothing useful.'
      }`;
    }
    const found = v.discoveries
      .map(
        (d) =>
          `1d10 ${d.roll} + ${d.total - d.roll} = ${d.total} → ${internalLabel('discoveryKind', d.kind, this.locale)} +${d.points}`,
      )
      .join('; ');
    const progress = es
      ? `${v.before} → ${v.track.points} de ${v.track.length}`
      : `${v.before} → ${v.track.points} of ${v.track.length}`;
    return `${head}: ${found} (${progress}).`;
  }

  keyedUpdate(event: EventOf<'keyedUpdate'>): string {
    const es = this.locale === 'es';
    const name = es ? `«${event.value.event}»` : `"${event.value.event}"`;
    switch (event.input.op) {
      case 'create':
        return es
          ? `Escena programada: ${name} (condición: ${event.input.trigger}).`
          : `Keyed Scene: ${name} (trigger: ${event.input.trigger}).`;
      case 'trigger':
        return es
          ? `Se cumple la condición de ${name}: ocurre al empezar la escena siguiente.`
          : `${name} is triggered: it happens at the start of the next scene.`;
      case 'done':
        return es
          ? `${name} ya ocurrió por su cuenta: queda hecha.`
          : `${name} already happened on its own: it is done.`;
      case 'remove':
        return es
          ? `Se quita la escena programada ${name}.`
          : `The Keyed Scene ${name} is removed.`;
    }
  }

  keyedTrigger(event: EventOf<'keyedTrigger'>): string {
    const es = this.locale === 'es';
    const v = event.value;
    if (v.phase === 'occurs') {
      const shaped = v.randomEvent
        ? es
          ? ', con un evento sorpresa que le da forma'
          : ', shaped by a surprise event'
        : '';
      return es
        ? `Escena programada: ocurre «${v.event}»${shaped}.`
        : `Keyed Scene: "${v.event}" happens${shaped}.`;
    }
    const parts = v.checks.map((check) => {
      const bits: string[] = [];
      if (check.counter) {
        bits.push(
          es
            ? `contador ${check.counter.before} → ${check.counter.after} de ${check.counter.threshold}`
            : `counter ${check.counter.before} → ${check.counter.after} of ${check.counter.threshold}`,
        );
      }
      if (check.dice) {
        bits.push(
          es
            ? `1d${check.dice.sides} = ${check.dice.roll} (necesita ${check.dice.atMost} o menos)`
            : `1d${check.dice.sides} = ${check.dice.roll} (needs ${check.dice.atMost} or less)`,
        );
      }
      const result = check.triggered
        ? es
          ? 'ocurre en la escena siguiente'
          : 'it happens next scene'
        : es
          ? 'todavía no'
          : 'not yet';
      const name = es ? `«${check.event}»` : `"${check.event}"`;
      return `${name}: ${bits.join(', ')} → ${result}`;
    });
    return es ? `Escenas programadas: ${parts.join('; ')}.` : `Keyed Scenes: ${parts.join('; ')}.`;
  }

  perilSpent(event: EventOf<'perilSpent'>): string {
    const es = this.locale === 'es';
    const v = event.value;
    const note = event.input.note ? (es ? ` «${event.input.note}»` : ` "${event.input.note}"`) : '';
    return es
      ? `Punto de Peligro gastado${note}: ${v.remaining === 1 ? 'queda' : 'quedan'} ${v.remaining} de ${v.quantity}.`
      : `Peril Point spent${note}: ${v.remaining} of ${v.quantity} left.`;
  }

  playSession(event: EventOf<'playSession'>): string {
    const es = this.locale === 'es';
    const v = event.value;
    if (event.input.op === 'end') {
      return es ? `Termina la sesión ${v.number}.` : `Session ${v.number} ends.`;
    }
    const peril = v.peril
      ? es
        ? ` Los Puntos de Peligro se reponen: ${v.peril.before} → ${v.peril.after}.`
        : ` Peril Points are replenished: ${v.peril.before} → ${v.peril.after}.`
      : '';
    return es ? `Empieza la sesión ${v.number}.${peril}` : `Session ${v.number} begins.${peril}`;
  }

  narration(event: EventOf<'narration'>): string {
    const text = truncate(event.value.plain.replace(/\s+/g, ' '), 80);
    return this.locale === 'es' ? `Narración del GM: «${text}».` : `GM narration: "${text}".`;
  }

  explain(event: OracleEvent): string {
    switch (event.kind) {
      case 'fateQuestion':
        return this.fateQuestion(event);
      case 'randomEvent':
        return this.randomEvent(event);
      case 'meaning':
        return this.meaning(event);
      case 'fourW':
        return this.fourW(event);
      case 'firstScene':
        return this.firstScene(event);
      case 'sceneTest':
        return this.sceneTest(event);
      case 'sceneAdjustment':
        return this.sceneAdjustment(event);
      case 'sceneEnd':
        return this.sceneEnd(event);
      case 'chaosOverride':
        return this.chaosOverride(event);
      case 'listRoll':
        return this.listRoll(event);
      case 'listUpdate':
        return this.listUpdate(event);
      case 'npcBehavior':
        return this.npcBehavior(event);
      case 'npcStatistic':
        return this.npcStatistic(event);
      case 'dice':
        return this.dice(event);
      case 'retcon':
        return this.retcon(event);
      case 'backtrack':
        return this.backtrack(event);
      case 'gmCorrection':
        return this.gmCorrection(event);
      case 'systemRoll':
        return torEventLine(event, this.locale);
      case 'narration':
        return this.narration(event);
      case 'trackUpdate':
        return this.trackUpdate(event);
      case 'trackProgress':
        return this.trackProgress(event);
      case 'discoveryCheck':
        return this.discoveryCheck(event);
      case 'keyedUpdate':
        return this.keyedUpdate(event);
      case 'keyedTrigger':
        return this.keyedTrigger(event);
      case 'perilSpent':
        return this.perilSpent(event);
      case 'playSession':
        return this.playSession(event);
      case 'listSet':
        return this.listSet(event);
    }
  }
}

/** Eventos aleatorios cuyo foco fija la regla (Contexto actual). */
const FORCED_FOCUS_CAUSES: ReadonlySet<string> = new Set([
  'flashpoint',
  'conclusion',
  'keyedScene',
]);

/** Nivel 1 de explicación: "Probable con Caos 5 da 65 %; salió 42 → Sí." */
export function explainEvent(
  event: OracleEvent,
  locale: Locale,
  context: ExplainContext = {},
): string {
  return new Explainer(locale, context).explain(event);
}
