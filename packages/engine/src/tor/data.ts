/**
 * Datos mecánicos de The One Ring 2e (reglas básicas) y Strider Mode: identificadores y números.
 * Los nombres y descripciones localizados viven en @gme/content (`tor/`). Generado a partir de la
 * especificación privada (content-private/tor/spec) y revisado a mano.
 */

export const TOR_ATTRIBUTES = ['strength', 'heart', 'wits'] as const;
export type TorAttribute = (typeof TOR_ATTRIBUTES)[number];

export const TOR_SKILLS = [
  'awe',
  'athletics',
  'awareness',
  'hunting',
  'song',
  'craft',
  'enhearten',
  'travel',
  'insight',
  'healing',
  'courtesy',
  'battle',
  'persuade',
  'stealth',
  'scan',
  'explore',
  'riddle',
  'lore',
] as const;
export type TorSkill = (typeof TOR_SKILLS)[number];

/** Atributo que gobierna cada habilidad (y su NO). */
export const TOR_SKILL_ATTRIBUTE: Readonly<Record<TorSkill, TorAttribute>> = {
  awe: 'strength',
  athletics: 'strength',
  awareness: 'strength',
  hunting: 'strength',
  song: 'strength',
  craft: 'strength',
  enhearten: 'heart',
  travel: 'heart',
  insight: 'heart',
  healing: 'heart',
  courtesy: 'heart',
  battle: 'heart',
  persuade: 'wits',
  stealth: 'wits',
  scan: 'wits',
  explore: 'wits',
  riddle: 'wits',
  lore: 'wits',
};

export const TOR_SKILL_GROUP: Readonly<Record<TorSkill, string>> = {
  awe: 'personality',
  athletics: 'movement',
  awareness: 'perception',
  hunting: 'survival',
  song: 'custom',
  craft: 'vocation',
  enhearten: 'personality',
  travel: 'movement',
  insight: 'perception',
  healing: 'survival',
  courtesy: 'custom',
  battle: 'vocation',
  persuade: 'personality',
  stealth: 'movement',
  scan: 'perception',
  explore: 'survival',
  riddle: 'custom',
  lore: 'vocation',
};

export const TOR_PROFICIENCIES = ['axes', 'bows', 'spears', 'swords'] as const;
export type TorProficiency = (typeof TOR_PROFICIENCIES)[number];

export const TOR_FEATURES = [
  'bold',
  'cunning',
  'eager',
  'faithful',
  'fair',
  'fair-spoken',
  'fierce',
  'generous',
  'honourable',
  'inquisitive',
  'keen-eyed',
  'lordly',
  'merry',
  'patient',
  'proud',
  'rustic',
  'secretive',
  'stern',
  'subtle',
  'swift',
  'tall',
  'true-hearted',
  'wary',
  'wilful',
  'leadership',
  'enemy-lore',
  'folk-lore',
  'rhymes-of-lore',
  'burglary',
  'shadow-lore',
] as const;
export type TorFeature = (typeof TOR_FEATURES)[number];

export const TOR_STANDARDS = [
  'poor',
  'frugal',
  'common',
  'prosperous',
  'rich',
  'very-rich',
] as const;
export type TorStandard = (typeof TOR_STANDARDS)[number];

export interface TorStandardData {
  rank: number;
  startingTreasure: number;
  usefulItems: number;
  mountVigour: number | null;
}

export const TOR_STANDARD_DATA: Readonly<Record<TorStandard, TorStandardData>> = {
  poor: { rank: 0, startingTreasure: 0, usefulItems: 0, mountVigour: null },
  frugal: { rank: 1, startingTreasure: 0, usefulItems: 1, mountVigour: null },
  common: { rank: 2, startingTreasure: 30, usefulItems: 2, mountVigour: 1 },
  prosperous: { rank: 3, startingTreasure: 90, usefulItems: 3, mountVigour: 2 },
  rich: { rank: 4, startingTreasure: 180, usefulItems: 4, mountVigour: 3 },
  'very-rich': { rank: 5, startingTreasure: 300, usefulItems: 4, mountVigour: 3 },
};

