/**
 * Viaje de The One Ring en lenguaje llano: la Tirada de Marcha (cuánto se avanza y qué toca) y la
 * tirada que resuelve un suceso (a quién le pasa qué y cómo cambian los días). La usa tor/explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import type { Locale } from '../locale.ts';
import { torName } from './names.ts';
import { reliefText } from './virtue-explain.ts';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;
type RollValue = Extract<SystemRollEvent['value'], { action: 'roll' }>;
export type March = NonNullable<RollValue['march']>;
export type JourneyOutcome = NonNullable<RollValue['journeyEvent']>;

const days = (n: number, locale: Locale): string =>
  locale === 'es' ? (n === 1 ? '1 día' : `${n} días`) : n === 1 ? '1 day' : `${n} days`;

/** « Entran en la Zona Peligrosa «Las Ciénagas» (Peligro 2).» */
function perilText(m: March, locale: Locale): string {
  if (!m.peril) return '';
  const name = m.peril.name ? (locale === 'es' ? ` «${m.peril.name}»` : ` “${m.peril.name}”`) : '';
  return locale === 'es'
    ? ` Entran en una Zona Peligrosa${name} (Peligro ${m.peril.rating}).`
    : ` You enter a Perilous Area${name} (Peril ${m.peril.rating}).`;
}

/** « Marcha forzada: cada héroe gana 3 de Fatiga.» y quién gana menos. */
function forcedText(m: March, locale: Locale): string {
  if (!m.forced || m.fatigue === 0) return '';
  return (
    (locale === 'es'
      ? ` Marcha forzada: cada héroe gana ${m.fatigue} de Fatiga.`
      : ` Forced march: each hero gains ${m.fatigue} Fatigue.`) + reliefText(m.reliefs, locale)
  );
}

/** Cola de la línea de una Tirada de Marcha (nivel 1). */
export function marchLine(m: March, locale: Locale): string {
  const moved = m.to - m.from;
  return (
    (locale === 'es'
      ? ` Avanza ${moved === 1 ? '1 hexágono' : `${moved} hexágonos`} (${m.to} de ${m.hexes}).`
      : ` Advances ${moved === 1 ? '1 hex' : `${moved} hexes`} (${m.to} of ${m.hexes}).`) +
    forcedText(m, locale) +
    perilText(m, locale)
  );
}

/** Qué significa una Tirada de Marcha: cuánto se avanza y qué toca. */
export function marchMeaning(m: March, locale: Locale): string {
  const es = locale === 'es';
  const moved = m.to - m.from;
  const where =
    (es
      ? `La Compañía avanza ${moved === 1 ? '1 hexágono' : `${moved} hexágonos`} (va por el ${m.to} de ${m.hexes}, ${days(m.totalDays, locale)} de camino).`
      : `The Company advances ${moved === 1 ? '1 hex' : `${moved} hexes`} (hex ${m.to} of ${m.hexes}, ${days(m.totalDays, locale)} on the road).`) +
    forcedText(m, locale);
  const arrival = es
    ? 'Cada héroe tira VIAJAR: un éxito le quita 1 de Fatiga y 1 más por icono.'
    : 'Each hero rolls TRAVEL: a success removes 1 Fatigue and 1 more per icon.';
  if (m.finished) return es ? `${where} ¡Llegan! ${arrival}` : `${where} You arrive! ${arrival}`;
  if (m.arrived)
    return es
      ? `${where} Termina esta etapa del viaje. ${arrival}`
      : `${where} This leg of the journey ends. ${arrival}`;
  if (m.peril) {
    const n = m.peril.left;
    return es
      ? `${where}${perilText(m, locale)} Se detienen aquí: no podrán salir hasta vivir ${n === 1 ? '1 suceso' : `${n} sucesos`} de viaje.`
      : `${where}${perilText(m, locale)} You stop here: you cannot leave before facing ${n === 1 ? '1 journey event' : `${n} journey events`}.`;
  }
  return es
    ? `${where} Aquí les espera un suceso de viaje.`
    : `${where} A journey event awaits you here.`;
}

