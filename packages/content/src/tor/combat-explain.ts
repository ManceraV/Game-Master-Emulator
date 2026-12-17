/**
 * Explicación de los eventos de combate de The One Ring (`systemRoll` con `action: 'combat…'`):
 * una línea, la historia y el porqué. Redacción propia; la usan las funciones de explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import { TOR_ADVERSARY_DATA } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { torDescription, torName } from './names.ts';
import { virtuesWhy } from './virtue-explain.ts';

type SystemRollValue = Extract<OracleEvent, { kind: 'systemRoll' }>['value'];
export type CombatValue = Extract<
  SystemRollValue,
  {
    action:
      | 'combatStart'
      | 'combatStance'
      | 'combatAttack'
      | 'combatFoeAttack'
      | 'combatFell'
      | 'combatRound'
      | 'combatTask'
      | 'combatEnd';
  }
>;
type Of<A extends CombatValue['action']> = Extract<CombatValue, { action: A }>;
type FoeRef = Of<'combatStart'>['foes'][number];
type FeatFace = 'eye' | 'rune' | number;

/** «Soldado orco 2», o el nombre propio que le dio la mesa. */
export function foeName(foe: FoeRef, locale: Locale): string {
  const base =
    foe.name !== ''
      ? foe.name
      : foe.adversary !== null
        ? torName('adversaries', foe.adversary, locale)
        : locale === 'es'
          ? 'Adversario'
          : 'Adversary';
  return foe.ordinal > 0 ? `${base} ${foe.ordinal}` : base;
}

const names = (foes: readonly FoeRef[], locale: Locale) =>
  foes.map((f) => foeName(f, locale)).join(', ');

type Start = Of<'combatStart'>;

/** «Para 2 héroes (el libro pide 3): 1 adversario menos.» Solo en los combates de un libro. */
function startAdjustment({ adjusted }: Start, locale: Locale): string | null {
  if (!adjusted) return null;
  const { heroes, table, missing } = adjusted;
  if (locale === 'es') {
    const who = heroes === 1 ? '1 héroe' : `${heroes} héroes`;
    const less =
      missing === 0
        ? 'mismos adversarios, con el jefe debilitado'
        : `${missing} ${missing === 1 ? 'adversario' : 'adversarios'} menos`;
    return `Ajustado para ${who} (la aventura pide ${table}): ${less}.`;
  }
  const who = heroes === 1 ? '1 hero' : `${heroes} heroes`;
  const less =
    missing === 0
      ? 'same adversaries, with a weakened leader'
      : `${missing} fewer ${missing === 1 ? 'adversary' : 'adversaries'}`;
  return `Adjusted for ${who} (the adventure wants ${table}): ${less}.`;
}

function startLine(v: Start, locale: Locale): string {
  const es = locale === 'es';
  const who = names(v.foes, locale);
  if (v.joined) {
    // Sin nadie nuevo: solo se quitó el ajuste, y el jefe recupera sus fuerzas.
    if (v.foes.length === 0) {
      return es ? 'El combate queda como en la aventura.' : 'The fight is as the adventure has it.';
    }
    return es ? `Se suman al combate: ${who}.` : `Joining the fight: ${who}.`;
  }
  return es ? `Empieza el combate contra ${who}.` : `Combat begins against ${who}.`;
}

const face = (f: FeatFace, locale: Locale): string =>
  f === 'eye'
    ? locale === 'es'
      ? 'el Ojo'
      : 'the Eye'
    : f === 'rune'
      ? locale === 'es'
        ? 'la runa'
        : 'the rune'
      : String(f);

const weaponName = (weapon: string | null, locale: Locale): string =>
  weapon === null || weapon === 'unarmed'
    ? locale === 'es'
      ? 'sin armas'
      : 'bare-handed'
    : torName('weapons', weapon, locale);

const hitWord = (success: boolean, locale: Locale) =>
  success ? (locale === 'es' ? 'acierta' : 'hits') : locale === 'es' ? 'falla' : 'misses';

function foeFate(status: string, locale: Locale): string {
  const es = locale === 'es';
  switch (status) {
    case 'slain':
      return es ? 'muere' : 'is slain';
    case 'defeated':
      return es ? 'queda fuera de combate' : 'is out of the fight';
    case 'fled':
      return es ? 'huye' : 'flees';
    case 'surrendered':
      return es ? 'se rinde' : 'surrenders';
    default:
      return es ? 'sigue en pie' : 'is still standing';
  }
}