export const TOR_WEAPONS = [
  'dagger',
  'cudgel',
  'club',
  'short-sword',
  'sword',
  'long-sword',
  'short-spear',
  'spear',
  'great-spear',
  'axe',
  'long-hafted-axe',
  'great-axe',
  'mattock',
  'bow',
  'great-bow',
] as const;
export type TorWeapon = (typeof TOR_WEAPONS)[number];

export interface TorWeaponData {
  damage: number;
  injury: number;
  /** Herida a dos manos (armas de una o dos manos). */
  injuryTwoHanded: number | null;
  load: number;
  proficiency: TorProficiency | 'brawling';
  hands: 'one' | 'two' | 'one-or-two';
  ranged: boolean;
}

export const TOR_WEAPON_DATA: Readonly<Record<TorWeapon, TorWeaponData>> = {
  dagger: {
    damage: 2,
    injury: 14,
    injuryTwoHanded: null,
    load: 0,
    proficiency: 'brawling',
    hands: 'one',
    ranged: false,
  },
  cudgel: {
    damage: 3,
    injury: 12,
    injuryTwoHanded: null,
    load: 0,
    proficiency: 'brawling',
    hands: 'one',
    ranged: false,
  },
  club: {
    damage: 4,
    injury: 14,
    injuryTwoHanded: null,
    load: 1,
    proficiency: 'brawling',
    hands: 'one',
    ranged: false,
  },
  'short-sword': {
    damage: 3,
    injury: 16,
    injuryTwoHanded: null,
    load: 1,
    proficiency: 'swords',
    hands: 'one',
    ranged: false,
  },
  sword: {
    damage: 4,
    injury: 16,
    injuryTwoHanded: null,
    load: 2,
    proficiency: 'swords',
    hands: 'one',
    ranged: false,
  },
  'long-sword': {
    damage: 5,
    injury: 16,
    injuryTwoHanded: 18,
    load: 3,
    proficiency: 'swords',
    hands: 'one-or-two',
    ranged: false,
  },
  'short-spear': {
    damage: 3,
    injury: 14,
    injuryTwoHanded: null,
    load: 2,
    proficiency: 'spears',
    hands: 'one',
    ranged: false,
  },
  spear: {
    damage: 4,
    injury: 14,
    injuryTwoHanded: 16,
    load: 3,
    proficiency: 'spears',
    hands: 'one-or-two',
    ranged: false,
  },
  'great-spear': {
    damage: 5,
    injury: 16,
    injuryTwoHanded: null,
    load: 4,
    proficiency: 'spears',
    hands: 'two',
    ranged: false,
  },
  axe: {
    damage: 5,
    injury: 18,
    injuryTwoHanded: null,
    load: 2,
    proficiency: 'axes',
    hands: 'one',
    ranged: false,
  },
  'long-hafted-axe': {
    damage: 6,
    injury: 18,
    injuryTwoHanded: 20,
    load: 3,
    proficiency: 'axes',
    hands: 'one-or-two',
    ranged: false,
  },
  'great-axe': {
    damage: 7,
    injury: 20,
    injuryTwoHanded: null,
    load: 4,
    proficiency: 'axes',
    hands: 'two',
    ranged: false,
  },
  mattock: {
    damage: 7,
    injury: 18,
    injuryTwoHanded: null,
    load: 3,
    proficiency: 'axes',
    hands: 'two',
    ranged: false,
  },
  bow: {
    damage: 3,
    injury: 14,
    injuryTwoHanded: null,
    load: 2,
    proficiency: 'bows',
    hands: 'two',
    ranged: true,
  },
  'great-bow': {
    damage: 4,
    injury: 16,
    injuryTwoHanded: null,
    load: 4,
    proficiency: 'bows',
    hands: 'two',
    ranged: true,
  },
};

export const TOR_ARMOURS = [
  'leather-shirt',
  'leather-corslet',
  'mail-shirt',
  'coat-of-mail',
] as const;
export type TorArmour = (typeof TOR_ARMOURS)[number];

export interface TorArmourData {
  protection: number;
  load: number;
  minimumStandard: TorStandard | null;
}

export const TOR_ARMOUR_DATA: Readonly<Record<TorArmour, TorArmourData>> = {
  'leather-shirt': { protection: 1, load: 3, minimumStandard: null },
  'leather-corslet': { protection: 2, load: 6, minimumStandard: null },
  'mail-shirt': { protection: 3, load: 9, minimumStandard: 'common' },
  'coat-of-mail': { protection: 4, load: 12, minimumStandard: 'prosperous' },
};