/** Qué hacer tras una Tirada de Marcha. */
export function marchNext(m: March, locale: Locale): string {
  const es = locale === 'es';
  const forced =
    m.forced && m.fatigue > 0
      ? es
        ? 'Apunten la Fatiga de la marcha forzada con los botones de la tarjeta. '
        : 'Note the forced march Fatigue with the buttons on the card. '
      : '';
  if (m.arrived) {
    return (
      forced +
      (es
        ? 'Tira VIAJAR con cada héroe para la Fatiga de la llegada y apúntala en su ficha.'
        : 'Roll TRAVEL for each hero for the arrival Fatigue and note it on their sheet.')
    );
  }
  return (
    forced +
    (es
      ? 'Describe el camino hasta aquí y tira el suceso de viaje en el panel Viaje.'
      : 'Describe the road so far and roll the journey event in the Journey panel.')
  );
}

/** Qué le pasa a quien tiró (o a todos) cuando se cumple la consecuencia del suceso. */
function effectText(o: JourneyOutcome, hero: string, locale: Locale): string {
  const es = locale === 'es';
  const who = o.everyone ? (es ? 'Cada héroe' : 'Every hero') : hero;
  switch (o.effect) {
    case 'wound':
      return es ? `${who} queda con una Herida.` : `${who} is Wounded.`;
    case 'shadow':
      return es
        ? `${who} gana ${o.amount} de Sombra (Pavor).`
        : `${who} gains ${o.amount} Shadow (Dread).`;
    case 'fatigue':
      return es
        ? `${who} gana ${o.amount} de Fatiga más.`
        : `${who} gains ${o.amount} more Fatigue.`;
    case 'hope':
      return es ? `${who} recupera ${o.amount} de Esperanza.` : `${who} regains ${o.amount} Hope.`;
    case 'noFatigue':
      return es
        ? 'Este suceso no da Fatiga y el encuentro es amistoso.'
        : 'This event brings no Fatigue and the meeting is a friendly one.';
    case null:
      return '';
  }
}

function daysText(o: JourneyOutcome, locale: Locale): string {
  const es = locale === 'es';
  if (o.days === 0) return '';
  const total = es
    ? ` (${days(o.totalDays, locale)} de camino)`
    : ` (${days(o.totalDays, locale)} on the road)`;
  if (o.days > 0) {
    return es
      ? `El viaje se alarga ${days(o.days, locale)}${total}.`
      : `The journey takes ${days(o.days, locale)} longer${total}.`;
  }
  return es
    ? `El viaje se acorta ${days(-o.days, locale)}${total}.`
    : `The journey is ${days(-o.days, locale)} shorter${total}.`;
}

/** Cola de la línea de la tirada que resuelve un suceso (nivel 1). */
export function journeyOutcomeLine(o: JourneyOutcome, hero: string, locale: Locale): string {
  const name = torName('journeyEvents', o.event, locale);
  const what = [daysText(o, locale), effectText(o, hero, locale)].filter(Boolean).join(' ');
  const nothing = locale === 'es' ? 'sin consecuencias.' : 'no consequences.';
  return locale === 'es' ? ` «${name}»: ${what || nothing}` : ` “${name}”: ${what || nothing}`;
}

/** Qué significa para la historia la tirada que resuelve un suceso. */
export function journeyOutcomeMeaning(
  o: JourneyOutcome,
  success: boolean,
  hero: string,
  locale: Locale,
): string {
  const es = locale === 'es';
  const name = torName('journeyEvents', o.event, locale);
  const intro = es ? `Suceso «${name}».` : `Event “${name}”.`;
  if (o.applies) {
    const what = [daysText(o, locale), effectText(o, hero, locale)].filter(Boolean);
    return [intro, ...what].join(' ');
  }
  // Un mal suceso superado, o uno bueno que se escapa.
  return success
    ? es
      ? `${intro} Lo superan y el viaje sigue como estaba previsto.`
      : `${intro} You get past it and the journey goes on as planned.`
    : es
      ? `${intro} La ocasión se les escapa: no ganan nada, pero tampoco pierden.`
      : `${intro} The chance slips away: nothing gained, but nothing lost.`;
}

/** Qué hacer después de resolver un suceso. */
export function journeyOutcomeNext(o: JourneyOutcome, locale: Locale): string {
  const es = locale === 'es';
  const note =
    o.effect && o.effect !== 'noFatigue'
      ? es
        ? ' Apunten la consecuencia en la ficha.'
        : ' Note the consequence on the sheet.'
      : '';
  return es
    ? `Narra cómo termina el suceso.${note} Después, sigan el viaje en el panel Viaje.`
    : `Narrate how the event ends.${note} Then go on with the journey in the Journey panel.`;
}