/** Nivel 1: una frase. */
export function combatLine(v: CombatValue, locale: Locale): string {
  const es = locale === 'es';
  switch (v.action) {
    case 'combatStart':
      return startLine(v, locale);
    case 'combatStance':
      return `${es ? 'Posturas' : 'Stances'}: ${v.changes
        .map((c) => `${c.heroName} → ${torName('stances', c.to, locale)}`)
        .join(', ')}.`;
    case 'combatAttack': {
      if (v.escape) {
        if (v.roll === null) {
          return es
            ? `${v.heroName} huye desde Retaguardia.`
            : `${v.heroName} leaves from Rearward.`;
        }
        return es
          ? `${v.heroName} intenta huir: ${v.escaped ? 'lo consigue' : 'no lo consigue'}.`
          : `${v.heroName} tries to get away: ${v.escaped ? 'they make it' : 'they fail'}.`;
      }
      const foe = v.foe ? foeName(v.foe, locale) : es ? 'el enemigo' : 'the enemy';
      const roll = v.roll;
      const head = es
        ? `${v.heroName} ataca a ${foe} (${weaponName(v.weapon, locale)})`
        : `${v.heroName} attacks ${foe} (${weaponName(v.weapon, locale)})`;
      if (!roll?.success) {
        return es
          ? `${head}: ${roll?.total ?? 0} contra NO ${roll?.tn ?? 0}, falla.`
          : `${head}: ${roll?.total ?? 0} vs TN ${roll?.tn ?? 0}, misses.`;
      }
      const pierce = v.piercing ? (es ? ', Golpe Perforante' : ', Piercing Blow') : '';
      const fate = v.change ? `; ${foeFate(v.change.status, locale)}` : '';
      return es
        ? `${head}: acierta, ${v.damage} de daño${pierce}${fate}.`
        : `${head}: hits for ${v.damage} damage${pierce}${fate}.`;
    }
    case 'combatFoeAttack': {
      const foe = foeName(v.foe, locale);
      const attack = torName('foeAttacks', v.attack, locale);
      const head = es
        ? `${foe} ataca a ${v.heroName} (${attack}): ${hitWord(v.roll.success, locale)}`
        : `${foe} attacks ${v.heroName} (${attack}): ${hitWord(v.roll.success, locale)}`;
      if (!v.roll.success) return `${head}.`;
      const loss = v.endurance.from - v.endurance.to;
      const wound = v.wound ? `, ${torName('wounds', v.wound, locale).toLowerCase()}` : '';
      return es ? `${head}, −${loss} de Aguante${wound}.` : `${head}, −${loss} Endurance${wound}.`;
    }
    case 'combatFell':
      return `${foeName(v.foe, locale)}: ${torName('fellAbilities', v.ability, locale)}.`;
    case 'combatRound': {
      const broke = v.morale
        .filter((m) => m.result !== 'hold')
        .map((m) => `${names(m.foes, locale)}: ${foeFate(m.result, locale)}`);
      const fled = v.changes
        .filter((c) => c.change === 'fled')
        .map((c) => `${foeName(c.foe, locale)}: ${foeFate('fled', locale)}`);
      const extra = [...fled, ...broke].join('; ');
      return `${es ? 'Ronda' : 'Round'} ${v.round}.${extra ? ` ${extra}.` : ''}`;
    }
    case 'combatTask': {
      const result = v.roll.success
        ? torName('degrees', v.roll.degree ?? 'success', locale)
        : torName('degrees', 'failure', locale);
      return `${v.heroName}, ${torName('combatTasks', v.task, locale)}: ${result.toLowerCase()}.`;
    }
    case 'combatEnd': {
      const outcome = torName('combatOutcomes', v.outcome, locale);
      const one = v.rounds === 1;
      return es
        ? `Fin del combate tras ${String(v.rounds)} ${one ? 'ronda' : 'rondas'}: ${outcome}.`
        : `The fight ends after ${String(v.rounds)} ${one ? 'round' : 'rounds'}: ${outcome}.`;
    }
  }
}

export interface CombatStory {
  headline: string;
  hint: string | null;
}