/** El yelmo suma (1d) a la Protección. */
export const TOR_HELM = { protection: 1, load: 4 } as const;

export const TOR_SHIELDS = ['buckler', 'shield', 'great-shield'] as const;
export type TorShield = (typeof TOR_SHIELDS)[number];

export interface TorShieldData {
  parry: number;
  load: number;
  minimumStandard: TorStandard | null;
}

export const TOR_SHIELD_DATA: Readonly<Record<TorShield, TorShieldData>> = {
  buckler: { parry: 1, load: 2, minimumStandard: null },
  shield: { parry: 2, load: 4, minimumStandard: 'common' },
  'great-shield': { parry: 3, load: 6, minimumStandard: 'prosperous' },
};

export const TOR_CULTURES = [
  'bardings',
  'dwarves-of-durins-folk',
  'elves-of-lindon',
  'hobbits-of-the-shire',
  'men-of-bree',
  'rangers-of-the-north',
] as const;
export type TorCulture = (typeof TOR_CULTURES)[number];

export interface TorAttributeSet {
  strength: number;
  heart: number;
  wits: number;
}

export interface TorCultureData {
  blessing: string;
  standard: TorStandard;
  /** Las 6 filas de atributos; la fila `i` corresponde al resultado `i + 1` del dado de Éxito. */
  attributeSets: readonly TorAttributeSet[];
  /** Bases de Aguante (+FUERZA), Esperanza (+CORAZÓN) y Parada (+INGENIO). */
  base: { endurance: number; hope: number; parry: number };
  skills: Readonly<Record<TorSkill, number>>;
  /** Una de estas dos habilidades queda Favorecida. */
  favouredOptions: readonly [TorSkill, TorSkill];
  /** Competencia a rango 2 (una de estas dos); otra distinta a rango 1. */
  combatOptions: readonly [TorProficiency, TorProficiency];
  /** Elige 2 de estos 8 rasgos. */
  features: readonly TorFeature[];
  /** Conciencia del Ojo inicial que aporta la cultura (la más alta de la Compañía). */
  eyeAwarenessBase: number;
  /** Armas o escudos vetados; `allowedWeapons` restringe a una lista (Hobbits). */
  forbiddenGear: readonly string[];
  allowedWeapons: readonly TorWeapon[] | null;
  typicalAge: { min: number | null; max: number | null };
}

