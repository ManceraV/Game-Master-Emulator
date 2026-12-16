/**
 * Explicaciones en lenguaje llano para quien nunca ha leído Mythic (docs/03 §3.5, capas 1 y 2).
 *
 * - `storyOf`: qué significa la jugada para tu historia, en una frase, y cómo interpretarla.
 * - `whyOf`: por qué el GM respondió eso, en frases completas y sin jerga.
 * - `nextOf`: qué hacer ahora.
 *
 * El detalle técnico (focos, tablas, tiradas, páginas) sigue en `explainEvent` y en la traza.
 * Textos originales del proyecto, no del libro.
 */
import type { OracleEvent } from '@gme/contracts';
import {
  CHAOS_MODIFIER,
  type EventFocus,
  FOCUS_LIST,
  type FateAnswer,
  type FateQuestionResult,
  ODDS_MODIFIER,
} from '@gme/engine';
import { type ExplainContext, explainEvent } from './explain.ts';
import { internalLabel, label } from './labels.ts';
import { capitalize, formatNumber, formatSigned, joinList, type Locale } from './locale.ts';
import { tableName as packTableName } from './packs/index.ts';
import { torNext, torStory, torWhy } from './tor/explain.ts';

export interface PlainContext extends ExplainContext {
  /** Nombre visible de una tabla de significado (incluye los packs privados). */
  tableName?: (tableId: string) => string | undefined;
}

export interface PlainStory {
  /** Qué pasa en tu historia, en una frase. */
  headline: string;
  /** Cómo usarlo o interpretarlo; `null` si no hace falta. */
  hint: string | null;
}

type EventOf<K extends OracleEvent['kind']> = Extract<OracleEvent, { kind: K }>;

// ── Foco de los eventos sorpresa ───────────────────────────────────────────

export interface FocusGuide {
  /** Qué pasa, en una frase corta. */
  what: string;
  /** Cómo interpretarlo. */
  hint: string;
}

const FOCUS_GUIDE: Record<Locale, Record<EventFocus, FocusGuide>> = {
  es: {
    remoteEvent: {
      what: 'Algo pasa lejos de ti',
      hint: 'Ocurre fuera de la escena, pero acabará afectándote: una noticia, un rumor, una señal a lo lejos.',
    },
    ambiguousEvent: {
      what: 'Pasa algo extraño',
      hint: 'Todavía no está claro qué significa: descríbelo como un pequeño misterio y deja que se aclare más adelante.',
    },
    newNpc: {
      what: 'Aparece alguien nuevo',
      hint: 'Un personaje que aún no conocías entra en escena. Las palabras te dan pistas de quién es o qué quiere.',
    },
    npcAction: {
      what: 'Un personaje hace algo por su cuenta',
      hint: 'Alguien de tu lista de personajes actúa según sus propios planes, sin esperar a nadie.',
    },
    npcNegative: {
      what: 'A un personaje le pasa algo malo',
      hint: 'Algo perjudica a alguien de tu lista de personajes: un problema, una pérdida, un peligro.',
    },
    npcPositive: {
      what: 'A un personaje le pasa algo bueno',
      hint: 'Algo favorece a alguien de tu lista de personajes: una ayuda, un logro, un golpe de suerte.',
    },
    moveTowardThread: {
      what: 'Te acercas a uno de tus objetivos',
      hint: 'Aparece una pista, una ayuda o un atajo hacia uno de tus hilos.',
    },
    moveAwayFromThread: {
      what: 'Uno de tus objetivos se complica',
      hint: 'Surge un obstáculo o un paso atrás en uno de tus hilos.',
    },
    closeThread: {
      what: 'Uno de tus objetivos se resuelve',
      hint: 'Un hilo termina, para bien o para mal: quizá se cumple, quizá ya no es posible o ya no importa.',
    },
    pcNegative: {
      what: 'Algo malo te pasa a ti',
      hint: 'Algo le complica la vida a tu personaje: una herida, una pérdida, un enemigo, un contratiempo.',
    },
    pcPositive: {
      what: 'Algo bueno te pasa a ti',
      hint: 'La suerte sonríe a tu personaje: una ayuda, un hallazgo, una oportunidad.',
    },
    currentContext: {
      what: 'Algo cambia en la situación actual',
      hint: 'No le pasa a nadie en concreto: cambia el lugar o la situación en que estás.',
    },
    adventureFeature: {
      what: 'Entra en juego un rasgo de la aventura',
      hint: 'Algo de tu lista de rasgos (un lugar, un objeto, una facción) cobra protagonismo.',
    },
  },
  en: {
    remoteEvent: {
      what: 'Something happens far away',
      hint: 'It happens off-screen, but it will reach you: news, a rumour, a sign in the distance.',
    },
    ambiguousEvent: {
      what: 'Something strange happens',
      hint: 'It is not clear yet what it means: describe it as a small mystery and let it clear up later.',
    },
    newNpc: {
      what: 'Someone new shows up',
      hint: 'A character you did not know enters the scene. The words hint at who they are or what they want.',
    },
    npcAction: {
      what: 'A character acts on their own',
      hint: 'Someone on your Characters list follows their own plans, without waiting for anyone.',
    },
    npcNegative: {
      what: 'Something bad happens to a character',
      hint: 'Something hurts someone on your Characters list: a problem, a loss, a danger.',
    },
    npcPositive: {
      what: 'Something good happens to a character',
      hint: 'Something helps someone on your Characters list: aid, an achievement, a stroke of luck.',
    },
    moveTowardThread: {
      what: 'You get closer to one of your goals',
      hint: 'A clue, some help or a shortcut toward one of your threads appears.',
    },
    moveAwayFromThread: {
      what: 'One of your goals gets harder',
      hint: 'An obstacle or a setback appears on one of your threads.',
    },
    closeThread: {
      what: 'One of your goals is resolved',
      hint: 'A thread ends, for better or worse: maybe it is done, maybe it is no longer possible or no longer matters.',
    },
    pcNegative: {
      what: 'Something bad happens to you',
      hint: 'Something makes life harder for your character: a wound, a loss, an enemy, a setback.',
    },
    pcPositive: {
      what: 'Something good happens to you',
      hint: 'Luck smiles on your character: help, a discovery, an opportunity.',
    },
    currentContext: {
      what: 'Something changes in the current situation',
      hint: 'It does not happen to anyone in particular: the place or the situation you are in changes.',
    },
    adventureFeature: {
      what: 'An adventure feature comes into play',
      hint: 'Something on your Features list (a place, an object, a faction) takes centre stage.',
    },
  },
};

export const focusGuide = (focus: EventFocus, locale: Locale): FocusGuide =>
  FOCUS_GUIDE[locale][focus];

// ── Respuestas ─────────────────────────────────────────────────────────────

export interface AnswerGuide {
  /** La respuesta como la diría un GM: "Sí, y además…". */
  title: string;
  /** Cómo usarla en la historia. */
  hint: string;
}

const ANSWER_GUIDE: Record<Locale, Record<FateAnswer, AnswerGuide>> = {
  es: {
    exceptionalYes: {
      title: 'Sí, y además…',
      hint: 'Ocurre lo que preguntabas, y con más fuerza o con un extra a tu favor.',
    },
    yes: { title: 'Sí', hint: 'Ocurre lo que preguntabas. Descríbelo y sigue jugando.' },
    no: { title: 'No', hint: 'No ocurre. Piensa qué es lo más lógico que pasa en su lugar.' },
    exceptionalNo: {
      title: 'No, y encima…',
      hint: 'No ocurre y, además, algo se complica o empeora.',
    },
  },
  en: {
    exceptionalYes: {
      title: 'Yes, and…',
      hint: 'What you asked happens, with extra strength or a bonus in your favour.',
    },
    yes: { title: 'Yes', hint: 'What you asked happens. Describe it and keep playing.' },
    no: {
      title: 'No',
      hint: 'It does not happen. Think of the most logical thing that happens instead.',
    },
    exceptionalNo: {
      title: 'No, and…',
      hint: 'It does not happen and, on top of that, something gets worse.',
    },
  },
};

export const answerGuide = (answer: FateAnswer, locale: Locale): AnswerGuide =>
  ANSWER_GUIDE[locale][answer];

