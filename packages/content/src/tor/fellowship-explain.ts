/**
 * Explicación de los eventos de experiencia y de la Fase de Comunidad de The One Ring (`systemRoll`
 * con `action: 'milestone' | 'fellowship…' | 'advance' | 'undertaking'`): una línea, la historia,
 * qué hacer ahora y el porqué. Redacción propia; la usan las funciones de explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import { TOR_HEIR_READY } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { torDescription, torName } from './names.ts';

type SystemRollValue = Extract<OracleEvent, { kind: 'systemRoll' }>['value'];
export type FellowshipValue = Extract<
  SystemRollValue,
  {
    action:
      | 'milestone'
      | 'fellowshipStart'
      | 'fellowshipShadow'
      | 'advance'
      | 'undertaking'
      | 'fellowshipEnd';
  }
>;
type Of<A extends FellowshipValue['action']> = Extract<FellowshipValue, { action: A }>;

export interface FellowshipStory {
  headline: string;
  hint: string | null;
}

const list = (items: readonly string[], locale: Locale): string => {
  if (items.length <= 1) return items.join('');
  const and = locale === 'es' ? ' y ' : ' and ';
  return `${items.slice(0, -1).join(', ')}${and}${items.at(-1) ?? ''}`;
};

/** «1 punto de Aventura y 2 de Habilidad». */
export function pointsText(skill: number, adventure: number, locale: Locale): string {
  const es = locale === 'es';
  const parts: string[] = [];
  if (adventure > 0) {
    parts.push(
      es
        ? `${adventure} ${adventure === 1 ? 'punto' : 'puntos'} de Aventura`
        : `${adventure} Adventure ${adventure === 1 ? 'point' : 'points'}`,
    );
  }
  if (skill > 0) {
    parts.push(
      es
        ? `${skill} ${skill === 1 ? 'punto' : 'puntos'} de Habilidad`
        : `${skill} Skill ${skill === 1 ? 'point' : 'points'}`,
    );
  }
  return parts.length > 0 ? list(parts, locale) : es ? 'ningún punto' : 'no points';
}

/** Qué se subió en una mejora: «Acertijos 2→3». */
function advanceParts(v: Of<'advance'>, locale: Locale): string[] {
  const es = locale === 'es';
  const parts = [
    ...v.skills.map((l) => `${torName('skills', l.skill, locale)} ${l.from}→${l.to}`),
    ...v.proficiencies.map(
      (l) => `${torName('proficiencies', l.proficiency, locale)} ${l.from}→${l.to}`,
    ),
  ];
  if (v.valour) {
    parts.push(
      `${torName('rollKinds', 'valour', locale)} ${v.valour.from}→${v.valour.to} (${rewardText(v.valour.reward, locale)})`,
    );
  }
  if (v.wisdom) {
    parts.push(
      `${torName('rollKinds', 'wisdom', locale)} ${v.wisdom.from}→${v.wisdom.to} (${es ? 'Virtud' : 'Virtue'}: ${torName('virtues', v.wisdom.virtue.virtue, locale)})`,
    );
  }
  return parts;
}

/** «Afilada en Espada corta». */
export function rewardText(r: { reward: string; target: string }, locale: Locale): string {
  const es = locale === 'es';
  const target =
    r.target === 'armour'
      ? es
        ? 'la armadura'
        : 'the armour'
      : r.target === 'helm'
        ? es
          ? 'el yelmo'
          : 'the helm'
        : r.target === 'shield'
          ? es
            ? 'el escudo'
            : 'the shield'
          : torName('weapons', r.target, locale);
  return `${torName('rewards', r.reward, locale)} ${es ? 'en' : 'on'} ${target}`;
}

function undertakingDetail(v: Of<'undertaking'>, locale: Locale): string | null {
  const es = locale === 'es';
  if (v.patron) return `${es ? 'Mecenas' : 'Patron'}: ${torName('patrons', v.patron, locale)}`;
  if (v.heir) {
    return es
      ? `heredero ${v.heir.name}, reserva ${v.heir.reserve.from}→${v.heir.reserve.to}`
      : `heir ${v.heir.name}, reserve ${v.heir.reserve.from}→${v.heir.reserve.to}`;
  }
  if (v.feature) {
    return `${torName('features', v.feature.from, locale)} → ${torName('features', v.feature.to, locale)}`;
  }
  if (v.song) return `${torName('songKinds', v.song.kind, locale)} «${v.song.title}»`;
  if (v.shadowScars) {
    return es
      ? `cicatrices de Sombra ${v.shadowScars.from}→${v.shadowScars.to}`
      : `Shadow scars ${v.shadowScars.from}→${v.shadowScars.to}`;
  }
  return null;
}