export const TOR_CULTURE_DATA: Readonly<Record<TorCulture, TorCultureData>> = {
  bardings: {
    blessing: 'stout-hearted',
    standard: 'prosperous',

    attributeSets: [
      { strength: 5, heart: 7, wits: 2 },
      { strength: 4, heart: 7, wits: 3 },
      { strength: 5, heart: 6, wits: 3 },
      { strength: 4, heart: 6, wits: 4 },
      { strength: 5, heart: 5, wits: 4 },
      { strength: 6, heart: 6, wits: 2 },
    ],

    base: { endurance: 20, hope: 8, parry: 12 },

    skills: {
      awe: 1,
      athletics: 1,
      awareness: 0,
      hunting: 2,
      song: 1,
      craft: 1,
      enhearten: 2,
      travel: 1,
      insight: 2,
      healing: 0,
      courtesy: 2,
      battle: 2,
      persuade: 3,
      stealth: 0,
      scan: 1,
      explore: 1,
      riddle: 0,
      lore: 1,
    },

    favouredOptions: ['athletics', 'enhearten'],

    combatOptions: ['bows', 'swords'],

    features: ['bold', 'eager', 'fair', 'fierce', 'generous', 'proud', 'tall', 'wilful'],

    eyeAwarenessBase: 0,

    forbiddenGear: [],

    allowedWeapons: null,

    typicalAge: { min: 18, max: 49 },
  },

  'dwarves-of-durins-folk': {
    blessing: 'redoubtable',
    standard: 'prosperous',

    attributeSets: [
      { strength: 7, heart: 2, wits: 5 },
      { strength: 7, heart: 3, wits: 4 },
      { strength: 6, heart: 3, wits: 5 },
      { strength: 6, heart: 4, wits: 4 },
      { strength: 5, heart: 4, wits: 5 },
      { strength: 6, heart: 2, wits: 6 },
    ],

    base: { endurance: 22, hope: 8, parry: 10 },

    skills: {
      awe: 2,
      athletics: 1,
      awareness: 0,
      hunting: 0,
      song: 1,
      craft: 2,
      enhearten: 0,
      travel: 3,
      insight: 0,
      healing: 0,
      courtesy: 1,
      battle: 1,
      persuade: 0,
      stealth: 0,
      scan: 3,
      explore: 2,
      riddle: 2,
      lore: 1,
    },

    favouredOptions: ['craft', 'travel'],

    combatOptions: ['axes', 'swords'],

    features: ['cunning', 'fierce', 'lordly', 'proud', 'secretive', 'stern', 'wary', 'wilful'],

    eyeAwarenessBase: 1,

    forbiddenGear: ['great-bow', 'great-spear', 'great-shield'],

    allowedWeapons: null,

    typicalAge: { min: 50, max: 90 },
  },

  'elves-of-lindon': {
    blessing: 'elven-skill',
    standard: 'frugal',

    attributeSets: [
      { strength: 5, heart: 2, wits: 7 },
      { strength: 4, heart: 3, wits: 7 },
      { strength: 5, heart: 3, wits: 6 },
      { strength: 4, heart: 4, wits: 6 },
      { strength: 5, heart: 4, wits: 5 },
      { strength: 6, heart: 2, wits: 6 },
    ],

    base: { endurance: 20, hope: 8, parry: 12 },

    skills: {
      awe: 2,
      athletics: 2,
      awareness: 2,
      hunting: 0,
      song: 2,
      craft: 2,
      enhearten: 1,
      travel: 0,
      insight: 0,
      healing: 1,
      courtesy: 0,
      battle: 0,
      persuade: 0,
      stealth: 3,
      scan: 0,
      explore: 0,
      riddle: 0,
      lore: 3,
    },

    favouredOptions: ['song', 'lore'],

    combatOptions: ['bows', 'spears'],

    features: ['fair', 'keen-eyed', 'lordly', 'merry', 'patient', 'subtle', 'swift', 'wary'],

    eyeAwarenessBase: 2,

    forbiddenGear: [],

    allowedWeapons: null,

    typicalAge: { min: 100, max: 300 },
  },

  'hobbits-of-the-shire': {
    blessing: 'hobbit-sense',
    standard: 'common',

    attributeSets: [
      { strength: 3, heart: 6, wits: 5 },
      { strength: 3, heart: 7, wits: 4 },
      { strength: 2, heart: 7, wits: 5 },
      { strength: 4, heart: 6, wits: 4 },
      { strength: 4, heart: 5, wits: 5 },
      { strength: 2, heart: 6, wits: 6 },
    ],

    base: { endurance: 18, hope: 10, parry: 12 },

    skills: {
      awe: 0,
      athletics: 0,
      awareness: 2,
      hunting: 0,
      song: 2,
      craft: 1,
      enhearten: 0,
      travel: 0,
      insight: 2,
      healing: 1,
      courtesy: 2,
      battle: 0,
      persuade: 2,
      stealth: 3,
      scan: 0,
      explore: 0,
      riddle: 3,
      lore: 0,
    },

    favouredOptions: ['courtesy', 'stealth'],

    combatOptions: ['bows', 'swords'],

    features: [
      'eager',
      'fair-spoken',
      'faithful',
      'honourable',
      'inquisitive',
      'keen-eyed',
      'merry',
      'rustic',
    ],

    eyeAwarenessBase: 0,

    forbiddenGear: ['great-shield'],

    allowedWeapons: [
      'axe',
      'bow',
      'club',
      'cudgel',
      'dagger',
      'short-sword',
      'short-spear',
      'spear',
    ],

    typicalAge: { min: 33, max: null },
  },

  'men-of-bree': {
    blessing: 'bree-blood',
    standard: 'common',

    attributeSets: [
      { strength: 2, heart: 5, wits: 7 },
      { strength: 3, heart: 4, wits: 7 },
      { strength: 3, heart: 5, wits: 6 },
      { strength: 4, heart: 4, wits: 6 },
      { strength: 4, heart: 5, wits: 5 },
      { strength: 2, heart: 6, wits: 6 },
    ],

    base: { endurance: 20, hope: 10, parry: 10 },

    skills: {
      awe: 0,
      athletics: 1,
      awareness: 1,
      hunting: 1,
      song: 1,
      craft: 2,
      enhearten: 2,
      travel: 1,
      insight: 2,
      healing: 0,
      courtesy: 3,
      battle: 0,
      persuade: 2,
      stealth: 1,
      scan: 1,
      explore: 1,
      riddle: 2,
      lore: 0,
    },

    favouredOptions: ['insight', 'riddle'],

    combatOptions: ['axes', 'spears'],

    features: [
      'cunning',
      'fair-spoken',
      'faithful',
      'generous',
      'inquisitive',
      'patient',
      'rustic',
      'true-hearted',
    ],

    eyeAwarenessBase: 0,

    forbiddenGear: [],

    allowedWeapons: null,

    typicalAge: { min: null, max: 39 },
  },

  'rangers-of-the-north': {
    blessing: 'kings-of-men',
    standard: 'frugal',

    attributeSets: [
      { strength: 7, heart: 5, wits: 2 },
      { strength: 7, heart: 4, wits: 3 },
      { strength: 6, heart: 5, wits: 3 },
      { strength: 6, heart: 4, wits: 4 },
      { strength: 5, heart: 5, wits: 4 },
      { strength: 6, heart: 6, wits: 2 },
    ],

    base: { endurance: 20, hope: 6, parry: 14 },

    skills: {
      awe: 1,
      athletics: 2,
      awareness: 2,
      hunting: 2,
      song: 0,
      craft: 0,
      enhearten: 0,
      travel: 2,
      insight: 0,
      healing: 2,
      courtesy: 0,
      battle: 2,
      persuade: 0,
      stealth: 2,
      scan: 1,
      explore: 2,
      riddle: 0,
      lore: 2,
    },

    favouredOptions: ['hunting', 'lore'],

    combatOptions: ['spears', 'swords'],

    features: [
      'bold',
      'honourable',
      'secretive',
      'stern',
      'subtle',
      'swift',
      'tall',
      'true-hearted',
    ],

    eyeAwarenessBase: 2,

    forbiddenGear: [],

    allowedWeapons: null,

    typicalAge: { min: 20, max: 50 },
  },
};