// ── Redactor ───────────────────────────────────────────────────────────────

class Plain {
  private readonly es: boolean;
  private readonly locale: Locale;
  private readonly ctx: PlainContext;

  constructor(locale: Locale, ctx: PlainContext) {
    this.locale = locale;
    this.es = locale === 'es';
    this.ctx = ctx;
  }

  n(value: number): string {
    return formatNumber(value, this.locale);
  }

  name(elementId: string | null): string {
    const known = elementId === null ? undefined : this.ctx.elementName?.(elementId);
    return known ?? (this.es ? 'alguien de la lista' : 'someone on the list');
  }

  /** Nombre del hilo de un marcador, o «el hilo» si no se conoce. */
  thread(threadId: string): string {
    return this.ctx.elementName?.(threadId) ?? (this.es ? 'el hilo' : 'the thread');
  }

  table(tableId: string): string {
    return this.ctx.tableName?.(tableId) ?? packTableName(tableId);
  }

  listName(kind: 'threads' | 'characters' | 'features'): string {
    const es = { threads: 'Hilos', characters: 'Personajes', features: 'Rasgos' }[kind];
    const en = { threads: 'Threads', characters: 'Characters', features: 'Features' }[kind];
    return this.es ? es : en;
  }

  answerTitle(answer: FateAnswer): string {
    return answerGuide(answer, this.locale).title;
  }

  /** La respuesta como palabra dentro de una frase: "Sí excepcional". */
  answerWord(answer: FateAnswer): string {
    return label('answer', answer, this.locale);
  }

  odds(fate: FateQuestionResult): string {
    return label('odds', fate.odds, this.locale);
  }

  // ── Por qué de una Pregunta de Destino ──
  fateWhy(fate: FateQuestionResult, asRpgRule: boolean): string[] {
    const es = this.es;
    const out: string[] = [];
    const odds = this.odds(fate);
    const cf = fate.chaosFactor;
    const eff = fate.effectiveChaosFactor;

    if (asRpgRule) {
      out.push(
        es
          ? `Marcaste que la pregunta sustituye a una regla de tu juego: el Caos cuenta como ${eff} y no salen eventos sorpresa.`
          : `You marked the question as replacing a rule of your game: Chaos counts as ${eff} and no surprise events happen.`,
      );
    } else if (eff !== cf) {
      out.push(
        es
          ? `Tu Factor de Caos es ${cf}, pero con la variante de reglas de esta campaña cuenta como ${eff}.`
          : `Your Chaos Factor is ${cf}, but with this campaign's rule variant it counts as ${eff}.`,
      );
    }

    if (fate.chart) {
      const { roll, cell } = fate.chart;
      out.push(
        es
          ? `Preguntaste algo «${odds}» con el Caos en ${eff}. Con eso, un Sí necesitaba sacar ${cell.yes} o menos en un dado de 100 caras.`
          : `You asked something "${odds}" with Chaos at ${eff}. That means a Yes needed ${cell.yes} or less on a 100-sided die.`,
      );
      out.push(
        es
          ? `Salió ${roll}, así que la respuesta es ${this.answerWord(fate.rawAnswer)}.`
          : `It rolled ${roll}, so the answer is ${this.answerWord(fate.rawAnswer)}.`,
      );
      if (fate.rawAnswer === 'exceptionalYes' && cell.exceptionalYes !== null) {
        out.push(
          es
            ? `Además, ${roll} es ${cell.exceptionalYes} o menos: un Sí excepcional, más fuerte de lo normal.`
            : `Also, ${roll} is ${cell.exceptionalYes} or less: an exceptional Yes, stronger than usual.`,
        );
      }
      if (fate.rawAnswer === 'exceptionalNo' && cell.exceptionalNo !== null) {
        out.push(
          es
            ? `Además, ${roll} es ${cell.exceptionalNo} o más: un No excepcional, peor de lo normal.`
            : `Also, ${roll} is ${cell.exceptionalNo} or more: an exceptional No, worse than usual.`,
        );
      }
    } else if (fate.check) {
      const [a, b] = fate.check.dice;
      const oddsMod = formatSigned(ODDS_MODIFIER[fate.odds], this.locale);
      const chaosMod = formatSigned(CHAOS_MODIFIER[eff], this.locale);
      out.push(
        es
          ? `Preguntaste algo «${odds}» con el Caos en ${eff}. Se tiraron dos dados de 10 (${a} y ${b}), con ${oddsMod} por la probabilidad y ${chaosMod} por el Caos: total ${fate.check.total}.`
          : `You asked something "${odds}" with Chaos at ${eff}. Two 10-sided dice were rolled (${a} and ${b}), with ${oddsMod} for the odds and ${chaosMod} for Chaos: total ${fate.check.total}.`,
      );
      out.push(
        es
          ? `Con 11 o más es Sí (de 18 a 20, Sí excepcional); con 4 o menos, No excepcional. Así que la respuesta es ${this.answerWord(fate.rawAnswer)}.`
          : `11 or more is Yes (18 to 20, exceptional Yes); 4 or less, exceptional No. So the answer is ${this.answerWord(fate.rawAnswer)}.`,
      );
    }

    if (fate.rawAnswer !== fate.answer) {
      out.push(
        es
          ? `Esta campaña no usa resultados excepcionales en las reglas del juego, así que cuenta como ${this.answerWord(fate.answer)}.`
          : `This campaign does not use exceptional results for game rules, so it counts as ${this.answerWord(fate.answer)}.`,
      );
    }

    if (fate.randomEvent.triggered) {
      const pair = fate.chart
        ? es
          ? `${fate.chart.roll} tiene las dos cifras iguales`
          : `${fate.chart.roll} has two matching digits`
        : es
          ? 'los dos dados salieron iguales'
          : 'both dice came up the same';
      out.push(
        fate.randomEvent.suppressed
          ? es
            ? `${capitalize(pair)}, lo que provocaría un evento sorpresa, pero se ignora por ser una regla de tu juego.`
            : `${capitalize(pair)}, which would cause a surprise event, but it is ignored because this is a rule of your game.`
          : es
            ? `Y como ${pair} y no pasa del Caos (${eff}), además salta un evento sorpresa.`
            : `And since ${pair} and it does not go over Chaos (${eff}), a surprise event happens too.`,
      );
    }

    if (!asRpgRule) {
      out.push(
        es
          ? 'Cuanto más alto es el Caos, más fácil es un Sí y más sorpresas hay.'
          : 'The higher the Chaos, the easier a Yes is and the more surprises there are.',
      );
    }
    return out;
  }