/** Nivel 1: una frase. */
export function fellowshipLine(v: FellowshipValue, locale: Locale): string {
  const es = locale === 'es';
  switch (v.action) {
    case 'milestone':
      return es
        ? `Hito «${torName('milestones', v.milestone, locale)}»: ${list(
            v.heroes.map((h) => h.heroName),
            locale,
          )} (${pointsText(v.skillPoints, v.adventurePoints, locale)} cada uno).`
        : `Milestone “${torName('milestones', v.milestone, locale)}”: ${list(
            v.heroes.map((h) => h.heroName),
            locale,
          )} (${pointsText(v.skillPoints, v.adventurePoints, locale)} each).`;
    case 'fellowshipStart': {
      const title = v.yule
        ? es
          ? 'Fase de Comunidad de Yule'
          : 'Yule Fellowship Phase'
        : es
          ? 'Fase de Comunidad'
          : 'Fellowship Phase';
      const where = v.haven ? (es ? ` en ${v.haven}` : ` in ${v.haven}`) : '';
      const days = es ? `${v.days} días` : `${v.days} days`;
      const heroes = v.heroes
        .map((h) => `${h.heroName} ${es ? 'Esperanza' : 'Hope'} ${h.hope.from}→${h.hope.to}`)
        .join(' · ');
      return `${title}${where} (${days}): ${heroes || '—'}.`;
    }
    case 'fellowshipShadow':
      return v.amount === 0
        ? es
          ? 'Recuperación espiritual: la aventura no estorbó a la Sombra y nadie quita Sombra.'
          : 'Spiritual recovery: the adventure did not hinder the Shadow and no one removes Shadow.'
        : `${es ? 'Recuperación espiritual' : 'Spiritual recovery'} (${v.amount}): ${v.heroes
            .map((h) => `${h.heroName} −${h.removed}`)
            .join(' · ')}.`;
    case 'advance':
      return es
        ? `${v.heroName} mejora: ${advanceParts(v, locale).join(', ')}. Le quedan ${v.skillPoints.to} puntos de Habilidad y ${v.adventurePoints.to} de Aventura.`
        : `${v.heroName} improves: ${advanceParts(v, locale).join(', ')}. ${v.skillPoints.to} Skill points and ${v.adventurePoints.to} Adventure points left.`;
    case 'undertaking': {
      const name = torName('undertakings', v.undertaking, locale);
      const who = v.heroName ? ` (${v.heroName})` : '';
      const free = v.free ? (es ? ', gratuita' : ', free') : '';
      const detail = undertakingDetail(v, locale);
      return es
        ? `Empresa «${name}»${who}${free}${detail ? `: ${detail}` : ''}.`
        : `Undertaking “${name}”${who}${free}${detail ? `: ${detail}` : ''}.`;
    }
    case 'fellowshipEnd':
      return es
        ? `Vuelven a la aventura: la Conciencia del Ojo vuelve a ${v.eyeAfter}.`
        : `Back to adventure: Eye Awareness returns to ${v.eyeAfter}.`;
  }
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function fellowshipStory(v: FellowshipValue, locale: Locale): FellowshipStory {
  const es = locale === 'es';
  switch (v.action) {
    case 'milestone': {
      const names = list(
        v.heroes.map((h) => h.heroName),
        locale,
      );
      const points = pointsText(v.skillPoints, v.adventurePoints, locale);
      return {
        headline: torName('milestones', v.milestone, locale),
        hint: es
          ? `${names} ${v.heroes.length === 1 ? 'gana' : 'ganan'} ${points}${v.heroes.length === 1 ? '' : ' cada uno'}. Se gastan en la Fase de Comunidad.`
          : `${names} ${v.heroes.length === 1 ? 'gains' : 'gain'} ${points}${v.heroes.length === 1 ? '' : ' each'}. They are spent in the Fellowship Phase.`,
      };
    }
    case 'fellowshipStart':
      return {
        headline: v.yule
          ? es
            ? 'Llega Yule'
            : 'Yule has come'
          : v.haven
            ? es
              ? `Descanso en ${v.haven}`
              : `Rest in ${v.haven}`
            : es
              ? 'Fase de Comunidad'
              : 'Fellowship Phase',
        hint: es
          ? `La Compañía descansa ${v.days} días: recupera Esperanza, Aguante y Fatiga, y la Comunidad se llena${v.yule ? '; cada héroe gana puntos de Habilidad por su INGENIO y cumple un año' : ''}. Ahora quiten Sombra, gasten la experiencia y elijan empresas.`
          : `The Company rests ${v.days} days: it recovers Hope, Endurance and Fatigue, and Fellowship fills up${v.yule ? '; each hero gains Skill points for their WITS and grows a year older' : ''}. Now remove Shadow, spend experience and choose undertakings.`,
      };
    case 'fellowshipShadow':
      return {
        headline:
          v.amount === 0
            ? es
              ? 'La Sombra sigue ahí'
              : 'The Shadow lingers'
            : es
              ? `Se alivia la Sombra (${v.amount})`
              : `The Shadow eases (${v.amount})`,
        hint:
          v.amount === 0
            ? null
            : v.heroes.map((h) => `${h.heroName}: ${h.shadow.from}→${h.shadow.to}`).join(' · '),
      };
    case 'advance': {
      const extras: string[] = [];
      if (v.valour) {
        extras.push(
          `${rewardText(v.valour.reward, locale)}: ${torDescription('rewards', v.valour.reward.reward, locale)}`,
        );
      }
      if (v.wisdom) {
        extras.push(
          `${torName('virtues', v.wisdom.virtue.virtue, locale)}: ${torDescription('virtues', v.wisdom.virtue.virtue, locale)}`,
        );
      }
      return {
        headline: es ? `${v.heroName} mejora` : `${v.heroName} improves`,
        hint: [advanceParts(v, locale).join(', ') + '.', ...extras].join(' '),
      };
    }
    case 'undertaking':
      return {
        headline: torName('undertakings', v.undertaking, locale),
        hint: undertakingHint(v, locale),
      };
    case 'fellowshipEnd':
      return {
        headline: es ? 'Vuelta a la aventura' : 'Back to adventure',
        hint: es
          ? `El Ojo pierde la pista de la Compañía (Conciencia ${v.eyeAfter})${v.songs > 0 ? ' y las canciones se pueden cantar otra vez' : ''}.`
          : `The Eye loses track of the Company (Awareness ${v.eyeAfter})${v.songs > 0 ? ' and songs can be sung again' : ''}.`,
      };
  }
}

function undertakingHint(v: Of<'undertaking'>, locale: Locale): string | null {
  const es = locale === 'es';
  const hero = v.heroName ?? (es ? 'La Compañía' : 'The Company');
  switch (v.undertaking) {
    case 'gather-rumours':
      return es
        ? 'La tarjeta siguiente (Tabla del Saber) es el rumor: combínenla con lo que ya saben y anoten la pista.'
        : 'The next card (Lore Table) is the rumour: combine it with what you already know and note the lead.';
    case 'heal-scars':
      return es ? `${hero} cura una cicatriz de Sombra.` : `${hero} heals a Shadow scar.`;
    case 'meet-patron': {
      const patron = v.patron ? torName('patrons', v.patron, locale) : '';
      return es
        ? `La Compañía visita a ${patron}. Si les encarga una misión y la aceptan, marquen el hito «${torName('milestones', 'accept-patron-mission', locale)}».`
        : `The Company visits ${patron}. If they are given a mission and accept it, mark the milestone “${torName('milestones', 'accept-patron-mission', locale)}”.`;
    }
    case 'ponder-maps':
      return es
        ? 'Hasta la próxima Fase de Comunidad, el dado de Proeza de los sucesos de viaje suma +1.'
        : 'Until the next Fellowship Phase, the Feat die of journey events gets +1.';
    case 'raise-heir':
      if (!v.heir) return null;
      return v.heir.reserve.to >= TOR_HEIR_READY
        ? es
          ? `${v.heir.name} tiene ${v.heir.reserve.to} puntos de reserva: ya puede tomar el relevo cuando ${hero} se retire.`
          : `${v.heir.name} has ${v.heir.reserve.to} reserve points: ready to take over when ${hero} retires.`
        : es
          ? `${v.heir.name} tiene ${v.heir.reserve.to} puntos de reserva (con ${TOR_HEIR_READY} puede tomar el relevo).`
          : `${v.heir.name} has ${v.heir.reserve.to} reserve points (ready at ${TOR_HEIR_READY}).`;
    case 'recount-story':
      return v.feature
        ? es
          ? `${hero} cambia el rasgo «${torName('features', v.feature.from, locale)}» por «${torName('features', v.feature.to, locale)}». Cuenten la historia.`
          : `${hero} swaps “${torName('features', v.feature.from, locale)}” for “${torName('features', v.feature.to, locale)}”. Tell the story.`
        : null;
    case 'strengthen-fellowship':
      return es
        ? 'La Comunidad sube 1 hasta la próxima Fase de Comunidad.'
        : 'Fellowship rises by 1 until the next Fellowship Phase.';
    case 'study-magical-items':
      return es
        ? 'Descubran todo sobre los objetos maravillosos de la Compañía y anótenlo en las notas.'
        : 'Find out everything about the Company’s marvellous items and note it down.';
    case 'write-a-song':
      return v.song
        ? es
          ? `«${v.song.title}» entra en la lista de canciones. ${torName('songKinds', v.song.kind, locale)}: ${torDescription('songKinds', v.song.kind, locale).toLowerCase()} Se canta una vez por aventura con una tirada de ${torName('skills', 'song', locale)}; si sale bien, nadie está Fatigado mientras dure ese reto.`
          : `“${v.song.title}” joins the song list. ${torName('songKinds', v.song.kind, locale)}: ${torDescription('songKinds', v.song.kind, locale).toLowerCase()} It can be sung once per adventure with a ${torName('skills', 'song', locale)} roll; on a success, no one is Weary for that challenge.`
        : null;
  }
}

/** Qué hacer ahora (panel «¿Por qué?»). */
export function fellowshipNext(v: FellowshipValue, locale: Locale): string | null {
  const es = locale === 'es';
  switch (v.action) {
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
      return es
        ? 'Sigan en el panel «Comunidad»: quiten Sombra, gasten los puntos, elijan empresas y, al terminar, vuelvan a la aventura.'
        : 'Carry on in the “Fellowship” panel: remove Shadow, spend points, choose undertakings and, when done, go back to adventure.';
    case 'fellowshipEnd':
      return es
        ? 'Empiecen la próxima escena de la aventura.'
        : 'Start the next scene of the adventure.';
    case 'milestone':
      return null;
  }
}

/** Capa 2 de plain.ts: por qué salió así. */
export function fellowshipWhy(v: FellowshipValue, locale: Locale): string[] {
  const es = locale === 'es';
  switch (v.action) {
    case 'milestone':
      return [
        es
          ? `Hito de Strider Mode: ${torDescription('milestones', v.milestone, locale)} Cada escena o desafío da un solo hito.`
          : `Strider Mode milestone: ${torDescription('milestones', v.milestone, locale)} Each scene or challenge gives a single milestone.`,
      ];
    case 'fellowshipStart':
      return v.heroes.map((h) => {
        const parts = [
          `${es ? 'Esperanza' : 'Hope'} ${h.hope.from}→${h.hope.to}`,
          `${es ? 'Aguante' : 'Endurance'} ${h.endurance.from}→${h.endurance.to}`,
          `${es ? 'Fatiga' : 'Fatigue'} ${h.fatigue.from}→${h.fatigue.to}`,
        ];
        if (h.wounded) {
          parts.push(
            es
              ? `sigue herido (${h.injuryDays ?? '?'} días)`
              : `still wounded (${h.injuryDays ?? '?'} days)`,
          );
        }
        if (h.skillPoints.to > h.skillPoints.from) {
          parts.push(
            es
              ? `+${h.skillPoints.to - h.skillPoints.from} puntos de Habilidad`
              : `+${h.skillPoints.to - h.skillPoints.from} Skill points`,
          );
        }
        return `${h.heroName}: ${parts.join(', ')}.`;
      });
    case 'fellowshipShadow':
      return [
        es
          ? '1 si la aventura apenas frenó a la Sombra, 2 si le hizo daño, 3 si llamó la atención del Señor Oscuro. Los Elfos quitan 1 como mucho.'
          : '1 if the adventure barely slowed the Shadow, 2 if it did it harm, 3 if it caught the Dark Lord’s eye. Elves remove 1 at most.',
      ];
    case 'advance':
      return [
        ...v.skills.map((l) =>
          es
            ? `${torName('skills', l.skill, locale)} a ${l.to}: ${l.cost} puntos de Habilidad.`
            : `${torName('skills', l.skill, locale)} to ${l.to}: ${l.cost} Skill points.`,
        ),
        ...v.proficiencies.map((l) =>
          es
            ? `${torName('proficiencies', l.proficiency, locale)} a ${l.to}: ${l.cost} puntos de Aventura.`
            : `${torName('proficiencies', l.proficiency, locale)} to ${l.to}: ${l.cost} Adventure points.`,
        ),
        ...(v.valour
          ? [
              es
                ? `VALOR a ${v.valour.to}: ${v.valour.cost} puntos de Aventura y una Recompensa.`
                : `VALOUR to ${v.valour.to}: ${v.valour.cost} Adventure points and a Reward.`,
            ]
          : []),
        ...(v.wisdom
          ? [
              es
                ? `SABIDURÍA a ${v.wisdom.to}: ${v.wisdom.cost} puntos de Aventura y una Virtud.`
                : `WISDOM to ${v.wisdom.to}: ${v.wisdom.cost} Adventure points and a Virtue.`,
            ]
          : []),
      ];
    case 'undertaking':
      return [torDescription('undertakings', v.undertaking, locale)];
    case 'fellowshipEnd':
      return [
        es
          ? 'Al volver a la aventura la Conciencia del Ojo vuelve a su valor inicial.'
          : 'Going back to adventure returns Eye Awareness to its starting value.',
      ];
  }
}