export const TOR_CALLINGS = [
  'captain',
  'champion',
  'messenger',
  'scholar',
  'treasure-hunter',
  'warden',
] as const;
export type TorCalling = (typeof TOR_CALLINGS)[number];

export interface TorCallingData {
  /** Elige 2 de estas 3 habilidades como Favorecidas. */
  favouredOptions: readonly [TorSkill, TorSkill, TorSkill];
  feature: TorFeature;
  shadowPath: string;
  /** Defectos del Sendero de la Sombra, en orden. */
  flaws: readonly string[];
}

export const TOR_CALLING_DATA: Readonly<Record<TorCalling, TorCallingData>> = {
  captain: {
    favouredOptions: ['battle', 'enhearten', 'persuade'],
    feature: 'leadership',
    shadowPath: 'lure-of-power',
    flaws: ['resentful', 'arrogant', 'overconfident', 'tyrannical'],
  },

  champion: {
    favouredOptions: ['athletics', 'awe', 'hunting'],
    feature: 'enemy-lore',
    shadowPath: 'curse-of-vengeance',
    flaws: ['spiteful', 'brutal', 'cruel', 'murderous'],
  },

  messenger: {
    favouredOptions: ['courtesy', 'song', 'travel'],
    feature: 'folk-lore',
    shadowPath: 'wandering-madness',
    flaws: ['idle', 'forgetful', 'uncaring', 'cowardly'],
  },

  scholar: {
    favouredOptions: ['craft', 'lore', 'riddle'],
    feature: 'rhymes-of-lore',
    shadowPath: 'lure-of-secrets',
    flaws: ['haughty', 'scornful', 'scheming', 'traitorous'],
  },

  'treasure-hunter': {
    favouredOptions: ['explore', 'scan', 'stealth'],
    feature: 'burglary',
    shadowPath: 'dragon-sickness',
    flaws: ['grasping', 'mistrustful', 'deceitful', 'thieving'],
  },

  warden: {
    favouredOptions: ['awareness', 'healing', 'insight'],
    feature: 'shadow-lore',
    shadowPath: 'path-of-despair',
    flaws: ['troubled', 'wavering', 'guilt-ridden', 'fearful'],
  },
};