  // ── Capa 1: la historia ──
  story(event: OracleEvent): PlainStory {
    const es = this.es;
    switch (event.kind) {
      case 'fateQuestion': {
        const guide = answerGuide(event.value.answer, this.locale);
        return { headline: guide.title, hint: guide.hint };
      }
      case 'randomEvent':
        return this.randomEventStory(event);
      case 'meaning':
        return {
          headline: `${event.value.words[0]} · ${event.value.words[1]}`,
          hint: es
            ? 'Dos palabras de inspiración: combínalas con lo que está pasando. No hace falta tomarlas al pie de la letra.'
            : 'Two words of inspiration: combine them with what is going on. You do not need to take them literally.',
        };
      case 'fourW':
        return {
          headline: es ? 'Quién, qué, dónde y por qué' : 'Who, what, where and why',
          hint: es
            ? 'Cuatro pistas al azar: úsalas para imaginar una situación completa.'
            : 'Four random clues: use them to imagine a whole situation.',
        };
      case 'firstScene':
        return this.firstSceneStory(event);
      case 'sceneTest':
        return this.sceneTestStory(event);
      case 'sceneAdjustment':
        return {
          headline: joinList(
            event.value.adjustments.map((a) => label('adjustment', a, this.locale)),
            this.locale,
          ),
          hint: es
            ? 'Aplica estos cambios a la escena que esperabas y empieza a jugarla.'
            : 'Apply these changes to the scene you expected and start playing it.',
        };
      case 'sceneEnd': {
        const { before, after } = event.value.chaos;
        const chaos =
          before === after
            ? es
              ? `El Caos se queda en ${before}.`
              : `Chaos stays at ${before}.`
            : after > before
              ? es
                ? `El Caos sube de ${before} a ${after}: habrá más sorpresas.`
                : `Chaos rises from ${before} to ${after}: expect more surprises.`
              : es
                ? `El Caos baja de ${before} a ${after}: la historia se calma.`
                : `Chaos drops from ${before} to ${after}: the story calms down.`;
        return {
          headline: es
            ? `Fin de la escena ${event.value.sceneNumber}`
            : `End of scene ${event.value.sceneNumber}`,
          hint: chaos,
        };
      }
      case 'chaosOverride':
        return {
          headline: es
            ? `Has cambiado el Caos a mano: de ${event.value.before} a ${event.value.after}.`
            : `You set Chaos by hand: from ${event.value.before} to ${event.value.after}.`,
          hint: null,
        };
      case 'listRoll': {
        const v = event.value;
        const list = this.listName(event.input.list);
        if (v.kind === 'element') {
          return {
            headline: this.name(v.elementId),
            hint: es
              ? `Elegido al azar de tu lista de ${list}: es quien (o lo que) entra en juego.`
              : `Picked at random from your ${list} list: they (or it) come into play.`,
          };
        }
        if (v.kind === 'choose') {
          return {
            headline: es ? 'Eliges tú' : 'You choose',
            hint: es
              ? `Salió un hueco vacío de tu lista de ${list}: elige el que quieras o inventa uno nuevo.`
              : `An empty slot came up on your ${list} list: pick any one or make up a new one.`,
          };
        }
        return {
          headline: es ? `Tu lista de ${list} está vacía` : `Your ${list} list is empty`,
          hint: es ? 'Añade algo a la lista primero.' : 'Add something to the list first.',
        };
      }
      case 'listUpdate':
        return { headline: explainEvent(event, this.locale, this.ctx), hint: null };
      case 'listSet':
        return {
          headline: this.listSetHeadline(event),
          hint:
            event.value.op === 'use'
              ? es
                ? 'Desde ahora, los eventos al azar y el cierre de escena usan estas listas.'
                : 'From now on, random events and the end of the scene use these lists.'
              : null,
        };
      case 'npcBehavior': {
        const guidance = label('npcGuidance', event.value.guidance, this.locale);
        return {
          headline: this.answerTitle(event.value.fate.answer),
          hint: es
            ? `${guidance}. Describe lo que hace el personaje.`
            : `${guidance}. Describe what the character does.`,
        };
      }
      case 'npcStatistic':
        return {
          headline: es
            ? `Valor sugerido: ${this.n(event.value.suggestedValue)}`
            : `Suggested value: ${this.n(event.value.suggestedValue)}`,
          hint: event.value.specialCondition
            ? es
              ? 'Además tiene algo especial: un rasgo o una condición inesperada.'
              : 'It also has something special: an unexpected trait or condition.'
            : null,
        };
      case 'dice':
        return {
          headline: this.n(event.value.total),
          hint: es
            ? 'Úsalo con las reglas de tu juego de rol.'
            : 'Use it with the rules of your roleplaying game.',
        };
      case 'systemRoll':
        return torStory(event, this.locale);
      case 'narration':
        return {
          headline: es ? 'Narración del GM' : 'GM narration',
          hint: null,
        };
      case 'trackUpdate':
        return this.trackUpdateStory(event);
      case 'trackProgress':
        return this.trackProgressStory(event);
      case 'discoveryCheck':
        return this.discoveryStory(event);
      case 'keyedUpdate':
        return this.keyedUpdateStory(event);
      case 'keyedTrigger':
        return this.keyedTriggerStory(event);
      case 'perilSpent':
        return this.perilStory(event);
      case 'playSession':
        return this.sessionStory(event);
      case 'retcon':
        return {
          headline: es ? 'Jugada anulada' : 'Play undone',
          hint: es
            ? 'La tarjeta anulada queda tachada, pero no se borra del registro.'
            : 'The undone card is crossed out, but it stays in the log.',
        };
      case 'backtrack':
        return this.backtrackStory(event);
      case 'gmCorrection':
        return event.input.op === 'resolve'
          ? {
              headline: es ? 'Corrección resuelta' : 'Correction settled',
              hint: null,
            }
          : {
              headline: es ? 'Corrección para el GM' : 'Correction for the GM',
              hint: es
                ? 'Si Claude dirige la partida, la verá en su próxima jugada y contará de nuevo esa parte.'
                : 'If Claude runs the game, it will see it on its next play and tell that part again.',
            };
    }
  }

  backtrackStory(event: EventOf<'backtrack'>): PlainStory {
    const es = this.es;
    const { scene, chaos } = event.value;
    const headline = !scene
      ? es
        ? 'La historia vuelve al principio'
        : 'The story goes back to the beginning'
      : scene.open
        ? es
          ? `La historia vuelve a un punto anterior de la escena ${this.n(scene.number)}`
          : `The story goes back to an earlier point of scene ${this.n(scene.number)}`
        : es
          ? `La historia vuelve al final de la escena ${this.n(scene.number)}`
          : `The story goes back to the end of scene ${this.n(scene.number)}`;
    const caos =
      chaos.before === chaos.after
        ? ''
        : es
          ? ` El Caos vuelve a ${this.n(chaos.after)}.`
          : ` Chaos goes back to ${this.n(chaos.after)}.`;
    return {
      headline,
      hint: es
        ? `Lo que pasó después ya no cuenta.${caos} Sigan desde aquí.`
        : `What happened after it no longer counts.${caos} Play on from here.`,
    };
  }

  randomEventStory(event: EventOf<'randomEvent'>): PlainStory {
    const es = this.es;
    const v = event.value;
    const guide = focusGuide(v.focus, this.locale);
    let headline = guide.what;
    if (v.listPick?.kind === 'element') headline += `: ${this.name(v.listPick.elementId)}`;
    const parts = [guide.hint];
    if (v.listPick?.kind === 'choose' && v.listKind !== null) {
      parts.push(
        es
          ? `Elige tú cuál de tu lista de ${this.listName(v.listKind)} (o inventa uno nuevo).`
          : `Pick which one from your ${this.listName(v.listKind)} list (or make up a new one).`,
      );
    }
    if (v.plotArmor) {
      parts.push(
        es
          ? 'Ese hilo está protegido y no se cierra: trátalo como un gran paso hacia él.'
          : 'That thread is protected and does not close: treat it as a big step toward it.',
      );
    }
    if (v.meaning) {
      parts.push(
        es
          ? 'Las dos palabras te dan una pista de qué ocurre exactamente.'
          : 'The two words hint at what exactly happens.',
      );
    }
    return { headline: `${headline}.`, hint: parts.join(' ') };
  }

  firstSceneStory(event: EventOf<'firstScene'>): PlainStory {
    const es = this.es;
    const hint = {
      idea: es ? 'La aventura empieza con tu idea.' : 'The adventure starts with your idea.',
      randomEvent: es
        ? 'Has pedido que el GM te sorprenda: abajo tienes el evento con el que arranca la historia.'
        : 'You asked the GM to surprise you: the event below is how the story begins.',
      meaning: es
        ? 'Has pedido inspiración: abajo tienes palabras para imaginar cómo empieza.'
        : 'You asked for inspiration: below are words to imagine how it begins.',
      fourW: es
        ? 'Has pedido quién, qué, dónde y por qué al azar: abajo tienes las pistas.'
        : 'You asked for a random who, what, where and why: the clues are below.',
    }[event.input.strategy];
    return { headline: es ? 'Empieza la aventura' : 'The adventure begins', hint };
  }

  trackUpdateStory(event: EventOf<'trackUpdate'>): PlainStory {
    const es = this.es;
    const thread = this.thread(event.value.threadId);
    if (event.value.op === 'remove') {
      return {
        headline: es ? `Sin marcador: ${thread}` : `No track: ${thread}`,
        hint: es
          ? 'El hilo sigue en la lista como cualquier otro y ya puede cerrarse.'
          : 'The thread stays on the list like any other and can now be closed.',
      };
    }
    return {
      headline: es
        ? `Marcador de progreso: ${thread} (${event.value.length} puntos)`
        : `Progress track: ${thread} (${event.value.length} points)`,
      hint: es
        ? 'Cada paso importante hacia el hilo suma 2 puntos; un momento dramático es un Punto crítico. El hilo no se cierra hasta llenar el marcador.'
        : 'Each important step toward the thread adds 2 points; a dramatic moment is a Flashpoint. The thread cannot close until the track is full.',
    };
  }

