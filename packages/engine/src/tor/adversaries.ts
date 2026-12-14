/**
 * Adversarios de The One Ring 2e (reglas básicas, cap. 8, pp. 143-157): estadísticas y
 * habilidades terribles. Solo números y nombres de mecánicas; las descripciones viven en
 * `@gme/content` con redacción propia.
 */
import type { TorCulture, TorEnemyType } from './data.ts';

/** Opciones de daño especial que el bloque del adversario permite además del Golpe Fuerte (p. 144). */
export const TOR_FOE_SPECIALS = ['pierce', 'break-shield', 'seize'] as const;
export type TorFoeSpecial = (typeof TOR_FOE_SPECIALS)[number];

/** Habilidades terribles del capítulo 8 que el motor sabe aplicar. */
export const TOR_FELL_ABILITIES = [
  'fierce-folk',
  'craven',
  'craven-flee',
  'yell-of-triumph',
  'howl-of-triumph',
  'snake-like-speed',
  'horrible-strength',
  'hideous-toughness',
  'great-leap',
  'strike-fear',
  'thick-hide',
  'denizen-of-the-dark',
  'fear-of-fire',
  'hate-sunlight',
  'hatred',
  'hatred-all',
  'deadly-wound',
  'orc-poison',
  'dreadful-spells',
  'deathless',
  'heartless',
  'dull-witted',
] as const;
export type TorFellAbility = (typeof TOR_FELL_ABILITIES)[number];

/** Familias del capítulo 8: deciden a quién alcanza un Grito/Aullido de triunfo. */
export const TOR_FOE_FAMILIES = ['men', 'ruffians', 'orcs', 'trolls', 'undead', 'wolves'] as const;
export type TorFoeFamily = (typeof TOR_FOE_FAMILIES)[number];

/** Formas de ataque de los adversarios del libro (nombres para `@gme/content`). */
export const TOR_FOE_ATTACKS = [
  'spear',
  'long-hafted-axe',
  'axe',
  'short-spear',
  'cudgel',
  'bow',
  'short-sword',
  'heavy-scimitar',
  'broad-headed-spear',
  'orc-axe',
  'bow-of-horn',
  'jagged-knife',
  'scimitar',
  'crush',
  'bite',
  'club',
  'ancient-sword',
  'chilling-touch',
  'pitted-blade',
  'cruel-spear',
  'claws',
  'fangs',
] as const;
export type TorFoeAttackId = (typeof TOR_FOE_ATTACKS)[number];

/** Rasgos sugeridos para describir a cada adversario (p. 135). */
export const TOR_FOE_FEATURES = [
  'bold',
  'brutish',
  'canny',
  'cruel',
  'cunning',
  'fierce',
  'grim',
  'hardened',
  'hungry',
  'irritable',
  'keen-eyed',
  'nimble',
  'rebellious',
  'ruthless',
  'secretive',
  'stealthy',
  'strong',
  'suspicious',
  'swift',
  'tough',
  'vengeful',
  'vicious',
  'vigilant',
  'wary',
  'wicked',
] as const;
export type TorFoeFeature = (typeof TOR_FOE_FEATURES)[number];

export interface TorFoeAttack {
  /** Id de forma de ataque del libro o texto libre en adversarios personalizados. */
  id: string;
  rating: number;
  damage: number;
  injury: number;
  specials: TorFoeSpecial[];
  ranged: boolean;
}

export type TorFoePool = 'hate' | 'resolve';
export type TorFoeSize = 'normal' | 'large';

/** Estadísticas de un adversario (las del libro o las de uno inventado por la mesa). */
export interface TorFoeStats {
  attributeLevel: number;
  endurance: number;
  might: number;
  pool: TorFoePool;
  poolMax: number;
  parry: number;
  armour: number;
  attacks: TorFoeAttack[];
  abilities: TorFellAbility[];
  family: TorFoeFamily | null;
  size: TorFoeSize;
  /** Puntos de Sombra de «Infundir miedo» (2 el Gran troll de las cavernas; 3 los demás). */
  fearPoints: number;
  /** Pueblo odiado («Odio»). */
  hatred: TorCulture | null;
}

export const TOR_ADVERSARIES = [
  'southerner-champion',
  'southerner-raider',
  'footpad',
  'ruffian-chief',
  'highway-robber',
  'great-orc-chief',
  'great-orc-bodyguard',
  'goblin-archer',
  'orc-chieftain',
  'orc-guard',
  'orc-soldier',
  'great-cave-troll',
  'cave-troll-slinker',
  'stone-troll-robber',
  'stone-troll-chief',
  'barrow-wight',
  'fell-wraith',
  'marsh-dwellers',
  'wild-wolf',
  'wolf-chieftain',
  'hound-of-sauron',
] as const;
export type TorAdversary = (typeof TOR_ADVERSARIES)[number];

