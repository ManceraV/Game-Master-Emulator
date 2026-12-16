/** Mensajes es/en de los problemas de `validateTorBuild` (códigos en packages/engine/src/tor/hero.ts). */
import type { Locale } from '../locale.ts';
import { torName, type TorNameGroup } from './names.ts';

type Params = Readonly<Record<string, string | number>>;
type Message = (p: Params, locale: Locale) => string;

const item = (id: string | number | undefined, locale: Locale): string => {
  const value = String(id ?? '');
  const groups: TorNameGroup[] = ['weapons', 'armour', 'shields'];
  for (const g of groups) {
    const name = torName(g, value, locale);
    if (name !== value) return name;
  }
  return value;
};

const MESSAGES: Readonly<Record<string, readonly [en: Message, es: Message]>> = {
  nameRequired: [() => 'Give your hero a name.', () => 'Ponle nombre a tu héroe.'],
  attributeRowRange: [
    () => 'Pick an attribute row from 1 to 6.',
    () => 'Elige una fila de atributos del 1 al 6.',
  ],
  kingsOfMenRequired: [
    () => 'Rangers add +1 to one attribute (Kings of Men): choose which.',
    () => 'Los Montaraces suman +1 a un atributo (Reyes de los Hombres): elige cuál.',
  ],
  kingsOfMenNotAllowed: [
    () => 'Only Rangers of the North have the Kings of Men bonus.',
    () => 'Solo los Montaraces del Norte tienen el bono de Reyes de los Hombres.',
  ],
  cultureFavouredOption: [
    () => 'The culture Favoured skill must be one of the two offered.',
    () => 'La habilidad Favorecida de la cultura debe ser una de las dos que ofrece.',
  ],
  combatPrimaryOption: [
    () => 'The rank 2 combat proficiency must be one of the culture options.',
    () => 'La competencia de combate a rango 2 debe ser una de las de tu cultura.',
  ],
  combatSecondaryDiffers: [
    () => 'The rank 1 proficiency must be different from the rank 2 one.',
    () => 'La competencia a rango 1 debe ser distinta de la de rango 2.',
  ],
  featuresCount: [
    () => 'Choose exactly two different Distinctive Features.',
    () => 'Elige exactamente dos Rasgos distintos.',
  ],
  featureNotInCulture: [
    (p, l) => `${torName('features', String(p['feature']), l)} is not a feature of this culture.`,
    (p, l) => `${torName('features', String(p['feature']), l)} no es un rasgo de esta cultura.`,
  ],
  callingFavouredCount: [
    () => 'Choose two different Favoured skills from your Calling.',
    () => 'Elige dos habilidades Favorecidas distintas de tu Vocación.',
  ],
  callingFavouredOption: [
    (p, l) => `${torName('skills', String(p['skill']), l)} is not offered by this Calling.`,
    (p, l) => `${torName('skills', String(p['skill']), l)} no la ofrece esta Vocación.`,
  ],
  enemyLoreRequired: [
    () => 'Champions choose an enemy type for their Enemy-lore.',
    () => 'Los Campeones eligen un tipo de enemigo para su Conocimiento del enemigo.',
  ],
  experienceNegative: [
    () => 'Experience steps must be whole positive numbers.',
    () => 'Los pasos de experiencia deben ser números enteros positivos.',
  ],
  experienceSkillMax: [
    (p) => `Skills can reach at most rank ${p['max']} at creation.`,
    (p) => `Al crear el héroe, una habilidad llega como mucho a rango ${p['max']}.`,
  ],
  experienceProficiencyMax: [
    (p) => `Combat proficiencies can reach at most rank ${p['max']} at creation.`,
    (p) => `Al crear el héroe, una competencia llega como mucho a rango ${p['max']}.`,
  ],
  experienceOverBudget: [
    (p) => `You spent ${p['spent']} experience points; the limit is ${p['budget']}.`,
    (p) => `Has gastado ${p['spent']} puntos de experiencia; el límite es ${p['budget']}.`,
  ],
  weaponWithoutProficiency: [
    (p, l) => `${item(p['weapon'], l)} needs a combat proficiency of at least rank 1.`,
    (p, l) => `${item(p['weapon'], l)} necesita una competencia de combate de rango 1 o más.`,
  ],
  oneWeaponPerProficiency: [
    () => 'Take only one weapon per combat proficiency.',
    () => 'Lleva solo un arma por competencia de combate.',
  ],
  gearForbidden: [
    (p, l) => `${item(p['item'], l)} is not available to this culture.`,
    (p, l) => `${item(p['item'], l)} no está al alcance de esta cultura.`,
  ],
  standardTooLow: [
    (p, l) =>
      `${item(p['item'], l)} needs a ${torName('standards', String(p['standard']), l)} Standard of Living.`,
    (p, l) =>
      `${item(p['item'], l)} exige un nivel de vida ${torName('standards', String(p['standard']), l)}.`,
  ],
  virtueNotAtCreation: [
    () => 'At creation, choose one of the general Virtues.',
    () => 'Al crear el héroe, elige una de las Virtudes generales.',
  ],
  prowessRequired: [
    () => 'Prowess: choose the attribute whose TN drops by 1.',
    () => 'Destreza: elige el atributo cuyo NO baja 1.',
  ],
  masteryCount: [
    () => 'Mastery: choose two more skills to make Favoured.',
    () => 'Maestría: elige otras dos habilidades para hacerlas Favorecidas.',
  ],
  masteryAlreadyFavoured: [
    (p, l) => `${torName('skills', String(p['skill']), l)} is already Favoured.`,
    (p, l) => `${torName('skills', String(p['skill']), l)} ya es Favorecida.`,
  ],
  rewardTargetKind: [
    () => 'This Reward cannot go on that item.',
    () => 'Esta Recompensa no se puede aplicar a ese objeto.',
  ],
  rewardTargetNotOwned: [
    () => 'Put the Reward on an item your hero carries.',
    () => 'Aplica la Recompensa a un objeto que lleve tu héroe.',
  ],
  tooManyUsefulItems: [
    (p) => `Your Standard of Living allows ${p['max']} useful items.`,
    (p) => `Tu nivel de vida permite ${p['max']} objetos útiles.`,
  ],
  heirParentRequired: [
    () => 'An heir needs the name of the hero they succeed.',
    () => 'Un heredero necesita el nombre del héroe al que sucede.',
  ],
  // Avance (packages/engine/src/tor/advancement.ts).
  rewardRepeated: [
    () => 'That item already has this Reward: each one applies once per item.',
    () => 'Esa pieza ya tiene esta Recompensa: cada una se aplica una sola vez por pieza.',
  ],
  virtueOtherCulture: [
    () => 'That cultural Virtue belongs to another culture.',
    () => 'Esa Virtud cultural es de otra cultura.',
  ],
  virtueTooEarly: [
    () => 'Cultural Virtues are chosen from WISDOM 2 on.',
    () => 'Las Virtudes culturales se eligen a partir de SABIDURÍA 2.',
  ],
  virtueRepeated: [
    () => 'Your hero already has that cultural Virtue.',
    () => 'Tu héroe ya tiene esa Virtud cultural.',
  ],
  yuleOnly: [() => 'Only at Yule.', () => 'Solo en Yule.'],
  freeNotAvailable: [
    () => 'Free only if a hero of its calling is in the Company.',
    () => 'Gratis solo si en la Compañía hay alguien de su vocación.',
  ],
  freeUsed: [
    () => 'The free undertaking of this phase is already chosen.',
    () => 'La empresa gratuita de esta Fase ya está elegida.',
  ],
  regularUsed: [
    () => 'The Company already chose its undertaking for this phase.',
    () => 'La Compañía ya eligió su empresa de esta Fase.',
  ],
  heroRequired: [() => 'Choose the hero who does it.', () => 'Elige qué héroe la hace.'],
  heroUsed: [
    () => 'At Yule each hero chooses a single undertaking.',
    () => 'En Yule cada héroe elige una sola empresa.',
  ],
  alreadyChosen: [
    () => 'Already chosen in this phase: undertakings must differ.',
    () => 'Ya se eligió en esta Fase: las empresas tienen que ser distintas.',
  ],
};

export function torProblemText(
  problem: { code: string; params?: Params | undefined },
  locale: Locale,
): string {
  const message = MESSAGES[problem.code];
  if (!message) return problem.code;
  return message[locale === 'es' ? 1 : 0](problem.params ?? {}, locale);
}

/** Para los tests: los códigos con mensaje. */
export const TOR_PROBLEM_CODES: readonly string[] = Object.keys(MESSAGES);