  trackProgressStory(event: EventOf<'trackProgress'>): PlainStory {
    const es = this.es;
    const v = event.value;
    const thread = capitalize(this.thread(v.threadId));
    const later = event.input.atSceneEnd === true;
    const parts: string[] = [];
    if (v.triggeredFlashpointPhases.length > 0) {
      parts.push(
        es
          ? later
            ? 'Se completó una fase sin Punto crítico: el marcador lo provoca al empezar la escena siguiente.'
            : 'Se completó una fase sin Punto crítico: el marcador lo provoca ahora (evento de abajo).'
          : later
            ? 'A phase ended without a Flashpoint: the track causes one at the start of the next scene.'
            : 'A phase ended without a Flashpoint: the track causes one now (event below).',
      );
    }
    if (v.concluded) {
      parts.push(
        es
          ? later
            ? 'El marcador está lleno: la escena siguiente empieza con la Conclusión, tal como la esperes.'
            : 'El marcador está lleno: llega la Conclusión (evento de abajo) y el hilo ya puede resolverse.'
          : later
            ? 'The track is full: the next scene opens with the Conclusion, just as you expect it.'
            : 'The track is full: the Conclusion arrives (event below) and the thread can now be resolved.',
      );
    }
    return {
      headline: es
        ? `${thread}: ${v.after} de ${v.length} puntos`
        : `${thread}: ${v.after} of ${v.length} points`,
      hint: parts.length > 0 ? parts.join(' ') : null,
    };
  }

  discoveryStory(event: EventOf<'discoveryCheck'>): PlainStory {
    const es = this.es;
    const v = event.value;
    if (v.discoveries.length === 0) {
      return {
        headline: es ? 'No se descubre nada útil' : 'Nothing useful is found',
        hint:
          v.fate.answer === 'exceptionalNo'
            ? es
              ? 'Callejón sin salida: en esta escena no puedes volver a buscar. Inténtalo en otra.'
              : 'Dead end: you cannot search again this scene. Try in another one.'
            : es
              ? 'Puedes volver a intentarlo con otra acción, o seguir por otro camino.'
              : 'You can try again with another action, or follow another lead.',
      };
    }
    const kinds = v.discoveries.map((d) =>
      internalLabel('discoveryKind', d.kind, this.locale).toLowerCase(),
    );
    return {
      headline: es
        ? `¡Descubres algo! ${capitalize(joinList(kinds, this.locale))}`
        : `You discover something! ${capitalize(joinList(kinds, this.locale))}`,
      hint: es
        ? `El marcador pasa de ${v.before} a ${v.track.points} puntos. Interpreta el hallazgo con las palabras de la tarjeta siguiente; si es un Punto crítico, que sea dramático.`
        : `The track goes from ${v.before} to ${v.track.points} points. Interpret the find with the words on the next card; if it is a Flashpoint, make it dramatic.`,
    };
  }

  keyedUpdateStory(event: EventOf<'keyedUpdate'>): PlainStory {
    const es = this.es;
    const name = event.value.event;
    switch (event.input.op) {
      case 'create':
        return {
          headline: es ? `Escena programada: ${name}` : `Keyed Scene: ${name}`,
          hint: es
            ? `Ocurrirá cuando se cumpla esto: ${event.input.trigger}.`
            : `It will happen when this is met: ${event.input.trigger}.`,
        };
      case 'trigger':
        return {
          headline: es ? `«${name}» ocurrirá en la próxima escena` : `"${name}" happens next scene`,
          hint: es
            ? 'Se cumplió la condición: al empezar la escena siguiente, lo programado entra al principio.'
            : 'The condition was met: when the next scene starts, the keyed event comes in at the beginning.',
        };
      case 'done':
        return {
          headline: es ? `«${name}» ya ocurrió` : `"${name}" already happened`,
          hint: es
            ? 'Pasó por su cuenta en la historia, así que la escena programada queda hecha.'
            : 'It happened on its own in the story, so the Keyed Scene is done.',
        };
      case 'remove':
        return {
          headline: es ? `Sin escena programada: ${name}` : `Keyed Scene removed: ${name}`,
          hint: null,
        };
    }
  }

  perilStory(event: EventOf<'perilSpent'>): PlainStory {
    const es = this.es;
    const { note } = event.input;
    return {
      headline: es
        ? 'Punto de Peligro: tu personaje se salva'
        : 'Peril Point: your character is saved',
      hint: note
        ? es
          ? `Lo que cambia: ${note}.`
          : `What changes: ${note}.`
        : es
          ? 'Cambia lo que iba a pasar por algo menos grave que no acabe la aventura.'
          : 'Change what was about to happen into something less serious that does not end the adventure.',
    };
  }

  listSetHeadline(event: EventOf<'listSet'>): string {
    const es = this.es;
    const { op, lists } = event.value;
    const quoted = (label: string | null) =>
      label === null ? (es ? 'la principal' : 'the main one') : es ? `«${label}»` : `"${label}"`;
    // Hilos y Personajes con el mismo nombre se nombran una sola vez.
    const names = joinList([...new Set(lists.map((l) => quoted(l.label)))], this.locale);
    const target = quoted(lists.at(-1)?.label ?? null);
    const name = 'elementId' in event.input ? this.name(event.input.elementId) : '';
    switch (op) {
      case 'create':
        return es ? `Lista nueva: ${names}` : `New list: ${names}`;
      case 'rename':
        return es ? `La lista ahora se llama ${names}` : `The list is now called ${names}`;
      case 'remove':
        return es ? `Ya no está la lista ${names}` : `The list ${names} is gone`;
      case 'use':
        return es ? `Ahora usas la lista ${names}` : `You now use the list ${names}`;
      case 'move':
        return es ? `${name} pasa a ${target}` : `${name} moves to ${target}`;
      case 'copy':
        return es ? `${name} también está en ${target}` : `${name} is also on ${target}`;
    }
  }

  sessionStory(event: EventOf<'playSession'>): PlainStory {
    const es = this.es;
    const v = event.value;
    if (event.input.op === 'end') {
      return {
        headline: es ? `Termina la sesión ${v.number}` : `Session ${v.number} ends`,
        hint: es
          ? 'Antes de irte, deja una nota con dónde quedó la historia.'
          : 'Before you go, leave a note on where the story stands.',
      };
    }
    return {
      headline: es ? `Empieza la sesión ${v.number}` : `Session ${v.number} begins`,
      hint: v.peril
        ? es
          ? `Recuperas tus Puntos de Peligro: ${v.peril.before} → ${v.peril.after}.`
          : `You get your Peril Points back: ${v.peril.before} → ${v.peril.after}.`
        : null,
    };
  }

  keyedTriggerStory(event: EventOf<'keyedTrigger'>): PlainStory {
    const es = this.es;
    const v = event.value;
    if (v.phase === 'occurs') {
      return {
        headline: es ? `Ocurre: ${v.event}` : `It happens: ${v.event}`,
        hint: v.randomEvent
          ? es
            ? 'Mételo al principio de la escena, junto con lo que esperabas. El evento sorpresa de abajo le da forma.'
            : 'Bring it in at the start of the scene, together with what you expected. The surprise event below shapes it.'
          : es
            ? 'Mételo al principio de la escena, junto con lo que esperabas.'
            : 'Bring it in at the start of the scene, together with what you expected.',
      };
    }
    const fired = v.checks.filter((c) => c.triggered).map((c) => `«${c.event}»`);
    const waiting = v.checks
      .filter((c) => !c.triggered)
      .map((c) => {
        const name = es ? `«${c.event}»` : `"${c.event}"`;
        if (c.dice) {
          return es
            ? `${name}: la tirada no salió (${c.dice.roll})`
            : `${name}: the roll failed (${c.dice.roll})`;
        }
        const after = c.counter?.after ?? 0;
        const threshold = c.counter?.threshold ?? 0;
        return es ? `${name}: ${after} de ${threshold}` : `${name}: ${after} of ${threshold}`;
      });
    if (fired.length > 0) {
      return {
        headline: es
          ? `¡${joinList(fired, this.locale)} en la próxima escena!`
          : `${joinList(fired, this.locale)} next scene!`,
        hint: es
          ? 'Se cumplió la condición: la escena siguiente empieza con lo programado, sea del tipo que sea.'
          : 'The condition was met: the next scene starts with the keyed event, whatever its type.',
      };
    }
    return {
      headline: es
        ? 'Las escenas programadas siguen esperando'
        : 'The Keyed Scenes are still waiting',
      hint: waiting.length > 0 ? `${waiting.join('; ')}.` : null,
    };
  }