/** Capa 1: qué significa para la historia. */
export function combatStory(v: CombatValue, locale: Locale): CombatStory {
  const es = locale === 'es';
  switch (v.action) {
    case 'combatStart':
      if (v.joined) return { headline: v.description || startLine(v, locale), hint: null };
      return {
        headline: v.description || (es ? '¡Combate!' : 'Combat!'),
        hint: es
          ? 'Elijan postura: Adelantada para golpear fuerte, Defensiva para aguantar, Retaguardia para disparar. Actúan los héroes por orden de postura y después los adversarios.'
          : 'Pick your stances: Forward to hit hard, Defensive to hold, Rearward to shoot. Heroes act in stance order and then the adversaries.',
      };
    case 'combatStance':
      return { headline: combatLine(v, locale), hint: null };
    case 'combatAttack': {
      const headline = combatLine(v, locale);
      if (v.escape) {
        return {
          headline,
          hint: v.escaped
            ? es
              ? 'Ha dejado la pelea: ya no ataca ni le atacan.'
              : 'They have left the fight: no more attacks to or from them.'
            : es
              ? 'Sigue atrapado en la pelea; puede volver a intentarlo.'
              : 'Still caught in the fight; they can try again.',
        };
      }
      const down = v.change !== null && v.change.status !== 'active';
      return {
        headline,
        hint: down
          ? es
            ? 'Describe cómo cae el enemigo.'
            : 'Describe how the enemy falls.'
          : v.roll?.success
            ? es
              ? 'Describe el golpe y cómo reacciona el enemigo.'
              : 'Describe the blow and how the enemy reacts.'
            : es
              ? 'El enemigo esquiva o detiene el golpe.'
              : 'The enemy dodges or parries the blow.',
      };
    }
    case 'combatFoeAttack': {
      const hint = v.wound
        ? torDescription('wounds', v.wound, locale)
        : v.seized
          ? torDescription('combatSpecials', 'seize', locale)
          : v.knockback
            ? es
              ? 'Retrocedes: pierdes la mitad, pero tu próxima acción es recuperarte.'
              : 'You fall back: half the loss, but your next action is spent recovering.'
            : v.roll.success
              ? es
                ? 'Si el Aguante baja hasta la Carga, el héroe queda Fatigado.'
                : 'If Endurance drops to Load, the hero becomes Weary.'
              : es
                ? 'El golpe no llega a tocarle.'
                : 'The blow does not land.';
      return { headline: combatLine(v, locale), hint };
    }
    case 'combatFell':
      return {
        headline: combatLine(v, locale),
        hint: torDescription('fellAbilities', v.ability, locale) || null,
      };
    case 'combatRound':
      return {
        headline: combatLine(v, locale),
        hint: es
          ? 'Cambien de postura si quieren; luego actúan los héroes y después los adversarios.'
          : 'Change stances if you like; then the heroes act, and then the adversaries.',
      };
    case 'combatTask':
      return {
        headline: combatLine(v, locale),
        hint: v.roll.success
          ? torDescription('combatTasks', v.task, locale)
          : es
            ? 'No sale: el turno se pierde sin efecto.'
            : 'It fails: the turn passes with no effect.',
      };
    case 'combatEnd':
      return {
        headline: torName('combatOutcomes', v.outcome, locale),
        hint:
          v.dying.length > 0
            ? es
              ? 'Hay héroes moribundos: necesitan ayuda ya.'
              : 'Some heroes are dying: they need help now.'
            : es
              ? 'Las Heridas leves se curan; las graves siguen contando días.'
              : 'Moderate injuries heal; severe ones keep counting days.',
      };
  }
}

function rollWhy(
  roll: {
    feat: { kept: FeatFace; rolled: unknown[] } | null;
    successDice: number[];
    total: number;
    tn: number;
  },
  locale: Locale,
): string {
  const es = locale === 'es';
  const feat = roll.feat ? face(roll.feat.kept, locale) : es ? 'sin Proeza' : 'no Feat die';
  const two =
    roll.feat && roll.feat.rolled.length > 1 ? (es ? ' (de dos dados)' : ' (of two dice)') : '';
  const dice = roll.successDice.join(', ') || (es ? 'ninguno' : 'none');
  return es
    ? `Proeza ${feat}${two} y dados de Éxito ${dice}: ${roll.total} contra NO ${roll.tn}.`
    : `Feat ${feat}${two} and Success dice ${dice}: ${roll.total} against TN ${roll.tn}.`;
}