export interface TorAdversaryData extends TorFoeStats {
  enemyType: TorEnemyType;
  features: [TorFoeFeature, TorFoeFeature];
  /** Página del libro básico. */
  page: number;
}

const atk = (
  id: TorFoeAttackId,
  rating: number,
  damage: number,
  injury: number,
  specials: TorFoeSpecial[] = [],
  ranged = false,
): TorFoeAttack => ({ id, rating, damage, injury, specials, ranged });

/** Habilidades que comparte toda una familia (pp. 148, 151, 154, 156). */
export const TOR_FAMILY_ABILITIES: Readonly<Record<TorFoeFamily, readonly TorFellAbility[]>> = {
  men: [],
  ruffians: [],
  orcs: ['hate-sunlight'],
  trolls: ['hideous-toughness', 'dull-witted'],
  undead: ['deathless', 'heartless', 'strike-fear'],
  wolves: ['great-leap'],
};

interface Block {
  family: TorFoeFamily;
  enemyType: TorEnemyType;
  page: number;
  features: [TorFoeFeature, TorFoeFeature];
  attributeLevel: number;
  endurance: number;
  might: number;
  pool: TorFoePool;
  poolMax: number;
  parry: number;
  armour: number;
  attacks: TorFoeAttack[];
  /** Las propias del bloque; las de la familia se suman solas. */
  abilities: TorFellAbility[];
  size?: TorFoeSize;
  fearPoints?: number;
  hatred?: TorCulture;
}

function block(b: Block): TorAdversaryData {
  const abilities = [...new Set([...TOR_FAMILY_ABILITIES[b.family], ...b.abilities])];
  return {
    attributeLevel: b.attributeLevel,
    endurance: b.endurance,
    might: b.might,
    pool: b.pool,
    poolMax: b.poolMax,
    parry: b.parry,
    armour: b.armour,
    attacks: b.attacks,
    abilities,
    family: b.family,
    size: b.size ?? 'normal',
    fearPoints: b.fearPoints ?? 3,
    hatred: b.hatred ?? null,
    enemyType: b.enemyType,
    features: b.features,
    page: b.page,
  };
}