  sceneTestStory(event: EventOf<'sceneTest'>): PlainStory {
    const es = this.es;
    const n = event.value.sceneNumber;
    if (event.value.roll === null) {
      return {
        headline: es
          ? `La escena ${n} es la Conclusión del marcador`
          : `Scene ${n} is the track's Conclusion`,
        hint: es
          ? 'No se prueba contra el Caos: empieza tal como la esperabas, con el desenlace del hilo al alcance.'
          : 'It is not tested against Chaos: it starts just as you expected, with the thread’s ending within reach.',
      };
    }
    switch (event.value.type) {
      case 'expected':
        return {
          headline: es
            ? `La escena ${n} empieza como esperabas`
            : `Scene ${n} starts as you expected`,
          hint: es
            ? 'Juega la escena tal como la imaginaste.'
            : 'Play the scene just as you imagined it.',
        };
      case 'altered':
        return {
          headline: es ? `La escena ${n} empieza distinta` : `Scene ${n} starts differently`,
          hint: es
            ? 'Cambia un detalle importante de lo que esperabas (otro lugar, otra persona, otro momento), o pide al GM que lo cambie con «Ajustes de escena».'
            : 'Change an important detail of what you expected (another place, person or moment), or let the GM change it with "Scene adjustments".',
        };
      case 'interrupt':
        return {
          headline: es ? `¡La escena ${n} se interrumpe!` : `Scene ${n} is interrupted!`,
          hint: es
            ? 'Olvida lo que esperabas: el evento sorpresa de abajo marca cómo empieza la escena.'
            : 'Forget what you expected: the surprise event below sets how the scene begins.',
        };
    }
  }

  // ── Capa 2: por qué ──
  why(event: OracleEvent): string[] {
    const es = this.es;
    switch (event.kind) {
      case 'fateQuestion':
        return this.fateWhy(event.value, event.input.asRpgRule === true);
      case 'randomEvent':
        return this.randomEventWhy(event);
      case 'meaning':
        return [
          es
            ? `Pediste inspiración: dos dados de 100 caras eligieron una palabra de cada columna de la tabla «${this.table(event.value.tableId)}».`
            : `You asked for inspiration: two 100-sided dice picked one word from each column of the "${this.table(event.value.tableId)}" table.`,
          ...(event.value.doubled
            ? [
                es
                  ? 'Salió la misma tirada dos veces: dale más intensidad.'
                  : 'The same roll came up twice: give it more intensity.',
              ]
            : []),
        ];
      case 'fourW':
        return [
          es
            ? 'Se tiraron cuatro pares de palabras en tablas distintas: uno para quién, otro para qué, otro para dónde y otro para por qué.'
            : 'Four pairs of words were rolled on different tables: one for who, one for what, one for where and one for why.',
        ];
      case 'firstScene':
        return [
          es
            ? 'Al empezar una aventura eliges cómo arranca: con tu propia idea, con un evento sorpresa o con palabras de inspiración.'
            : 'When an adventure starts you choose how it begins: with your own idea, a surprise event or words of inspiration.',
        ];
      case 'sceneTest':
        return this.sceneTestWhy(event);
      case 'sceneAdjustment':
        return [
          es
            ? 'Como la escena salió alterada, el GM tiró en la tabla de ajustes para decidir qué cambia respecto a lo que esperabas.'
            : 'Since the scene came out altered, the GM rolled on the adjustment table to decide what changes from what you expected.',
        ];
      case 'sceneEnd':
        return this.sceneEndWhy(event);
      case 'chaosOverride':
        return [
          es
            ? `Lo cambiaste tú: «${event.input.reason}». El Caos (de 1 a 9) mide lo descontrolada que está la historia.`
            : `You changed it: "${event.input.reason}". Chaos (1 to 9) measures how out of control the story is.`,
        ];
      case 'listRoll':
        return [
          es
            ? `Se tiró un dado sobre los huecos de tu lista de ${this.listName(event.input.list)}. Cuantas más veces aparece algo en la lista, más fácil es que salga.`
            : `A die was rolled over the slots of your ${this.listName(event.input.list)} list. The more times something appears on the list, the likelier it comes up.`,
        ];
      case 'listUpdate':
        return [
          es
            ? 'Las listas guardan tus hilos (objetivos) y personajes importantes; el GM los usa en los eventos sorpresa.'
            : 'The lists keep your threads (goals) and important characters; the GM uses them in surprise events.',
        ];
      case 'listSet':
        return [
          es
            ? 'Con una historia grande ayuda tener varias listas: una para la ciudad y otra para la mazmorra, o una por personaje.'
            : 'A big story is easier with several lists: one for the city and another for the dungeon, or one per character.',
          es
            ? 'Solo una lista de cada tipo está en uso: así, lo que sale al azar tiene que ver con el sitio donde estás. Lo mismo puede estar en dos listas.'
            : 'Only one list of each kind is in use, so what comes up at random fits where you are. The same thing can be on two lists.',
        ];
      case 'npcBehavior':
        return [
          es
            ? `Preguntaste si el personaje hace lo que esperas («${event.input.expectedAction}»).`
            : `You asked whether the character does what you expect ("${event.input.expectedAction}").`,
          ...this.fateWhy(event.value.fate, false),
          es
            ? 'Con un Sí hace lo esperado; con un No, lo siguiente más lógico. Los resultados excepcionales lo intensifican.'
            : 'On a Yes they do what you expected; on a No, the next most logical thing. Exceptional results make it stronger.',
        ];
      case 'npcStatistic':
        return [
          es
            ? `Preguntaste si «${event.input.statistic}» tiene el valor que esperabas (${this.n(event.input.expectedValue)}).`
            : `You asked whether "${event.input.statistic}" has the value you expected (${this.n(event.input.expectedValue)}).`,
          ...this.fateWhy(event.value.fate, false),
          es
            ? `Según la respuesta, el valor esperado se multiplica por ${this.n(event.value.multiplier)}: queda en ${this.n(event.value.suggestedValue)}.`
            : `Depending on the answer, the expected value is multiplied by ${this.n(event.value.multiplier)}: it ends up at ${this.n(event.value.suggestedValue)}.`,
        ];
      case 'dice':
        return [
          es
            ? `Tiraste ${event.value.expression}: el servidor tiró los dados y los firmó para que nadie pueda cambiarlos.`
            : `You rolled ${event.value.expression}: the server rolled the dice and signed them so no one can change them.`,
        ];
      case 'systemRoll':
        return torWhy(event, this.locale);
      case 'narration':
        return [
          es
            ? 'El GM escribió esta narración para leerla en voz alta en la Mesa. No tira dados ni cambia nada de la partida.'
            : 'The GM wrote this narration to be read aloud at the Table. It rolls no dice and changes nothing in the game.',
        ];
      case 'trackUpdate':
        return [
          es
            ? 'Un marcador de progreso lleva un hilo importante hasta su desenlace: se divide en fases de 5 puntos y cada fase necesita un Punto crítico; si no ocurre, el propio marcador lo provoca.'
            : 'A progress track carries an important thread to its ending: it is split into 5-point phases and each phase needs a Flashpoint; if none happens, the track causes one.',
          es
            ? 'Mientras el marcador esté abierto, el hilo está protegido: nada lo cierra antes de la Conclusión.'
            : 'While the track is open the thread is protected: nothing closes it before the Conclusion.',
        ];
      case 'trackProgress':
        return this.trackProgressWhy(event);
      case 'discoveryCheck':
        return this.discoveryWhy(event);
      case 'keyedUpdate':
        return this.keyedUpdateWhy(event);
      case 'keyedTrigger':
        return this.keyedTriggerWhy(event);
      case 'perilSpent':
        return this.perilWhy(event);
      case 'playSession':
        return this.sessionWhy(event);
      case 'retcon':
        return [
          es
            ? `Anulaste una jugada: «${event.input.reason}». Nada se borra: el registro sigue siendo verificable.`
            : `You undid a play: "${event.input.reason}". Nothing is deleted: the log stays verifiable.`,
        ];
      case 'backtrack':
        return [
          es
            ? 'Volver atrás deja la partida como estaba antes de esa jugada: escenas, listas, Caos y, en The One Ring, la Compañía. Las notas del diario se conservan.'
            : 'Going back leaves the game as it was before that play: scenes, lists, Chaos and, in The One Ring, the Company. Journal notes are kept.',
          es
            ? 'Nada se borra: lo deshecho sigue en el registro, plegado, y esta vuelta atrás también se puede deshacer.'
            : 'Nothing is deleted: what was undone stays in the log, folded away, and this step back can be undone too.',
        ];
      case 'gmCorrection':
        return [
          es
            ? 'La mesa tiene la última palabra sobre la historia: si el GM contó algo que no encaja, se lo dices y lo cambia. No tira dados ni cambia nada de la partida.'
            : 'The table has the last word on the story: if the GM told something that does not fit, you say so and they change it. It rolls no dice and changes nothing in the game.',
        ];
    }
  }