/** Tipos de enemigo para el rasgo «Conocimiento del enemigo» del Campeón. */
export const TOR_ENEMY_TYPES = [
  'evil-men',
  'orcs',
  'spiders',
  'trolls',
  'wargs',
  'undead',
] as const;
export type TorEnemyType = (typeof TOR_ENEMY_TYPES)[number];

/** Virtudes generales: las únicas disponibles al crear el héroe. */
export const TOR_GENERAL_VIRTUES = [
  'confidence',
  'dour-handed',
  'hardiness',
  'mastery',
  'nimbleness',
  'prowess',
] as const;
export type TorGeneralVirtue = (typeof TOR_GENERAL_VIRTUES)[number];

/** Virtudes culturales (desde SABIDURÍA 2). */
export const TOR_CULTURAL_VIRTUES = {
  bardings: [
    'cram',
    'dragon-slayer',
    'dwarf-friend',
    'fierce-shot',
    'high-destiny',
    'the-language-of-birds',
  ],

  'dwarves-of-durins-folk': [
    'baruk-khazad',
    'broken-spells',
    'dark-for-dark-business',
    'durins-way',
    'stone-hard',
    'untameable-spirit',
  ],

  'elves-of-lindon': [
    'against-the-unseen',
    'deadly-archery',
    'elbereth-gilthoniel',
    'elvish-dreams',
    'gleam-of-wrath',
    'memory-of-ancient-days',
  ],

  'hobbits-of-the-shire': [
    'art-of-disappearing',
    'brave-at-a-pinch',
    'small-folk',
    'sure-at-the-mark',
    'three-is-company',
    'tough-as-old-tree-roots',
  ],

  'men-of-bree': [
    'bree-pony',
    'defiance',
    'desperate-courage',
    'friendly-and-familiar',
    'strange-as-news-from-bree',
    'the-art-of-smoking',
  ],

  'rangers-of-the-north': [
    'endurance-of-the-ranger',
    'foresight-of-their-kindred',
    'heir-of-arnor',
    'royalty-revealed',
    'strength-of-will',
    'ways-of-the-wild',
  ],
} as const satisfies Readonly<Record<TorCulture, readonly string[]>>;
export type TorCulturalVirtue = (typeof TOR_CULTURAL_VIRTUES)[TorCulture][number];

/** Todas las Virtudes: las seis generales y las seis de cada cultura. */
export const TOR_VIRTUES = [
  ...TOR_GENERAL_VIRTUES,
  ...TOR_CULTURAL_VIRTUES.bardings,
  ...TOR_CULTURAL_VIRTUES['dwarves-of-durins-folk'],
  ...TOR_CULTURAL_VIRTUES['elves-of-lindon'],
  ...TOR_CULTURAL_VIRTUES['hobbits-of-the-shire'],
  ...TOR_CULTURAL_VIRTUES['men-of-bree'],
  ...TOR_CULTURAL_VIRTUES['rangers-of-the-north'],
] as const;
export type TorVirtue = (typeof TOR_VIRTUES)[number];

export const isGeneralVirtue = (virtue: string): virtue is TorGeneralVirtue =>
  (TOR_GENERAL_VIRTUES as readonly string[]).includes(virtue);

export const TOR_REWARDS = [
  'close-fitting',
  'cunning-make',
  'fell',
  'grievous',
  'keen',
  'reinforced',
] as const;
export type TorReward = (typeof TOR_REWARDS)[number];

export const TOR_REWARD_TARGETS: Readonly<
  Record<TorReward, readonly ('weapon' | 'armour' | 'helm' | 'shield')[]>
> = {
  'close-fitting': ['armour', 'helm'],
  'cunning-make': ['armour', 'helm', 'shield'],
  fell: ['weapon'],
  grievous: ['weapon'],
  keen: ['weapon'],
  reinforced: ['shield'],
};