export const TOR_ADVERSARY_DATA: Readonly<Record<TorAdversary, TorAdversaryData>> = {
  'southerner-champion': block({
    family: 'men',
    enemyType: 'evil-men',
    page: 146,
    features: ['cruel', 'tough'],
    attributeLevel: 5,
    endurance: 20,
    might: 1,
    pool: 'resolve',
    poolMax: 5,
    parry: 2,
    armour: 3,
    attacks: [
      atk('spear', 3, 4, 14, ['pierce']),
      atk('long-hafted-axe', 3, 6, 18, ['break-shield']),
    ],
    abilities: ['fierce-folk'],
  }),
  'southerner-raider': block({
    family: 'men',
    enemyType: 'evil-men',
    page: 146,
    features: ['canny', 'hardened'],
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'resolve',
    poolMax: 4,
    parry: 1,
    armour: 2,
    attacks: [atk('axe', 3, 5, 18), atk('short-spear', 2, 3, 14, ['pierce'])],
    abilities: ['fierce-folk'],
  }),
  footpad: block({
    family: 'ruffians',
    enemyType: 'evil-men',
    page: 147,
    features: ['nimble', 'wary'],
    attributeLevel: 2,
    endurance: 8,
    might: 1,
    pool: 'resolve',
    poolMax: 2,
    parry: 0,
    armour: 1,
    attacks: [atk('cudgel', 2, 3, 12), atk('bow', 2, 3, 14, ['pierce'], true)],
    abilities: ['craven'],
  }),
  'ruffian-chief': block({
    family: 'ruffians',
    enemyType: 'evil-men',
    page: 147,
    features: ['ruthless', 'secretive'],
    attributeLevel: 3,
    endurance: 12,
    might: 1,
    pool: 'resolve',
    poolMax: 3,
    parry: 1,
    armour: 2,
    attacks: [atk('short-sword', 3, 3, 16), atk('bow', 2, 3, 14, ['pierce'], true)],
    abilities: ['yell-of-triumph'],
  }),
  'highway-robber': block({
    family: 'ruffians',
    enemyType: 'evil-men',
    page: 147,
    features: ['swift', 'vengeful'],
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'resolve',
    poolMax: 4,
    parry: 0,
    armour: 2,
    attacks: [atk('spear', 3, 4, 14, ['pierce']), atk('bow', 2, 3, 14, ['pierce'], true)],
    abilities: ['snake-like-speed'],
  }),
  'great-orc-chief': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 148,
    features: ['bold', 'cunning'],
    attributeLevel: 7,
    endurance: 48,
    might: 2,
    pool: 'hate',
    poolMax: 7,
    parry: 3,
    armour: 4,
    attacks: [
      atk('heavy-scimitar', 3, 5, 18, ['break-shield']),
      atk('broad-headed-spear', 3, 5, 16, ['pierce']),
    ],
    abilities: ['horrible-strength', 'snake-like-speed', 'yell-of-triumph'],
  }),
  'great-orc-bodyguard': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 149,
    features: ['fierce', 'wary'],
    attributeLevel: 6,
    endurance: 24,
    might: 2,
    pool: 'hate',
    poolMax: 6,
    parry: 2,
    armour: 3,
    attacks: [
      atk('orc-axe', 3, 3, 18, ['break-shield']),
      atk('broad-headed-spear', 3, 5, 16, ['pierce']),
    ],
    abilities: ['hideous-toughness'],
  }),
  'goblin-archer': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 150,
    features: ['cunning', 'keen-eyed'],
    attributeLevel: 2,
    endurance: 8,
    might: 1,
    pool: 'hate',
    poolMax: 2,
    parry: 0,
    armour: 1,
    attacks: [atk('bow-of-horn', 3, 3, 14, ['pierce'], true), atk('jagged-knife', 2, 2, 14)],
    abilities: ['craven', 'orc-poison'],
  }),
  'orc-chieftain': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 150,
    features: ['cruel', 'hardened'],
    attributeLevel: 5,
    endurance: 20,
    might: 1,
    pool: 'hate',
    poolMax: 5,
    parry: 3,
    armour: 3,
    attacks: [atk('scimitar', 3, 3, 16), atk('spear', 3, 3, 14, ['pierce'])],
    abilities: ['great-leap', 'snake-like-speed', 'yell-of-triumph'],
  }),
  'orc-guard': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 150,
    features: ['strong', 'vigilant'],
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'hate',
    poolMax: 4,
    parry: 2,
    armour: 3,
    attacks: [atk('scimitar', 3, 3, 16), atk('spear', 3, 3, 14, ['pierce'])],
    abilities: [],
  }),
  'orc-soldier': block({
    family: 'orcs',
    enemyType: 'orcs',
    page: 150,
    features: ['rebellious', 'vengeful'],
    attributeLevel: 3,
    endurance: 12,
    might: 1,
    pool: 'hate',
    poolMax: 3,
    parry: 1,
    armour: 2,
    attacks: [atk('scimitar', 3, 3, 16), atk('spear', 2, 3, 14, ['pierce'])],
    abilities: ['craven-flee'],
  }),
  'great-cave-troll': block({
    family: 'trolls',
    enemyType: 'trolls',
    page: 152,
    features: ['brutish', 'wicked'],
    attributeLevel: 10,
    endurance: 80,
    might: 2,
    pool: 'hate',
    poolMax: 10,
    parry: 0,
    armour: 3,
    attacks: [atk('crush', 3, 6, 12, ['seize']), atk('bite', 2, 6, 14, ['pierce'])],
    abilities: ['strike-fear', 'thick-hide'],
    size: 'large',
    fearPoints: 2,
  }),
  'cave-troll-slinker': block({
    family: 'trolls',
    enemyType: 'trolls',
    page: 152,
    features: ['stealthy', 'wary'],
    attributeLevel: 6,
    endurance: 50,
    might: 2,
    pool: 'hate',
    poolMax: 6,
    parry: 0,
    armour: 3,
    attacks: [atk('club', 3, 6, 16, ['break-shield']), atk('bite', 2, 6, 14, ['pierce'])],
    abilities: ['denizen-of-the-dark', 'fear-of-fire', 'thick-hide'],
    size: 'large',
  }),
  'stone-troll-robber': block({
    family: 'trolls',
    enemyType: 'trolls',
    page: 152,
    features: ['hungry', 'irritable'],
    attributeLevel: 8,
    endurance: 60,
    might: 2,
    pool: 'hate',
    poolMax: 8,
    parry: 0,
    armour: 3,
    attacks: [atk('club', 3, 6, 16, ['break-shield']), atk('crush', 2, 6, 12, ['seize'])],
    abilities: ['hatred-all', 'horrible-strength'],
    size: 'large',
    hatred: 'dwarves-of-durins-folk',
  }),
  'stone-troll-chief': block({
    family: 'trolls',
    enemyType: 'trolls',
    page: 153,
    features: ['cruel', 'suspicious'],
    attributeLevel: 9,
    endurance: 70,
    might: 2,
    pool: 'hate',
    poolMax: 9,
    parry: 0,
    armour: 3,
    attacks: [atk('club', 3, 6, 16, ['break-shield']), atk('crush', 2, 6, 12, ['seize'])],
    abilities: ['hatred-all', 'horrible-strength', 'yell-of-triumph'],
    size: 'large',
    hatred: 'dwarves-of-durins-folk',
  }),
  'barrow-wight': block({
    family: 'undead',
    enemyType: 'undead',
    page: 154,
    features: ['cunning', 'vengeful'],
    attributeLevel: 6,
    endurance: 24,
    might: 1,
    pool: 'hate',
    poolMax: 6,
    parry: 0,
    armour: 3,
    attacks: [
      atk('ancient-sword', 3, 5, 16, ['pierce']),
      atk('chilling-touch', 2, 6, 12, ['seize']),
    ],
    abilities: ['denizen-of-the-dark', 'dreadful-spells', 'hate-sunlight'],
  }),
  'fell-wraith': block({
    family: 'undead',
    enemyType: 'undead',
    page: 155,
    features: ['swift', 'wary'],
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'hate',
    poolMax: 4,
    parry: 1,
    armour: 2,
    attacks: [atk('pitted-blade', 3, 4, 16), atk('cruel-spear', 2, 4, 14, ['pierce'])],
    abilities: ['denizen-of-the-dark', 'fear-of-fire'],
  }),
  'marsh-dwellers': block({
    family: 'undead',
    enemyType: 'undead',
    page: 155,
    features: ['fierce', 'stealthy'],
    attributeLevel: 3,
    endurance: 12,
    might: 1,
    pool: 'hate',
    poolMax: 3,
    parry: 0,
    armour: 1,
    attacks: [atk('bite', 3, 3, 14, ['pierce']), atk('claws', 2, 3, 14, ['seize'])],
    abilities: ['fear-of-fire', 'hate-sunlight'],
  }),
  'wild-wolf': block({
    family: 'wolves',
    enemyType: 'wargs',
    page: 156,
    features: ['keen-eyed', 'grim'],
    attributeLevel: 3,
    endurance: 12,
    might: 1,
    pool: 'hate',
    poolMax: 3,
    parry: 0,
    armour: 1,
    attacks: [atk('fangs', 3, 3, 14, ['pierce'])],
    abilities: ['fear-of-fire', 'snake-like-speed'],
  }),
  'wolf-chieftain': block({
    family: 'wolves',
    enemyType: 'wargs',
    page: 157,
    features: ['swift', 'vicious'],
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'hate',
    poolMax: 4,
    parry: 0,
    armour: 1,
    attacks: [atk('fangs', 3, 4, 14, ['pierce']), atk('claws', 2, 4, 14, ['seize'])],
    abilities: ['fear-of-fire', 'snake-like-speed', 'howl-of-triumph'],
  }),
  'hound-of-sauron': block({
    family: 'wolves',
    enemyType: 'wargs',
    page: 157,
    features: ['cunning', 'fierce'],
    attributeLevel: 5,
    endurance: 20,
    might: 2,
    pool: 'hate',
    poolMax: 5,
    parry: 1,
    armour: 2,
    attacks: [atk('fangs', 3, 5, 14, ['pierce']), atk('claws', 3, 5, 14, ['seize'])],
    abilities: ['deadly-wound', 'hideous-toughness', 'strike-fear'],
  }),
};

/** Estadísticas de un adversario del libro, listas para un encuentro (copia independiente). */
export function adversaryStats(key: TorAdversary): TorFoeStats {
  const d = TOR_ADVERSARY_DATA[key];
  return {
    attributeLevel: d.attributeLevel,
    endurance: d.endurance,
    might: d.might,
    pool: d.pool,
    poolMax: d.poolMax,
    parry: d.parry,
    armour: d.armour,
    attacks: d.attacks.map((a) => ({ ...a, specials: [...a.specials] })),
    abilities: [...d.abilities],
    family: d.family,
    size: d.size,
    fearPoints: d.fearPoints,
    hatred: d.hatred,
  };
}