  randomEventWhy(event: EventOf<'randomEvent'>): string[] {
    const es = this.es;
    const v = event.value;
    const out: string[] = [];
    const cause = {
      manual: es ? 'Pediste un evento sorpresa.' : 'You asked for a surprise event.',
      fateQuestion: es
        ? 'Tu pregunta sacó un doble dentro del Caos, y eso provoca un evento sorpresa.'
        : 'Your question rolled doubles within Chaos, and that causes a surprise event.',
      sceneInterrupt: es
        ? 'La escena se interrumpió: un evento sorpresa sustituye a lo que esperabas.'
        : 'The scene was interrupted: a surprise event replaces what you expected.',
      preparedScene: es
        ? 'La escena preparada empieza con un evento sorpresa.'
        : 'The prepared scene begins with a surprise event.',
      firstScene: es
        ? 'Pediste que el GM te sorprendiera para empezar la aventura.'
        : 'You asked the GM to surprise you to start the adventure.',
      flashpoint: es
        ? 'Una fase del marcador de progreso terminó sin Punto crítico, así que el marcador lo provoca: un evento dramático e importante ligado al hilo, sin resolverlo todavía.'
        : 'A phase of the progress track ended without a Flashpoint, so the track causes one: a dramatic, important event tied to the thread, without resolving it yet.',
      conclusion: es
        ? 'El marcador de progreso llegó al final: es la Conclusión, la oportunidad de resolver el hilo. Ya no está protegido.'
        : 'The progress track reached its end: this is the Conclusion, the chance to resolve the thread. It is no longer protected.',
      keyedScene: es
        ? 'Ocurre una escena programada que preparaste: este evento sorpresa le da forma.'
        : 'A Keyed Scene you set up happens: this surprise event gives it shape.',
    }[event.input.cause];
    out.push(cause);

    // En llano: «algo cambia en la situación actual», no «Contexto actual».
    const plainFocus = (f: EventFocus) => lowerFirst(focusGuide(f, this.locale).what);
    const focus = plainFocus(v.focus);
    if (
      event.input.cause === 'flashpoint' ||
      event.input.cause === 'conclusion' ||
      event.input.cause === 'keyedScene'
    ) {
      out.push(
        es
          ? `La regla fija hacia dónde va el evento: ${focus}.`
          : `The rule sets where the event goes: ${focus}.`,
      );
    } else if (v.chosen) {
      out.push(
        es
          ? `Elegiste tú hacia dónde va el evento: ${focus}.`
          : `You chose where the event goes: ${focus}.`,
      );
    } else if (v.emptyListFallback && v.rolledFocus !== null) {
      const rolled = plainFocus(v.rolledFocus);
      const list = FOCUS_LIST[v.rolledFocus] ?? v.listKind;
      const empty =
        list === null
          ? es
            ? 'la lista que hacía falta está vacía'
            : 'the list it needs is empty'
          : es
            ? `tu lista de ${this.listName(list)} está vacía`
            : `your ${this.listName(list)} list is empty`;
      out.push(
        es
          ? `Primero, un dado de 100 decide a quién o a qué afecta: salió ${v.focusRoll ?? '?'}, que significa «${rolled}». Pero ${empty}, así que en su lugar: ${focus}.`
          : `First, a 100-sided die decides who or what it affects: it rolled ${v.focusRoll ?? '?'}, which means "${rolled}". But ${empty}, so instead: ${focus}.`,
      );
    } else if (v.focusRoll !== null) {
      out.push(
        es
          ? `Primero, un dado de 100 decide a quién o a qué afecta: salió ${v.focusRoll}, que significa «${focus}».`
          : `First, a 100-sided die decides who or what it affects: it rolled ${v.focusRoll}, which means "${focus}".`,
      );
    }

    if (v.listPick?.kind === 'element' && v.listKind !== null) {
      out.push(
        es
          ? `Después se tiró en tu lista de ${this.listName(v.listKind)} para ver cuál: ${this.name(v.listPick.elementId)}.`
          : `Then your ${this.listName(v.listKind)} list was rolled to see which one: ${this.name(v.listPick.elementId)}.`,
      );
    } else if (v.listPick?.kind === 'choose' && v.listKind !== null) {
      out.push(
        es
          ? `Después se tiró en tu lista de ${this.listName(v.listKind)}, pero salió un hueco vacío: eliges tú.`
          : `Then your ${this.listName(v.listKind)} list was rolled, but an empty slot came up: you choose.`,
      );
    }

    if (v.meaning) {
      out.push(
        es
          ? `Por último, dos dados de 100 eligieron las palabras de inspiración en la tabla «${this.table(v.meaning.tableId)}»: «${v.meaning.words[0]}» y «${v.meaning.words[1]}».`
          : `Finally, two 100-sided dice picked the words of inspiration from the "${this.table(v.meaning.tableId)}" table: "${v.meaning.words[0]}" and "${v.meaning.words[1]}".`,
      );
    }
    return out;
  }

  trackProgressWhy(event: EventOf<'trackProgress'>): string[] {
    const es = this.es;
    const v = event.value;
    const out: string[] = [];
    const points = event.input.points;
    switch (event.input.kind) {
      case 'progress':
        out.push(
          es
            ? `Anotaste un avance hacia el hilo: +${points} puntos.`
            : `You recorded progress toward the thread: +${points} points.`,
        );
        break;
      case 'flashpoint':
        out.push(
          es
            ? `Anotaste un Punto crítico, un momento dramático del hilo: +${points} puntos, y esta fase ya no necesita otro.`
            : `You recorded a Flashpoint, a dramatic moment for the thread: +${points} points, and this phase needs no other.`,
        );
        break;
      case 'triggeredFlashpoint':
        out.push(
          es
            ? `El Punto crítico que provocó el marcador también suma sus ${points} puntos.`
            : `The Flashpoint the track caused also adds its ${points} points.`,
        );
        break;
      case 'track':
        out.push(
          es
            ? `El intento de descubrir algo hace avanzar el marcador: +${points}.`
            : `The attempt to discover something moves the track: +${points}.`,
        );
        break;
    }
    if (v.triggeredFlashpointPhases.length > 0) {
      out.push(
        es
          ? 'Cada 5 puntos termina una fase. Esta terminó sin Punto crítico, así que el marcador provoca uno: un evento sorpresa centrado en lo que está pasando y ligado al hilo.'
          : 'Every 5 points a phase ends. This one ended without a Flashpoint, so the track causes one: a surprise event about what is going on, tied to the thread.',
      );
    }
    if (v.concluded) {
      out.push(
        es
          ? 'El marcador llegó al final: la Conclusión es un evento sorpresa que da la oportunidad de resolver el hilo, y el hilo deja de estar protegido.'
          : 'The track reached its end: the Conclusion is a surprise event that gives the chance to resolve the thread, and the thread is no longer protected.',
      );
    }
    if (
      event.input.atSceneEnd === true &&
      (v.triggeredFlashpointPhases.length > 0 || v.concluded)
    ) {
      out.push(
        es
          ? 'La escena ya había terminado, así que ocurre al empezar la siguiente.'
          : 'The scene was already over, so it happens at the start of the next one.',
      );
    }
    return out;
  }