/** Capa 2: por qué salió así. */
export function combatWhy(v: CombatValue, locale: Locale): string[] {
  const es = locale === 'es';
  switch (v.action) {
    case 'combatStart':
      return [
        ...(v.foes.length > 0
          ? [
              es
                ? `${v.foes.length} adversarios entran en combate; se traban con los héroes que luchan cuerpo a cuerpo.`
                : `${v.foes.length} adversaries join the fight and engage the heroes in close combat.`,
            ]
          : [startLine(v, locale)]),
        ...[startAdjustment(v, locale)].filter((line) => line !== null),
      ];
    case 'combatStance':
      return [
        es
          ? 'La postura decide el orden, los dados de ataque y quién puede alcanzarte.'
          : 'Your stance sets the order, your attack dice and who can reach you.',
      ];
    case 'combatAttack': {
      if (v.roll === null) {
        return [
          es
            ? 'Desde Retaguardia se puede dejar el combate sin tirar.'
            : 'From Rearward you can leave the fight without rolling.',
        ];
      }
      const out = [rollWhy(v.roll, locale)];
      if (v.snakeSpeed) out.push(torDescription('fellAbilities', 'snake-like-speed', locale));
      for (const s of v.specials) out.push(`${torName('combatSpecials', s, locale)}.`);
      if (v.toughness) out.push(torDescription('fellAbilities', 'hideous-toughness', locale));
      if (v.protection) {
        out.push(
          es
            ? `Golpe Perforante: el enemigo tira Protección. ${rollWhy(v.protection.roll, locale)}`
            : `Piercing Blow: the enemy rolls Protection. ${rollWhy(v.protection.roll, locale)}`,
        );
      }
      out.push(...virtuesWhy(v.virtues, locale));
      return out;
    }
    case 'combatFoeAttack': {
      const out = [rollWhy(v.roll, locale)];
      for (const a of v.fell) out.push(`${torName('fellAbilities', a, locale)}.`);
      for (const s of v.specials) out.push(`${torName('combatSpecials', s, locale)}.`);
      if (v.protection) {
        out.push(
          es
            ? `Golpe Perforante: tiras Protección. ${rollWhy(v.protection, locale)}`
            : `Piercing Blow: you roll Protection. ${rollWhy(v.protection, locale)}`,
        );
      }
      if (v.poisoned) out.push(torDescription('fellAbilities', 'orc-poison', locale));
      out.push(...virtuesWhy(v.virtues, locale, v.heroName));
      return out;
    }
    case 'combatFell': {
      const pool = torName(
        'foePools',
        v.foe.adversary === null ? 'hate' : TOR_ADVERSARY_DATA[v.foe.adversary].pool,
        locale,
      );
      const out = [
        es ? `${pool}: ${v.pool.from} → ${v.pool.to}.` : `${pool}: ${v.pool.from} → ${v.pool.to}.`,
      ];
      for (const h of v.heroes) {
        out.push(
          es
            ? `${h.heroName}: ${rollWhy(h.roll, locale)} Gana ${h.shadowGained} de Sombra${h.daunted ? ' y queda sobrecogido' : ''}${h.asleep ? ' y cae dormido' : ''}.`
            : `${h.heroName}: ${rollWhy(h.roll, locale)} Gains ${h.shadowGained} Shadow${h.daunted ? ' and is daunted' : ''}${h.asleep ? ' and falls asleep' : ''}.`,
          ...virtuesWhy(h.virtues, locale, h.heroName),
        );
      }
      if (v.restored.length > 0) {
        out.push(
          es
            ? `Recuperan 1: ${names(v.restored, locale)}.`
            : `Regain 1: ${names(v.restored, locale)}.`,
        );
      }
      return out;
    }
    case 'combatRound': {
      const out = [
        es
          ? 'Al empezar la ronda se aplican el fuego, el sol y el cansancio de los adversarios.'
          : 'At the start of the round, fire, sunlight and adversary weariness apply.',
      ];
      for (const m of v.morale) {
        out.push(
          es
            ? `Moral de los que usan ${torName('foePools', m.pool, locale)}: ${torName('tellingChances', m.chance, locale)}, salió ${face(m.face, locale)}.`
            : `Morale of those using ${torName('foePools', m.pool, locale)}: ${torName('tellingChances', m.chance, locale)}, rolled ${face(m.face, locale)}.`,
        );
      }
      return out;
    }
    case 'combatTask':
      return [
        `${torName('skills', v.skill, locale)}: ${rollWhy(v.roll, locale)}`,
        torDescription('combatTasks', v.task, locale),
        ...virtuesWhy(v.virtues, locale),
        ...(v.secondary
          ? [
              es
                ? 'Fue una acción secundaria: aún puede atacar en esta ronda.'
                : 'It was a secondary action: they can still attack this round.',
            ]
          : []),
      ];
    case 'combatEnd': {
      const standing = v.foes.filter((f) => f.status === 'active').length;
      const left =
        standing === 0
          ? es
            ? 'No quedaba ningún adversario en pie.'
            : 'No adversary was left standing.'
          : standing === 1
            ? es
              ? 'Un adversario seguía en pie.'
              : 'One adversary was still standing.'
            : es
              ? `${String(standing)} adversarios seguían en pie.`
              : `${String(standing)} adversaries were still standing.`;
      return [
        left,
        ...v.recovered.map((h) =>
          es
            ? `«Desafío»: ${h.heroName} recobra ${h.endurance.to - h.endurance.from} de Aguante al acabar la pelea.`
            : `“Defiance”: ${h.heroName} regains ${h.endurance.to - h.endurance.from} Endurance as the fight ends.`,
        ),
      ];
    }
  }
}