  discoveryWhy(event: EventOf<'discoveryCheck'>): string[] {
    const es = this.es;
    const v = event.value;
    const out = [
      es
        ? 'Cuando la historia se atasca, tu personaje hace algo para buscar pistas y preguntas «¿Se descubre algo?». La probabilidad nunca baja de 50/50.'
        : 'When the story stalls, your character does something to look for clues and you ask "Is something discovered?". The odds never go below 50/50.',
      ...this.fateWhy(v.fate, false),
    ];
    for (const d of v.discoveries) {
      out.push(
        es
          ? `En la tabla de descubrimiento se tira 1d10 y se suman los puntos del marcador: ${d.roll} + ${d.total - d.roll} = ${d.total}, «${internalLabel('discoveryKind', d.kind, this.locale)}» (+${d.points}).`
          : `On the discovery table you roll 1d10 and add the track's points: ${d.roll} + ${d.total - d.roll} = ${d.total}, "${internalLabel('discoveryKind', d.kind, this.locale)}" (+${d.points}).`,
      );
    }
    if (v.discoveries.length > 1) {
      out.push(
        es
          ? 'Un Sí excepcional da dos tiradas: combina los dos hallazgos.'
          : 'An exceptional Yes gives two rolls: combine both finds.',
      );
    }
    if (v.fate.answer === 'exceptionalNo') {
      out.push(
        es
          ? 'Un No excepcional cierra esa vía: no hay más pruebas de descubrimiento en esta escena.'
          : 'An exceptional No closes that path: no more discovery checks this scene.',
      );
    }
    return out;
  }

  keyedUpdateWhy(event: EventOf<'keyedUpdate'>): string[] {
    const es = this.es;
    const out = [
      es
        ? 'Una escena programada es un «si pasa X, ocurre Y» que preparas tú: asegura que en la aventura pase algo que quieres.'
        : 'A Keyed Scene is an "if X happens, then Y" you set up: it makes sure something you want happens in the adventure.',
    ];
    if (event.input.op === 'trigger') {
      out.push(
        es
          ? 'La disparaste a mano: ocurre al empezar la escena siguiente, sea Esperada, Alterada o Interrumpida.'
          : 'You triggered it by hand: it happens at the start of the next scene, whether Expected, Altered or Interrupted.',
      );
    } else if (event.input.op === 'done') {
      out.push(
        es
          ? 'Si lo que querías ya pasó por su cuenta, la escena programada ya no hace falta.'
          : 'If what you wanted already happened on its own, the Keyed Scene is no longer needed.',
      );
    }
    return out;
  }

  perilWhy(event: EventOf<'perilSpent'>): string[] {
    const es = this.es;
    const v = event.value;
    return [
      es
        ? 'Un Punto de Peligro cambia la historia para que la aventura no acabe de golpe: en lugar de la catástrofe, pasa algo menos grave.'
        : 'A Peril Point changes the story so the adventure does not end outright: instead of the catastrophe, something less serious happens.',
      v.remaining === 0
        ? es
          ? 'Ya no te quedan: desde ahora, las consecuencias van en serio.'
          : 'You have none left: from now on, consequences are for real.'
        : es
          ? `Te ${v.remaining === 1 ? 'queda' : 'quedan'} ${v.remaining} de ${v.quantity}: son pocos a propósito, para que el peligro siga siendo real.`
          : `You have ${v.remaining} of ${v.quantity} left: there are few on purpose, so danger stays real.`,
    ];
  }

  sessionWhy(event: EventOf<'playSession'>): string[] {
    const es = this.es;
    const out = [
      es
        ? 'Las sesiones marcan cuándo juegas: ayudan a retomar la historia donde la dejaste.'
        : 'Sessions mark when you play: they help you pick the story up where you left it.',
    ];
    if (event.value.peril) {
      out.push(
        es
          ? 'Los ajustes de la campaña reponen los Puntos de Peligro al empezar cada sesión.'
          : 'The campaign settings restore Peril Points at the start of each session.',
      );
    }
    return out;
  }

  keyedTriggerWhy(event: EventOf<'keyedTrigger'>): string[] {
    const es = this.es;
    const v = event.value;
    if (v.phase === 'occurs') {
      return [
        es
          ? 'La condición se cumplió al cerrar la escena anterior, así que lo programado ocurre ahora, al principio de la escena.'
          : 'The condition was met when the last scene closed, so the keyed event happens now, at the start of the scene.',
        v.repeatable
          ? es
            ? 'Como se repite, vuelve a esperar su condición (con el contador a cero).'
            : 'Since it repeats, it waits for its condition again (with the counter back at zero).'
          : es
            ? 'No se repite: queda hecha.'
            : 'It does not repeat: it is done.',
      ];
    }
    const out: string[] = [];
    for (const check of v.checks) {
      const name = es ? `«${check.event}»` : `"${check.event}"`;
      if (check.counter) {
        out.push(
          es
            ? `El contador de ${name} pasa de ${check.counter.before} a ${check.counter.after} (la condición pide ${check.counter.threshold}).`
            : `The counter of ${name} goes from ${check.counter.before} to ${check.counter.after} (the condition needs ${check.counter.threshold}).`,
        );
      }
      if (check.dice) {
        out.push(
          es
            ? `Se tira 1d${check.dice.sides}: salió ${check.dice.roll}, y hacía falta ${check.dice.atMost} o menos.`
            : `1d${check.dice.sides} is rolled: it came up ${check.dice.roll}, and it needed ${check.dice.atMost} or less.`,
        );
      }
      out.push(
        check.triggered
          ? es
            ? `${name} ocurrirá al empezar la escena siguiente, sea del tipo que sea.`
            : `${name} will happen at the start of the next scene, whatever its type.`
          : es
            ? `${name} sigue esperando.`
            : `${name} is still waiting.`,
      );
    }
    return out;
  }

  sceneTestWhy(event: EventOf<'sceneTest'>): string[] {
    const es = this.es;
    const v = event.value;
    if (v.roll === null) {
      return [
        es
          ? 'El marcador de progreso se llenó al cerrar la escena anterior, así que su Conclusión se aplazó a esta.'
          : 'The progress track filled up when the previous scene closed, so its Conclusion was delayed to this one.',
        es
          ? 'Una Conclusión aplazada garantiza la escena: no se prueba contra el Caos y empieza tal como la esperabas.'
          : 'A delayed Conclusion guarantees the scene: it is not tested against Chaos and starts just as you expected.',
      ];
    }
    const step = event.trace.find(
      (s) => s.rule === 'SCENE.TEST' || s.rule === 'SCENE.PREPARED_TEST',
    );
    const cfRaw = step?.params['chaosFactor'];
    const cf = typeof cfRaw === 'number' ? cfRaw : null;
    const intro = es
      ? `Antes de cada escena dices qué esperas que pase y el GM lo comprueba con un dado de 10 contra el Caos${cf === null ? '' : ` (${cf})`}.`
      : `Before each scene you say what you expect and the GM checks it with a 10-sided die against Chaos${cf === null ? '' : ` (${cf})`}.`;
    const result =
      v.type === 'expected'
        ? es
          ? `Salió ${v.roll}, más que el Caos: ocurre lo que esperabas.`
          : `It rolled ${v.roll}, higher than Chaos: what you expected happens.`
        : v.type === 'altered'
          ? es
            ? `Salió ${v.roll}: no pasa del Caos y es impar, así que la escena se altera.`
            : `It rolled ${v.roll}: within Chaos and odd, so the scene is altered.`
          : es
            ? `Salió ${v.roll}: no pasa del Caos y es par, así que la escena se interrumpe con un evento sorpresa.`
            : `It rolled ${v.roll}: within Chaos and even, so the scene is interrupted by a surprise event.`;
    return [intro, result];
  }

  sceneEndWhy(event: EventOf<'sceneEnd'>): string[] {
    const es = this.es;
    const out: string[] = [];
    const inControl = event.input.pcInControl;
    const { before, after } = event.value.chaos;
    if (inControl === undefined) {
      out.push(
        es
          ? 'Al cerrar la escena, un dado decidió si el Caos sube o baja.'
          : 'When the scene closed, a die decided whether Chaos goes up or down.',
      );
    } else {
      out.push(
        inControl
          ? es
            ? 'Dijiste que tu personaje tuvo el control de la escena, así que el Caos baja.'
            : 'You said your character was in control of the scene, so Chaos goes down.'
          : es
            ? 'Dijiste que las cosas se le fueron de las manos a tu personaje, así que el Caos sube.'
            : 'You said things got out of your character’s hands, so Chaos goes up.',
      );
    }
    if (before === after) {
      out.push(
        es
          ? `Pero el Caos no puede salir del rango de 1 a 9, así que se queda en ${before}.`
          : `But Chaos cannot leave the 1 to 9 range, so it stays at ${before}.`,
      );
    }
    out.push(
      es
        ? 'Con más Caos, los Sí son más fáciles y las escenas se alteran más a menudo; con menos, la historia es más predecible.'
        : 'With more Chaos, Yes answers come easier and scenes change more often; with less, the story is more predictable.',
    );
    return out;
  }

  // ── Qué hacer ahora ──
  next(event: OracleEvent): string | null {
    const es = this.es;
    switch (event.kind) {
      case 'fateQuestion': {
        const surprise = event.value.randomEvent.triggered && !event.value.randomEvent.suppressed;
        const base = es
          ? 'Cuéntate qué pasa a partir de la respuesta (si quieres, escríbelo en una nota) y sigue jugando. Si dudas de algo más, vuelve a preguntar.'
          : 'Tell yourself what happens from the answer (write it in a note if you like) and keep playing. If you are unsure about something else, ask again.';
        return surprise
          ? `${base} ${es ? 'Mira también el evento sorpresa de la tarjeta siguiente.' : 'Also look at the surprise event on the next card.'}`
          : base;
      }
      case 'randomEvent':
        if (event.input.cause === 'conclusion') {
          return es
            ? 'Juega la Conclusión: usa este evento para que el hilo se resuelva, bien o mal. Cuando se resuelva, quítalo de la lista.'
            : 'Play the Conclusion: use this event to resolve the thread, for better or worse. Once it is resolved, take it off the list.';
        }
        if (event.input.cause === 'keyedScene') {
          return es
            ? 'Mete lo programado al principio de la escena, con la forma que sugiere este evento, y combínalo con lo que esperabas.'
            : 'Bring the keyed event in at the start of the scene, shaped by this event, and combine it with what you expected.';
        }
        if (event.input.cause === 'flashpoint') {
          return es
            ? 'Haz de este evento un momento dramático del hilo: sube la tensión, pero todavía no lo resuelvas.'
            : 'Make this event a dramatic moment for the thread: raise the stakes, but do not resolve it yet.';
        }
        return es
          ? 'Imagina qué ocurre combinando la pista con lo que está pasando, escríbelo en una nota y haz que tu personaje reaccione.'
          : 'Imagine what happens by combining the clue with what is going on, write it in a note and have your character react.';
      case 'meaning':
      case 'fourW':
        return es
          ? 'Imagina qué ocurre combinando la pista con lo que está pasando, escríbelo en una nota y haz que tu personaje reaccione.'
          : 'Imagine what happens by combining the clue with what is going on, write it in a note and have your character react.';
      case 'firstScene':
        return es
          ? 'Describe dónde está tu personaje y qué está haciendo. Cuando dudes de algo, pregunta al GM.'
          : 'Describe where your character is and what they are doing. When in doubt, ask the GM.';
      case 'sceneTest':
        return event.value.type === 'altered'
          ? es
            ? 'Decide qué cambia (o pulsa «Ajustes de escena») y empieza a jugar la escena.'
            : 'Decide what changes (or press "Scene adjustments") and start playing the scene.'
          : es
            ? 'Juega la escena: pregunta al GM cuando dudes y anota lo importante.'
            : 'Play the scene: ask the GM when in doubt and note what matters.';
      case 'sceneEnd':
        return es
          ? 'Escribe cómo crees que empieza la siguiente escena y pulsa «Probar la escena».'
          : 'Write how you think the next scene begins and press "Test the scene".';
      case 'npcBehavior':
        return es
          ? 'Describe lo que hace el personaje y cómo reacciona el tuyo.'
          : 'Describe what the character does and how yours reacts.';
      case 'systemRoll': {
        const tor = torNext(event, this.locale);
        if (tor) return tor;
        break;
      }
      case 'narration':
        return es
          ? 'Escuchen la narración y respondan como sus personajes a lo que pregunta el GM.'
          : 'Listen to the narration and answer as your characters what the GM asks.';
      case 'trackUpdate':
        return event.value.op === 'create'
          ? es
            ? 'Juega buscando el hilo. Cuando des un paso importante, anótalo en el marcador; si te atascas, usa «Descubrir».'
            : 'Play toward the thread. When you take an important step, record it on the track; if you get stuck, use "Discover".'
          : null;
      case 'discoveryCheck':
        return event.value.discoveries.length > 0
          ? es
            ? 'Combina el hallazgo con las dos palabras de la tarjeta siguiente y cuéntalo en una nota.'
            : 'Combine the find with the two words on the next card and tell it in a note.'
          : null;
      case 'keyedUpdate':
        if (event.input.op !== 'create') return null;
        if (event.input.threshold !== undefined && event.input.everyScene) {
          return es
            ? 'Juega como siempre: el contador suma 1 solo al cerrar cada escena.'
            : 'Play as usual: the counter adds 1 by itself when closing each scene.';
        }
        return event.input.threshold !== undefined
          ? es
            ? 'Juega como siempre. Al cerrar cada escena, suma al contador si se cumplió la condición.'
            : 'Play as usual. When closing each scene, add to the counter if the condition was met.'
          : event.input.diceCheck
            ? es
              ? 'Juega como siempre: al cerrar cada escena se tira el dado.'
              : 'Play as usual: the die is rolled when closing each scene.'
            : es
              ? 'Cuando se cumpla la condición, dispárala desde el panel «Escenas programadas».'
              : 'When the condition is met, trigger it from the "Keyed Scenes" panel.';
      case 'perilSpent':
        return es
          ? 'Cuenta en una nota cómo se salva tu personaje y sigue jugando.'
          : 'Tell in a note how your character is saved and keep playing.';
      case 'playSession':
        return event.input.op === 'start'
          ? es
            ? 'Repasa las últimas escenas y sigue donde lo dejaste.'
            : 'Review the last scenes and pick up where you left off.'
          : es
            ? 'Cuando vuelvas, empieza otra sesión.'
            : 'When you come back, start another session.';
      case 'listSet':
        return event.value.op === 'create'
          ? es
            ? 'Pasa a la lista nueva lo que le toca y ponla en uso cuando la historia vaya ahí.'
            : 'Move what belongs there to the new list and put it in use when the story goes there.'
          : null;
      case 'keyedTrigger':
        if (event.value.phase === 'occurs') {
          return es
            ? 'Empieza la escena con lo programado, combinado con lo que esperabas, y deja que tu personaje reaccione.'
            : 'Start the scene with the keyed event, combined with what you expected, and let your character react.';
        }
        return event.value.checks.some((c) => c.triggered)
          ? es
            ? 'Piensa la escena siguiente: empezará con lo programado.'
            : 'Think about the next scene: it will start with the keyed event.'
          : null;
    }
    return es
      ? 'Sigue jugando: pregunta al GM cuando dudes.'
      : 'Keep playing: ask the GM when in doubt.';
  }
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Capa 1: qué significa la jugada para tu historia. */
export function storyOf(event: OracleEvent, locale: Locale, ctx: PlainContext = {}): PlainStory {
  return new Plain(locale, ctx).story(event);
}

/** Capa 2: por qué el GM respondió eso, en frases completas. */
export function whyOf(event: OracleEvent, locale: Locale, ctx: PlainContext = {}): string[] {
  return new Plain(locale, ctx).why(event);
}

/** Qué hacer a continuación. */
export function nextOf(event: OracleEvent, locale: Locale, ctx: PlainContext = {}): string | null {
  return new Plain(locale, ctx).next(event);
}
