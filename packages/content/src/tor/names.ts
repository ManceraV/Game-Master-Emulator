/**
 * Nombres es/en de The One Ring (culturas, habilidades, equipo…) y descripciones breves con
 * redacción propia (política D1, docs/07). Generado desde el spec de content-private; editar aquí.
 */
import type { Locale } from '../locale.ts';

export const TOR_NAME_GROUPS = [
  'skills',
  'cultures',
  'blessings',
  'callings',
  'shadowPaths',
  'flaws',
  'features',
  'weapons',
  'armour',
  'shields',
  'standards',
  'virtues',
  'rewards',
  'attributes',
  'proficiencies',
  'enemyTypes',
  'patrons',
  'regions',
  'huntModifiers',
  'tellingChances',
  'journeyEvents',
  'loreColumns',
  'skillGroups',
  'rollKinds',
  'shadowSources',
  'modes',
  'phases',
  'degrees',
  'risks',
  'specialSuccesses',
  'strider',
  'stances',
  'combatTasks',
  'combatSpecials',
  'adversaries',
  'fellAbilities',
  'foeAttacks',
  'foePools',
  'combatOutcomes',
  'wounds',
  'milestones',
  'undertakings',
  'songKinds',
  'councilResistances',
  'councilAttitudes',
  'councilOutcomes',
  'bouts',
  'journeyRoles',
  'focusHarms',
  'groupEvents',
  'rests',
  'harmSources',
  'harmLevels',
] as const;
export type TorNameGroup = (typeof TOR_NAME_GROUPS)[number];

/** `[nombre, descripción]`; la descripción puede estar vacía. */
type Entry = readonly [name: string, description: string];
type Table = { readonly [G in TorNameGroup]: Readonly<Record<string, Entry>> };

const EN: Table = {
  skills: {
    awe: ['Awe', 'Making a strong first impression that inspires wonder, respect or fear.'],
    athletics: ['Athletics', 'Running, jumping, climbing, swimming and other physical feats.'],
    awareness: ['Awareness', 'Noticing the unexpected or hidden without actively looking for it.'],
    hunting: ['Hunting', 'Tracking, trapping and pursuing quarry through the wild.'],
    song: ['Song', 'Reciting, singing, playing music and composing new works.'],
    craft: ['Craft', 'Making or mending things by hand, from rafts to cart wheels.'],
    enhearten: [
      'Enhearten',
      'Stirring feelings in others, especially crowds, through example and conviction.',
    ],
    travel: [
      'Travel',
      'Enduring long journeys, reading maps and judging the road and its travellers.',
    ],
    insight: ['Insight', 'Reading the hidden motives and state of mind of other people.'],
    healing: ['Healing', 'Treating injuries and illness with remedies, herbs and bone setting.'],
    courtesy: ['Courtesy', 'Following the customs of polite behaviour to win a friendly footing.'],
    battle: ['Battle', 'Tactics and command when fighting groups of foes or leading troops.'],
    persuade: ['Persuade', 'Convincing others with reasoned argument and eloquence.'],
    stealth: ['Stealth', 'Hiding, moving quietly and shadowing others unnoticed.'],
    scan: ['Scan', 'Actively searching an area, a text or a crowd for something specific.'],
    explore: ['Explore', 'Finding the way, shelter and safe paths through unfamiliar wild land.'],
    riddle: [
      'Riddle',
      'Deduction from scattered clues, and speaking guardedly without revealing too much.',
    ],
    lore: ['Lore', 'Knowledge of history, legends, places and genealogies.'],
  },
  cultures: {
    bardings: [
      'Bardings',
      "Northmen of Dale, rebuilt after Smaug's death and grown rich through trade.",
    ],
    'dwarves-of-durins-folk': [
      "Dwarves of Durin's Folk",
      'Proud, secretive Dwarves whose kingdom under the Lonely Mountain has been restored.',
    ],
    'elves-of-lindon': [
      'Elves of Lindon',
      'Firstborn of the Grey Havens, wise and ageless but fading from Middle-earth.',
    ],
    'hobbits-of-the-shire': [
      'Hobbits of the Shire',
      'Small, merry, tradition-loving folk, a few of whom now slip away for adventures.',
    ],
    'men-of-bree': [
      'Men of Bree',
      'Independent, cheerful villagers living where the old roads of Eriador meet.',
    ],
    'rangers-of-the-north': [
      'Rangers of the North',
      'Last Dúnedain of Arnor, who secretly guard Eriador against the servants of Sauron.',
    ],
  },
  blessings: {
    'stout-hearted': ['Stout-hearted', 'Your VALOUR rolls are Favoured.'],
    redoubtable: [
      'Redoubtable',
      'Halve the Load of the armour and helm you wear, rounding up; shields are not affected.',
    ],
    'elven-skill': [
      'Elven-skill',
      'If you are not Miserable, spend 1 Hope to turn a Skill roll into a Magical success.',
    ],
    'hobbit-sense': [
      'Hobbit-sense',
      'Your WISDOM rolls are Favoured and you gain (1d) on Shadow Tests against Greed.',
    ],
    'bree-blood': [
      'Bree-blood',
      'Each Man of Bree in the Company raises the Fellowship rating by 1.',
    ],
    'kings-of-men': ['Kings of Men', 'Add 1 point to one Attribute of your choice.'],
  },
  callings: {
    captain: [
      'Captain',
      'A leader who guides others in dark times and wants to be followed out of trust.',
    ],
    champion: ['Champion', 'A warrior who believes the Shadow must be beaten by strength of arms.'],
    messenger: [
      'Messenger',
      'A traveller who carries tidings and warnings between the scattered Free Peoples.',
    ],
    scholar: ['Scholar', 'A lover of learning for whom old maps, songs and lore light the way.'],
    'treasure-hunter': [
      'Treasure Hunter',
      'A seeker of lost hoards and heirlooms in monster-haunted ruins.',
    ],
    warden: [
      'Warden',
      'A sworn protector of the helpless who keeps watch beyond the fences of civilised lands.',
    ],
  },
  shadowPaths: {
    'lure-of-power': [
      'Lure of Power',
      'Authority tempts the hero to mistake self-aggrandisement for the good of those led.',
    ],
    'curse-of-vengeance': [
      'Curse of Vengeance',
      'The hero grows ever quicker to answer slights and thwarted will with violence.',
    ],
    'wandering-madness': [
      'Wandering-madness',
      'Always on the road, the hero risks never finding a place worth fighting for.',
    ],
    'lure-of-secrets': [
      'Lure of Secrets',
      'The thirst for hidden knowledge breeds contempt for the ignorant and malicious use of lore.',
    ],
    'dragon-sickness': [
      'Dragon-sickness',
      "Love of riches narrows the hero's world down to guarding possessions.",
    ],
    'path-of-despair': [
      'Path of Despair',
      'Self-doubt about being strong enough to protect the weak eats at the hero.',
    ],
  },
  flaws: {
    resentful: ['Resentful', 'Bitter towards those they lead, sure their wisdom goes unseen.'],
    arrogant: ['Arrogant', 'Seizes every chance to show their own importance and belittle others.'],
    overconfident: [
      'Overconfident',
      'Blind to their own limits; goes ahead whatever it costs others.',
    ],
    tyrannical: [
      'Tyrannical',
      'Turns their wishes into a just cause and treats any doubt as betrayal.',
    ],
    spiteful: ['Spiteful', 'Answers real or imagined slights with cutting rudeness.'],
    brutal: ['Brutal', 'Reacts to provocation with violence and little restraint.'],
    cruel: ['Cruel', 'Indifferent to the pain they cause; needlessly savage with enemies.'],
    murderous: ['Murderous', 'Sees killing as a natural way to get what they want.'],
    idle: ['Idle', 'Hard to stir into action and easily distracted.'],
    forgetful: ['Forgetful', 'Lost in thought, forgets duties, promises and details.'],
    uncaring: ['Uncaring', 'Little moved by the needs and troubles of others.'],
    cowardly: ['Cowardly', 'Shrinks from danger and leaves others to face it.'],
    haughty: ['Haughty', 'Rejects the advice and help of others.'],
    scornful: ['Scornful', 'Mocks the ideas of others and treats them with disdain.'],
    scheming: [
      'Scheming',
      'Keeps their thoughts to themselves and follows only their own judgement.',
    ],
    traitorous: ['Traitorous', 'Ready to sell out companions for knowledge or advantage.'],
    grasping: ['Grasping', 'Hoards gold and treasures just for the sake of having them.'],
    mistrustful: ['Mistrustful', 'Sees hidden motives even in the advice of friends.'],
    deceitful: ['Deceitful', 'Lies and schemes without shame to get their way.'],
    thieving: ['Thieving', 'Takes whatever they desire, as if it were theirs by right.'],
    troubled: ['Troubled', 'Weighed down by worries that cloud every decision.'],
    wavering: ['Wavering', 'Cannot settle on a choice and hesitates between options.'],
    'guilt-ridden': ['Guilt-ridden', 'Remorse for past failures makes them shun any bold course.'],
    fearful: [
      'Fearful',
      'So beset by fears that they will not risk themselves or their loved ones.',
    ],
  },
  features: {
    bold: ['Bold', 'Trusts their own abilities and readily faces danger.'],
    cunning: ['Cunning', 'Has a sharp wit and uses it to their advantage.'],
    eager: ['Eager', 'Gets excited and impatient when something catches their interest.'],
    faithful: ['Faithful', 'Steadfastly loyal to chosen ideals and people.'],
    fair: ['Fair', 'Found attractive even by other folks.'],
    'fair-spoken': ['Fair-spoken', 'Pleasant, respectful speech that rarely offends.'],
    fierce: ['Fierce', 'Can let a savage side loose when provoked.'],
    generous: ['Generous', 'Gives freely and minds the needs of others.'],
    honourable: ['Honourable', 'Acts fairly and does what is right.'],
    inquisitive: ['Inquisitive', 'Easily curious, and hard to fool with appearances.'],
    'keen-eyed': ['Keen-eyed', 'Has sharper eyesight than most.'],
    lordly: ['Lordly', 'A dignified bearing that commands respect.'],
    merry: ['Merry', 'Hard to discourage; finds light in dark times.'],
    patient: ['Patient', 'Slow to anger and bears delays and hardship calmly.'],
    proud: ['Proud', "Holds their own or their people's deeds in high esteem."],
    rustic: ['Rustic', 'Simple, even uncouth ways, with down-to-earth judgement.'],
    secretive: ['Secretive', 'Keeps thoughts and intentions hidden, especially from outsiders.'],
    stern: ['Stern', 'Severe in manner, speech and bearing.'],
    subtle: ['Subtle', 'Reaches goals by crafty, indirect means.'],
    swift: ['Swift', 'Moves fast and acts quickly.'],
    tall: ['Tall', 'Towers over most of their folk.'],
    'true-hearted': ['True-hearted', 'Sincere; words and deeds show honest intent.'],
    wary: ['Wary', 'Always watchful of surroundings and of strangers.'],
    wilful: ['Wilful', 'Firm-minded; acts on their own judgement.'],
    leadership: ['Leadership', 'Others naturally look to this hero for direction under pressure.'],
    'enemy-lore': [
      'Enemy-lore',
      'Knows the habits, strengths and weaknesses of one chosen kind of enemy.',
    ],
    'folk-lore': [
      'Folk-lore',
      'Knows customs, beliefs, stories and a smattering of the tongues of the Free Peoples.',
    ],
    'rhymes-of-lore': [
      'Rhymes of Lore',
      'Remembers the old mnemonic verses that preserve forgotten history.',
    ],
    burglary: ['Burglary', 'Picking pockets and locks and getting into guarded places.'],
    'shadow-lore': [
      'Shadow-lore',
      'Perceives the dark thread that links the evils of Middle-earth.',
    ],
  },
  weapons: {
    dagger: ['Dagger', ''],
    cudgel: ['Cudgel', ''],
    club: ['Club', ''],
    'short-sword': ['Short Sword', ''],
    sword: ['Sword', ''],
    'long-sword': ['Long Sword', ''],
    'short-spear': ['Short Spear', ''],
    spear: ['Spear', ''],
    'great-spear': ['Great Spear', ''],
    axe: ['Axe', ''],
    'long-hafted-axe': ['Long-hafted Axe', ''],
    'great-axe': ['Great Axe', ''],
    mattock: ['Mattock', ''],
    bow: ['Bow', ''],
    'great-bow': ['Great Bow', ''],
  },
  armour: {
    'leather-shirt': ['Leather Shirt', ''],
    'leather-corslet': ['Leather Corslet', ''],
    'mail-shirt': ['Mail-shirt', ''],
    'coat-of-mail': ['Coat of Mail', ''],
    helm: ['Helm', ''],
  },
  shields: {
    buckler: ['Buckler', ''],
    shield: ['Shield', ''],
    'great-shield': ['Great Shield', ''],
  },
  standards: {
    poor: ['Poor', ''],
    frugal: ['Frugal', ''],
    common: ['Common', ''],
    prosperous: ['Prosperous', ''],
    rich: ['Rich', ''],
    'very-rich': ['Very Rich', ''],
  },
  virtues: {
    confidence: ['Confidence', 'Raise your maximum Hope by 2.'],
    'dour-handed': [
      'Dour-handed',
      'In combat, add +1 to your STRENGTH for a Heavy Blow and +1 to the Feat die number for a Pierce.',
    ],
    hardiness: ['Hardiness', 'Raise your maximum Endurance by 2.'],
    mastery: ['Mastery', 'Choose two Skills and make them Favoured.'],
    nimbleness: ['Nimbleness', 'Raise your Parry by 1.'],
    prowess: ['Prowess', 'Lower one Attribute TN of your choice by 1.'],
    cram: [
      'Cram',
      'Gain 1 less Fatigue from each Journey Event; on a Short Rest the whole Company regains extra Endurance equal to your WISDOM.',
    ],
    'dragon-slayer': [
      'Dragon-slayer',
      'Your attack rolls are Favoured against creatures with Might 2 or more.',
    ],
    'dwarf-friend': [
      'Dwarf-friend',
      'With a Dwarf Fellowship Focus, both of you in Defensive stance can Protect Companion for each other as a secondary action; Dwarves are Friendly to you in councils.',
    ],
    'fierce-shot': [
      'Fierce Shot',
      "When you score a Piercing Blow with a ranged attack, the target's Protection roll is Ill-favoured.",
    ],
    'high-destiny': [
      'High Destiny',
      'Once only, a wound that would kill you leaves you Wounded but alive instead, and your maximum Hope rises by 2.',
    ],
    'the-language-of-birds': [
      'The Language of Birds',
      'You can talk with birds through Skill rolls; outdoors, once per Combat, Council or Journey, you may be Inspired on one roll.',
    ],
    'baruk-khazad': [
      'Baruk Khazâd!',
      'Once per combat in Forward stance, your attack roll is Favoured and you may Intimidate Foe as a secondary action.',
    ],
    'broken-spells': [
      'Broken Spells',
      'Mark one STRENGTH, one HEART and one WITS Skill; with any of them you may spend 1 Hope for a Magical success.',
    ],
    'dark-for-dark-business': [
      'Dark for Dark Business',
      'In the dark (at night or underground) you are Inspired on all rolls.',
    ],
    'durins-way': ["Durin's Way", '+2 Parry when fighting underground or in cramped quarters.'],
    'stone-hard': ['Stone-hard', 'Your Protection rolls are Favoured while you are not Miserable.'],
    'untameable-spirit': [
      'Untameable Spirit',
      '+1 maximum Hope and (1d) on Shadow Tests against Sorcery.',
    ],
    'against-the-unseen': [
      'Against the Unseen',
      'Shadow Tests against Dread are Favoured, with an extra (1d) when the source is a spirit, ghost or possessed creature.',
    ],
    'deadly-archery': [
      'Deadly Archery',
      'With a Bow (not a Great Bow) in Rearward stance, you may Prepare Shot as a secondary action.',
    ],
    'elbereth-gilthoniel': [
      'Elbereth Gilthoniel!',
      '+1 maximum Hope; in each Adventuring Phase you may become Inspired on a number of rolls equal to your WISDOM.',
    ],
    'elvish-dreams': [
      'Elvish Dreams',
      'You need no sleep if you can do simple repetitive tasks, and a Short Rest counts as a Prolonged Rest for you.',
    ],
    'gleam-of-wrath': [
      'Gleam of Wrath',
      'A successful attack also costs the adversary 1 Hate or Resolve, plus 1 per Success icon.',
    ],
    'memory-of-ancient-days': [
      'Memory of Ancient Days',
      'Journey Events targeting you are rolled as if in a Border Land (two Feat dice, keep the best).',
    ],
    'art-of-disappearing': [
      'Art of Disappearing',
      'Given any chance to hide, roll STEALTH; with at least one Success icon you can spend one to vanish from sight.',
    ],
    'brave-at-a-pinch': [
      'Brave at a Pinch',
      'While Miserable, Weary or Wounded you are Inspired on all rolls.',
    ],
    'small-folk': [
      'Small Folk',
      '+2 Parry in close combat against bigger creatures, and Rearward stance needs only one companion in a close combat stance.',
    ],
    'sure-at-the-mark': [
      'Sure at the Mark',
      'All your ranged attacks are Favoured; a thrown stone scores a Piercing Blow on a Gandalf rune, with Injury 12.',
    ],
    'three-is-company': [
      'Three is Company',
      "+1 to the Company's Fellowship rating, and you may choose a second Fellowship Focus.",
    ],
    'tough-as-old-tree-roots': [
      'Tough as Old Tree-roots',
      'Roll two Feat dice and keep the best for wound severity, and double your STRENGTH for Endurance recovered when resting.',
    ],
    'bree-pony': [
      'Bree-pony',
      '+1 maximum Hope and a loyal pony with Vigour 4 whatever your Standard of Living.',
    ],
    defiance: [
      'Defiance',
      'After each Combat, if not Wounded or Miserable, recover Endurance equal to the higher of HEART or VALOUR.',
    ],
    'desperate-courage': [
      'Desperate Courage',
      'When you spend Hope on a roll, you may also take 1 Shadow to be Inspired on it.',
    ],
    'friendly-and-familiar': [
      'Friendly and Familiar',
      '+1 to the maximum number of Skill rolls you may make in a council, and folk you meet are always Friendly to you.',
    ],
    'strange-as-news-from-bree': [
      'Strange as News from Bree',
      'In any Fellowship Phase, a successful INSIGHT or RIDDLE roll earns a rumour from the Loremaster.',
    ],
    'the-art-of-smoking': ['The Art of Smoking', 'Whenever you regain Hope, regain 1 extra point.'],
    'endurance-of-the-ranger': [
      'Endurance of the Ranger',
      'In leather armour or no armour, and with no shield, you never gain Fatigue on journeys.',
    ],
    'foresight-of-their-kindred': [
      'Foresight of their Kindred',
      "WISDOM times per Adventuring Phase, you or a companion may reroll all dice of one roll, including an adversary's roll against them.",
    ],
    'heir-of-arnor': [
      'Heir of Arnor',
      'With the Loremaster, create a family Marvellous Artefact or a Famous Weapon with one Enchanted Reward (p161); it passes to your heir.',
    ],
    'royalty-revealed': [
      'Royalty Revealed',
      'Once per combat in Open stance, Rally Comrades as a secondary action; the whole Company is Inspired on all rolls next round.',
    ],
    'strength-of-will': ['Strength of Will', 'Gain (1d) on Shadow Tests against Dread.'],
    'ways-of-the-wild': [
      'Ways of the Wild',
      'Spend 1 Hope for a Magical success on EXPLORE, HUNTING or TRAVEL rolls, and you may hold more than one journey role.',
    ],
  },
  rewards: {
    'close-fitting': [
      'Close-fitting',
      'Add +2 to the result of Protection rolls made while wearing this armour or helm.',
    ],
    'cunning-make': ['Cunning Make', "Lower the item's Load by 2, to a minimum of 0."],
    fell: [
      'Fell',
      "Raise the weapon's Injury by 2; a 1-or-2-handed weapon raises both Injury values.",
    ],
    grievous: ['Grievous', "Raise the weapon's Damage by 1."],
    keen: [
      'Keen',
      'Attacks with this weapon also score a Piercing Blow on a Feat die result of 9.',
    ],
    reinforced: ['Reinforced', "Raise the shield's Parry bonus by 1."],
  },
  attributes: {
    strength: ['Strength', 'Body, endurance and grit.'],
    heart: ['Heart', 'Spirit, warmth and courage.'],
    wits: ['Wits', 'Perception, cleverness and memory.'],
  },
  proficiencies: {
    axes: ['Axes', ''],
    bows: ['Bows', ''],
    spears: ['Spears', ''],
    swords: ['Swords', ''],
    brawling: ['Brawling', 'Any hero can use it; it never improves.'],
  },
  enemyTypes: {
    'evil-men': ['Evil Men', ''],
    orcs: ['Orcs', ''],
    spiders: ['Spiders', ''],
    trolls: ['Trolls', ''],
    wargs: ['Wargs', ''],
    undead: ['Undead', ''],
  },
  patrons: {
    balin: ['Balin, son of Fundin', 'Suits Captains and Champions. +1 Fellowship.'],
    bilbo: ['Bilbo Baggins', 'Suits Treasure Hunters and Scholars. +2 Fellowship.'],
    cirdan: ['Círdan the Shipwright', 'Suits Messengers and Scholars. +1 Fellowship.'],
    gandalf: ['Gandalf the Grey', 'Suits Messengers and Captains. +2 Fellowship.'],
    gilraen: ['Gilraen the Fair', 'Suits Wardens and Champions. No Fellowship bonus.'],
    'tom-and-goldberry': [
      'Tom Bombadil and Lady Goldberry',
      'Suits Wardens and Treasure Hunters. +2 Fellowship.',
    ],
  },
  regions: {
    border: ['Border Land', 'Settled edges; travel is gentler. Hunt threshold 18.'],
    wild: ['Wild Land', 'Untamed country. Hunt threshold 16.'],
    dark: ['Dark Land', 'Lands under the Shadow. Hunt threshold 14.'],
  },
  huntModifiers: {
    'wizard-blessing': ["Wizard's blessing", 'A wise protector hides the Company: +4.'],
    discreet: ['Travelling discreetly', 'The Company avoids notice: +2.'],
    'great-renown': ['Great renown', 'Their deeds are known far and wide: −2.'],
    'enemy-searching': ['The Enemy is searching', 'Servants of the Shadow are on their trail: −4.'],
  },
  tellingChances: {
    certain: ['Certain', 'Yes on 1 or more.'],
    likely: ['Likely', 'Yes on 4 or more.'],
    middling: ['Middling', 'Yes on 6 or more.'],
    doubtful: ['Doubtful', 'Yes on 8 or more.'],
    unthinkable: ['Unthinkable', 'Yes on 10 or more.'],
  },
  journeyEvents: {
    'terrible-misfortune': ['Terrible Misfortune', 'If the roll fails, the hero is Wounded.'],
    despair: ['Despair', 'If the roll fails, gain 2 Shadow (Dread).'],
    'ill-choices': ['Ill Choices', 'If the roll fails, gain 1 Shadow (Dread).'],
    mishap: [
      'Mishap',
      'If the roll fails, the journey takes 1 more day and you gain 1 more Fatigue.',
    ],
    'short-cut': ['Short Cut', 'If the roll succeeds, the journey takes 1 day less.'],
    'chance-meeting': [
      'Chance-meeting',
      'If the roll succeeds, no Fatigue and a friendly meeting.',
    ],
    'joyful-sight': ['Joyful Sight', 'If the roll succeeds, regain 1 Hope.'],
  },
  loreColumns: {
    action: ['Action', 'What is being done.'],
    aspect: ['Aspect', 'How it looks or feels.'],
    focus: ['Focus', 'What it is about.'],
  },
  skillGroups: {
    personality: ['Personality', ''],
    movement: ['Movement', ''],
    perception: ['Perception', ''],
    survival: ['Survival', ''],
    custom: ['Custom', ''],
    vocation: ['Vocation', ''],
  },
  rollKinds: {
    skill: ['Skill roll', ''],
    combat: ['Attack', ''],
    valour: ['Valour roll', ''],
    wisdom: ['Wisdom roll', ''],
    protection: ['Protection roll', ''],
    shadow: ['Shadow test', ''],
  },
  shadowSources: {
    dread: ['Dread', 'Tested with VALOUR.'],
    greed: ['Greed', 'Tested with WISDOM.'],
    sorcery: ['Sorcery', 'Tested with WISDOM.'],
    misdeed: ['Misdeed', 'Cannot be tested: it comes from the hero’s own acts.'],
  },
  modes: {
    solo: [
      'Solo (Strider Mode)',
      'One hero: TN 18 − attribute, 15 experience points, Fellowship 3.',
    ],
    pair: ['Pair (Strider Mode)', 'Two heroes: Strider rules, taking turns on journey events.'],
    company: [
      'Company',
      'Three or four heroes: core rules (TN 20 − attribute, 10 points, Fellowship = heroes).',
    ],
  },
  phases: {
    adventuring: ['Adventuring Phase', ''],
    fellowship: ['Fellowship Phase', 'Rest and recovery; the Eye stops counting.'],
  },
  degrees: {
    success: ['Success', ''],
    great: ['Great success', ''],
    extraordinary: ['Extraordinary success', ''],
    failure: ['Failure', ''],
  },
  risks: {
    standard: [
      'Standard',
      'If it fails: it simply fails, or it succeeds with a setback (your call).',
    ],
    hazardous: ['Hazardous', 'If it fails: it fails and a new problem turns up.'],
    foolish: ['Foolish', 'If it fails: disaster. Something grave happens and nothing can stop it.'],
  },
  specialSuccesses: {
    insight: ['Learn something', 'You find out something more, even beyond the task at hand.'],
    quiet: ['Unnoticed', 'You do it silently, without drawing attention.'],
    haste: ['Quicker', 'It takes about half the time.'],
    influence: ['Reach further', 'It affects one more person or group.'],
    extra: ['One more success', 'If the task needs several successes, this one counts double.'],
    rescue: ['Cover a companion', 'If several heroes rolled, one who failed succeeds instead.'],
  },
  strider: {
    strider: [
      'Strider',
      'Extra feature in Strider Mode: Inspired on skill rolls while journeying.',
    ],
  },
  stances: {
    forward: [
      'Forward',
      '+1d on your attacks, but close attacks against you also gain 1d. Task: Intimidate Foe.',
    ],
    open: ['Open', 'No modifiers. Task: Rally Comrades.'],
    defensive: [
      'Defensive',
      'You lose 1d per foe engaged with you; close attacks against you lose 1d. Task: Protect Companion.',
    ],
    rearward: [
      'Rearward',
      'Ranged weapons only, and only ranged attacks reach you. Needs two companions in close combat per hero at the back. Task: Prepare Shot.',
    ],
    skirmish: [
      'Skirmish',
      'Strider Mode only. You shoot with 1d less and close attacks against you lose 1d. Task: Gain Ground.',
    ],
  },
  combatTasks: {
    'intimidate-foe': [
      'Intimidate Foe',
      'AWE from Forward: foes of Might 1 (2 with one icon, all with two) make their next attack Weary.',
    ],
    'rally-comrades': [
      'Rally Comrades',
      'ENHEARTEN from Open, one hero per round: next round Forward attacks gain 1d (Open too with one icon, Defensive with two).',
    ],
    'protect-companion': [
      'Protect Companion',
      'BATTLE from Defensive: the next attack on a companion in close combat loses 1d, plus 1d per icon.',
    ],
    'prepare-shot': [
      'Prepare Shot',
      'SCAN from Rearward: your next ranged attack gains 1d, plus 1d per icon.',
    ],
    'gain-ground': [
      'Gain Ground',
      'ATHLETICS or SCAN from Skirmish: your next ranged attack gains 1d, plus 1d per icon.',
    ],
    'dull-witted': [
      'Confuse the Troll',
      'RIDDLE from Forward against a Dull-witted troll: it loses 1 Hate, plus 1 per icon.',
    ],
  },
  combatSpecials: {
    'heavy-blow': [
      'Heavy Blow',
      'Add your STRENGTH to the damage (the adversary adds its Attribute Level).',
    ],
    'fend-off': ['Fend Off', 'Raise your Parry this round: +1 axes, +2 swords, +3 spears.'],
    pierce: ['Pierce', 'Raise the Feat die: +1 swords, +2 bows, +3 spears (+2 for adversaries).'],
    'shield-thrust': [
      'Shield Thrust',
      'With a shield and STRENGTH above its Attribute Level, the foe loses 1d this round.',
    ],
    'break-shield': ['Break Shield', 'The hero’s shield is smashed and stops counting.'],
    seize: ['Seize', 'The hero is grabbed: Forward stance only and brawling attacks only.'],
    free: ['Break free', 'An icon spent to get loose from a seizing foe.'],
  },
  adversaries: {
    'southerner-champion': [
      'Southerner Champion',
      'A seasoned warrior from the southern lands who leads raiders.',
    ],
    'southerner-raider': [
      'Southerner Raider',
      'A hardened raider from the south, fierce in battle.',
    ],
    footpad: ['Footpad', 'A petty thief who strikes from hiding and runs when scared.'],
    'ruffian-chief': ['Ruffian Chief', 'Leader of a gang of thugs; his shouts stir them up.'],
    'highway-robber': ['Highway Robber', 'A slippery brigand who lurks by the roads.'],
    'great-orc-chief': ['Great Orc Chief', 'A huge orc warlord, strong and fast.'],
    'great-orc-bodyguard': [
      'Great Orc Bodyguard',
      'An elite orc that keeps fighting when it should fall.',
    ],
    'goblin-archer': ['Goblin Archer', 'A cowardly archer with poisoned arrows.'],
    'orc-chieftain': ['Orc Chieftain', 'An agile orc leader that leaps into the fray.'],
    'orc-guard': ['Orc Guard', 'A well-armoured orc sentry with sword and shield.'],
    'orc-soldier': ['Orc Soldier', 'A common orc warrior; it runs when spent and alone.'],
    'great-cave-troll': ['Great Cave-troll', 'A huge troll of the deeps with a hide like stone.'],
    'cave-troll-slinker': [
      'Cave-troll Slinker',
      'A smaller cave-troll that hunts alone in the dark.',
    ],
    'stone-troll-robber': [
      'Stone-troll Robber',
      'A cunning troll that prowls near settlements and hates Dwarves.',
    ],
    'stone-troll-chief': ['Stone-troll Chief', 'Leader of a band of stone-trolls.'],
    'barrow-wight': ['Barrow-wight', 'An evil spirit in an ancient tomb that casts sleep.'],
    'fell-wraith': ['Fell Wraith', 'Restless dead armed with old, pitted weapons.'],
    'marsh-dwellers': [
      'Marsh-dwellers',
      'Pale, shambling things that drag their victims into the water.',
    ],
    'wild-wolf': ['Wild Wolf', 'A hungry wolf of the wild, quick and leaping.'],
    'wolf-chieftain': ['Wolf Chieftain', 'Leader of the pack; its howl drives the others on.'],
    'hound-of-sauron': ['Hound of Sauron', 'A spirit in wolf shape whose bite festers.'],
  },
  fellAbilities: {
    'fierce-folk': ['Fierce Folk', 'Spend 1 Resolve: its attack gains 1d and is Favoured.'],
    craven: ['Craven', 'When intimidated, it also loses 1 Hate or Resolve.'],
    'craven-flee': [
      'Craven (flees)',
      'At the start of a round, with 0 Hate and nobody engaging it, it runs away.',
    ],
    'yell-of-triumph': [
      'Yell of Triumph',
      'Spend 1: every other foe of its kind in the fight regains 1.',
    ],
    'howl-of-triumph': ['Howl of Triumph', 'Spend 1: every other wolf in the fight regains 1.'],
    'snake-like-speed': [
      'Snake-like Speed',
      'When attacked, spend 1 to make the attack roll Ill-favoured.',
    ],
    'horrible-strength': [
      'Horrible Strength',
      'After a Piercing Blow, spend 1 Hate: the target’s Protection roll is Ill-favoured.',
    ],
    'hideous-toughness': [
      'Hideous Toughness',
      'Damage that would drop it to 0 Endurance becomes a Piercing Blow; if it survives, it is back to full Endurance.',
    ],
    'great-leap': ['Great Leap', 'Spend 1 Hate to attack a hero in any stance, Rearward included.'],
    'strike-fear': [
      'Strike Fear',
      'Spend 1 Hate: heroes who see it gain Shadow (Dread); those who fail the test cannot spend Hope for the rest of the fight.',
    ],
    'thick-hide': ['Thick Hide', 'Spend 1 Hate: +2d on a Protection roll.'],
    'denizen-of-the-dark': ['Denizen of the Dark', 'Its attacks are Favoured in darkness.'],
    'fear-of-fire': [
      'Fear of Fire',
      'Loses 1 Hate at the start of each round it fights someone carrying fire.',
    ],
    'hate-sunlight': ['Hate Sunlight', 'Loses 1 Hate at the start of each round in full sunlight.'],
    hatred: ['Hatred', 'Its attacks against the hated people are Favoured.'],
    'hatred-all': [
      'Hatred (all rolls)',
      'All its rolls against the hated people are Favoured, Protection included.',
    ],
    'deadly-wound': [
      'Deadly Wound',
      'Heroes it wounds roll the severity with an Ill-favoured Feat die.',
    ],
    'orc-poison': ['Orc-poison', 'A hero it wounds is also poisoned.'],
    'dreadful-spells': [
      'Dreadful Spells',
      'Spend 1 Hate: one hero gains 3 Shadow (Sorcery); failing the test or being Miserable puts them to sleep.',
    ],
    deathless: [
      'Deathless',
      'Spend 1 Hate to cancel a Wound, or to return to full Endurance instead of dropping to 0.',
    ],
    heartless: ['Heartless', 'Intimidate Foe does not affect it (except with a magical success).'],
    'dull-witted': [
      'Dull-witted',
      'From Forward stance a hero can confuse it with RIDDLE: it loses 1 Hate, plus 1 per icon.',
    ],
  },
  foeAttacks: {
    spear: ['Spear', ''],
    'long-hafted-axe': ['Long-hafted Axe', ''],
    axe: ['Axe', ''],
    'short-spear': ['Short Spear', ''],
    cudgel: ['Cudgel', ''],
    bow: ['Bow', ''],
    'short-sword': ['Short Sword', ''],
    'heavy-scimitar': ['Heavy Scimitar', ''],
    'broad-headed-spear': ['Broad-headed Spear', ''],
    'orc-axe': ['Orc-axe', ''],
    'bow-of-horn': ['Bow of Horn', ''],
    'jagged-knife': ['Jagged Knife', ''],
    scimitar: ['Scimitar', ''],
    crush: ['Crush', ''],
    bite: ['Bite', ''],
    club: ['Club', ''],
    'ancient-sword': ['Ancient Sword', ''],
    'chilling-touch': ['Chilling Touch', ''],
    'pitted-blade': ['Pitted Blade', ''],
    'cruel-spear': ['Cruel Spear', ''],
    claws: ['Claws', ''],
    fangs: ['Fangs', ''],
  },
  foePools: {
    hate: ['Hate', 'What drives servants of the Shadow; spent on fell abilities.'],
    resolve: ['Resolve', 'The will of evil Men; spent on fell abilities.'],
  },
  combatOutcomes: {
    victory: ['Victory', ''],
    escape: ['Escape', ''],
    defeat: ['Defeat', ''],
    parley: ['Parley', ''],
    other: ['Another ending', ''],
  },
  wounds: {
    moderate: ['Moderate injury', 'Heals once the fight is over.'],
    severe: ['Severe injury', 'Takes as many days to heal as the Feat die showed.'],
    grievous: ['Grievous injury', 'The hero drops to 0 Endurance and is dying.'],
    dying: ['Dying', 'A second wound: the hero is dying.'],
  },
  milestones: {
    'accept-patron-mission': [
      'Accept a patron’s mission',
      'A patron entrusts the Company with a task and it accepts. 1 Adventure point.',
    ],
    'achieve-personal-goal': [
      'Achieve a notable personal goal',
      'Only for the hero who achieves it. 1 Adventure point and 1 Skill point.',
    ],
    'complete-patron-mission': [
      'Complete a patron’s mission',
      '1 Adventure point and 1 Skill point.',
    ],
    'complete-meaningful-journey': [
      'Complete a meaningful journey',
      'The Company reaches the end of a journey that mattered. 2 Skill points.',
    ],
    'noteworthy-encounter': [
      'Face a Noteworthy Encounter',
      'A journey event turns into a scene with characters. 1 Skill point.',
    ],
    'reveal-location-or-discovery': [
      'Reveal an important place or discovery',
      '1 Adventure point.',
    ],
    'overcome-tricky-obstacle': ['Overcome a tricky obstacle', '1 Skill point.'],
    'participate-in-council': ['Take part in a Council', '1 Skill point.'],
    'survive-dangerous-combat': ['Survive a dangerous combat', '1 Adventure point.'],
    'face-revelation-episode': ['Face a Revelation Episode', '1 Adventure point.'],
  },
  undertakings: {
    'gather-rumours': [
      'Gather Rumours',
      'Listen for news and old tales to find a lead for the next adventure; here the Lore Table gives the rumour. Free with a Warden.',
    ],
    'heal-scars': ['Heal Scars', 'Yule only: spend 5 Adventure points to remove 1 Shadow scar.'],
    'meet-patron': [
      'Meet Patron',
      'Visit one of the Company’s great allies, who may ask for help or offer a task; the Company can take them as patron. Free with a Messenger.',
    ],
    'ponder-maps': [
      'Ponder Storied and Figured Maps',
      'Study maps and old scrolls: +1 to the Feat die of journey events until the next Fellowship Phase. Free with a Scholar.',
    ],
    'raise-heir': [
      'Raise an Heir',
      'Yule only: put up to 5 Treasure and as many Adventure points into an heir’s reserve. At 10 the heir can take over; 20 at most.',
    ],
    'recount-story': [
      'Recount a Story',
      'Yule only: tell one of your adventures and swap a Distinctive Feature for a quality you showed in it.',
    ],
    'strengthen-fellowship': [
      'Strengthen Fellowship',
      '+1 to the Fellowship rating until the next Fellowship Phase. Free with a Captain.',
    ],
    'study-magical-items': [
      'Study Magical Items',
      'Learn all there is to know about the marvellous items the Company carries. Free with a Treasure Hunter.',
    ],
    'write-a-song': [
      'Write a Song',
      'Compose a lay, a song of victory or a walking-song for the Company’s list. Free with a Champion.',
    ],
  },
  songKinds: {
    lay: ['Lay', 'For councils.'],
    victory: ['Song of Victory', 'For combat.'],
    walking: ['Walking-song', 'For journeys.'],
  },
  councilResistances: {
    '3': ['Reasonable request', 'Something the audience can grant without losing anything.'],
    '6': ['Bold request', 'It costs the audience something, or puts something at risk.'],
    '9': ['Outrageous request', 'Something the audience would rather not give at all.'],
  },
  councilAttitudes: {
    reluctant: [
      'Reluctant',
      'Distrustful or unwilling to listen: one die less on each Interaction roll.',
    ],
    open: ['Open', 'Listens without prejudice: no change to the rolls.'],
    friendly: ['Friendly', 'Already leaning their way: one die more on each Interaction roll.'],
  },
  councilOutcomes: {
    success: ['Success', 'The Company gets what it asked for.'],
    failure: ['Failure', 'The request is refused, with no further harm.'],
    woe: ['Success with woe', 'They get it, at a price: the Lore Table suggests which.'],
    disaster: ['Disaster', 'The request is refused and the audience turns against the Company.'],
  },
  bouts: {
    fear: ['Fear', 'Fear wins: the hero flees from danger and thinks only of saving themselves.'],
    lust: [
      'Lust',
      'The hero wants something that is not theirs and tries to take it, openly or in secret.',
    ],
    rage: [
      'Rage',
      'The hero broods over a wrong, real or imagined, and lashes out at whoever stands in the way.',
    ],
    betrayal: [
      'Betrayal',
      'The hero breaks their word or abandons a duty, and the Company pays for it.',
    ],
    aggression: [
      'Aggression',
      'An outburst, in words or blows, against whoever is closest (often their Fellowship focus).',
    ],
  },
  journeyRoles: {
    guide: [
      'Guide',
      'Chooses the route, the rests and the supplies, and makes the Marching Tests (TRAVEL).',
    ],
    hunter: ['Hunter', 'Finds food in the wild. Faces the events that fall to Hunters (HUNTING).'],
    lookout: ['Look-out', 'Keeps watch. Faces the events that fall to Look-outs (AWARENESS).'],
    scout: [
      'Scout',
      'Sets up camp and opens new trails. Faces the events that fall to Scouts (EXPLORE).',
    ],
  },
  focusHarms: {
    wounded: ['Wounded', 'Their Fellowship Focus was Wounded.'],
    madness: ['Bout of madness', 'Their Fellowship Focus suffered a bout of madness.'],
    harm: ['Serious harm', 'Their Fellowship Focus came to serious harm.'],
  },
  groupEvents: {
    'terrible-misfortune': [
      'Terrible Misfortune',
      'If the roll fails, the hero who rolled is Wounded.',
    ],
    despair: ['Despair', 'If the roll fails, everyone in the Company gains 1 Shadow (Dread).'],
    'ill-choices': [
      'Ill Choices',
      'If the roll fails, the hero who rolled gains 1 Shadow (Dread).',
    ],
    mishap: [
      'Mishap',
      'If the roll fails, the journey takes 1 more day and the hero who rolled gains 1 more Fatigue.',
    ],
    'short-cut': ['Short Cut', 'If the roll succeeds, the journey takes 1 day less.'],
    'chance-meeting': [
      'Chance-meeting',
      'If the roll succeeds, no Fatigue and a meeting that favours the Company.',
    ],
    'joyful-sight': [
      'Joyful Sight',
      'If the roll succeeds, everyone in the Company regains 1 Hope.',
    ],
  },
  rests: {
    short: [
      'Short Rest',
      'An hour’s halt: each hero regains Endurance equal to their STRENGTH. The Wounded regain none.',
    ],
    prolonged: [
      'Prolonged Rest',
      'A night’s sleep: each hero regains all their Endurance, or their STRENGTH if Wounded. Whoever has 0 Hope regains 1.',
    ],
  },
  harmSources: {
    cold: ['Extreme cold', 'At 0 Endurance, the cold leaves the hero dying.'],
    falling: ['Fall', 'At 0 Endurance, a fall leaves the hero Wounded.'],
    fire: ['Fire', 'At 0 Endurance, the fire leaves the hero Wounded.'],
    suffocation: ['Suffocation', 'At 0 Endurance, the hero is dying for want of air.'],
    poison: ['Poison', 'At 0 Endurance, the poison leaves the hero dying.'],
  },
  harmLevels: {
    moderate: [
      'Moderate',
      'Moderate harm: two Feat dice are rolled and the one that hurts less counts.',
    ],
    severe: ['Severe', 'Severe harm: a single Feat die is rolled.'],
    grievous: [
      'Grievous',
      'Grievous harm: two Feat dice are rolled and the one that hurts more counts.',
    ],
  },
};

const ES: Table = {
  skills: {
    awe: ['Presencia', 'Causar una fuerte primera impresión que inspire asombro, respeto o miedo.'],
    athletics: ['Atletismo', 'Correr, saltar, trepar, nadar y otras proezas físicas.'],
    awareness: ['Alerta', 'Advertir lo inesperado u oculto sin estar buscándolo activamente.'],
    hunting: ['Caza', 'Rastrear, trampear y perseguir presas por las tierras salvajes.'],
    song: ['Canto', 'Recitar, cantar, tocar música y componer obras nuevas.'],
    craft: ['Artesanía', 'Fabricar o reparar cosas con las manos, de balsas a ruedas de carro.'],
    enhearten: [
      'Alentar',
      'Despertar sentimientos en otros, sobre todo multitudes, con el ejemplo y la convicción.',
    ],
    travel: [
      'Viajar',
      'Soportar largos viajes, leer mapas y juzgar el camino y a quienes lo recorren.',
    ],
    insight: ['Perspicacia', 'Leer los motivos ocultos y el estado de ánimo de otras personas.'],
    healing: ['Curación', 'Tratar heridas y dolencias con remedios, hierbas y entablillados.'],
    courtesy: ['Cortesía', 'Seguir las normas de buena conducta para ganarse un trato amistoso.'],
    battle: ['Batalla', 'Táctica y mando al luchar contra grupos de enemigos o dirigir tropas.'],
    persuade: ['Persuadir', 'Convencer a otros con argumentos razonados y elocuencia.'],
    stealth: ['Sigilo', 'Esconderse, moverse en silencio y seguir a otros sin ser visto.'],
    scan: ['Escrutar', 'Buscar activamente algo concreto en un lugar, un texto o una multitud.'],
    explore: [
      'Explorar',
      'Encontrar el rumbo, refugio y sendas seguras en tierras salvajes desconocidas.',
    ],
    riddle: [
      'Acertijos',
      'Deducir a partir de pistas sueltas y hablar con reservas sin revelar demasiado.',
    ],
    lore: ['Saber', 'Conocimiento de historia, leyendas, lugares y linajes.'],
  },
  cultures: {
    bardings: [
      'Bardianos',
      'Hombres del Norte de Valle, reconstruida tras la muerte de Smaug y enriquecida por el comercio.',
    ],
    'dwarves-of-durins-folk': [
      'Enanos del Pueblo de Durin',
      'Enanos orgullosos y reservados cuyo reino bajo la Montaña Solitaria ha sido restaurado.',
    ],
    'elves-of-lindon': [
      'Elfos de Lindon',
      'Primeros Nacidos de los Puertos Grises, sabios e inmortales pero desvaneciéndose de la Tierra Media.',
    ],
    'hobbits-of-the-shire': [
      'Hobbits de la Comarca',
      'Gente pequeña, alegre y amante de la tradición; algunos ya se escabullen en busca de aventuras.',
    ],
    'men-of-bree': [
      'Hombres de Bree',
      'Aldeanos independientes y alegres que viven donde se cruzan los viejos caminos de Eriador.',
    ],
    'rangers-of-the-north': [
      'Montaraces del Norte',
      'Últimos Dúnedain de Arnor, que protegen Eriador en secreto de los siervos de Sauron.',
    ],
  },
  blessings: {
    'stout-hearted': ['Corazón recio', 'Tus tiradas de Valor son favorecidas.'],
    redoubtable: [
      'Formidable',
      'Reduce a la mitad la Carga de la armadura y el yelmo que lleves, redondeando hacia arriba; no afecta a los escudos.',
    ],
    'elven-skill': [
      'Pericia élfica',
      'Si no estás Abatido, gasta 1 de Esperanza para convertir una tirada de habilidad en un éxito mágico.',
    ],
    'hobbit-sense': [
      'Sentido hobbit',
      'Tus tiradas de Sabiduría son favorecidas y ganas (1d) en las pruebas de Sombra contra la Codicia.',
    ],
    'bree-blood': [
      'Sangre de Bree',
      'Cada Hombre de Bree en la Compañía aumenta en 1 la puntuación de Comunidad.',
    ],
    'kings-of-men': ['Reyes de los Hombres', 'Suma 1 punto a un atributo de tu elección.'],
  },
  callings: {
    captain: [
      'Capitán',
      'Un líder que guía a otros en tiempos oscuros y quiere ser seguido por confianza.',
    ],
    champion: [
      'Campeón',
      'Un guerrero convencido de que a la Sombra hay que vencerla por la fuerza de las armas.',
    ],
    messenger: [
      'Mensajero',
      'Un viajero que lleva noticias y advertencias entre los dispersos Pueblos Libres.',
    ],
    scholar: [
      'Erudito',
      'Un amante del saber para quien los viejos mapas, canciones y tradiciones iluminan el camino.',
    ],
    'treasure-hunter': [
      'Cazatesoros',
      'Un buscador de tesoros y reliquias perdidas en ruinas infestadas de monstruos.',
    ],
    warden: [
      'Guardián',
      'Un protector juramentado de los indefensos que vigila más allá de las cercas de las tierras civilizadas.',
    ],
  },
  shadowPaths: {
    'lure-of-power': [
      'Tentación del poder',
      'La autoridad tienta al héroe a confundir su propio engrandecimiento con el bien de quienes guía.',
    ],
    'curse-of-vengeance': [
      'Maldición de la venganza',
      'El héroe responde cada vez antes con violencia a las ofensas y a su voluntad frustrada.',
    ],
    'wandering-madness': [
      'Locura errante',
      'Siempre en camino, el héroe corre el riesgo de no encontrar nunca un lugar por el que luchar.',
    ],
    'lure-of-secrets': [
      'Tentación de los secretos',
      'La sed de conocimiento oculto engendra desprecio por los ignorantes y un uso malicioso del saber.',
    ],
    'dragon-sickness': [
      'Mal del dragón',
      'El amor por las riquezas reduce el mundo del héroe a vigilar sus posesiones.',
    ],
    'path-of-despair': [
      'Senda de la desesperación',
      'La duda de ser lo bastante fuerte para proteger a los débiles corroe al héroe.',
    ],
  },
  flaws: {
    resentful: [
      'Resentido',
      'Guarda rencor a quienes guía: cree que nadie ve lo sabio de sus palabras.',
    ],
    arrogant: [
      'Arrogante',
      'No pierde ocasión de mostrar su importancia y menospreciar a los demás.',
    ],
    overconfident: [
      'Presuntuoso',
      'Ciego a sus propios límites: sigue adelante cueste lo que les cueste a otros.',
    ],
    tyrannical: [
      'Tiránico',
      'Convierte sus deseos en una causa justa y toma cualquier duda por traición.',
    ],
    spiteful: [
      'Rencoroso',
      'Responde a las ofensas, reales o imaginadas, con groserías hirientes.',
    ],
    brutal: ['Brutal', 'Reacciona a las provocaciones con violencia y poco control.'],
    cruel: ['Cruel', 'Le da igual el dolor que causa; es salvaje sin necesidad con sus enemigos.'],
    murderous: ['Asesino', 'Ve en matar una forma natural de conseguir lo que quiere.'],
    idle: ['Ocioso', 'Cuesta ponerlo en marcha y se distrae con facilidad.'],
    forgetful: ['Olvidadizo', 'Absorto en sus cosas, olvida deberes, promesas y detalles.'],
    uncaring: ['Indiferente', 'Le conmueven poco las necesidades y los problemas ajenos.'],
    cowardly: ['Cobarde', 'Rehúye el peligro y deja que otros lo afronten.'],
    haughty: ['Altivo', 'Rechaza los consejos y la ayuda de los demás.'],
    scornful: ['Desdeñoso', 'Se burla de las ideas ajenas y las trata con desprecio.'],
    scheming: ['Intrigante', 'Se guarda lo que piensa y solo sigue su propio criterio.'],
    traitorous: ['Traicionero', 'Capaz de vender a sus compañeros a cambio de saber o ventaja.'],
    grasping: ['Codicioso', 'Acumula oro y tesoros solo por tenerlos.'],
    mistrustful: ['Desconfiado', 'Ve segundas intenciones hasta en los consejos de sus amigos.'],
    deceitful: ['Embustero', 'Miente y maquina sin vergüenza para salirse con la suya.'],
    thieving: ['Ladrón', 'Toma lo que desea, como si fuera suyo por derecho.'],
    troubled: ['Atribulado', 'Lo agobian preocupaciones que nublan cada decisión.'],
    wavering: ['Vacilante', 'No logra decidirse y duda entre las opciones que ve.'],
    'guilt-ridden': [
      'Atormentado por la culpa',
      'El remordimiento por sus fallos le hace rehuir cualquier plan audaz.',
    ],
    fearful: ['Temeroso', 'Tanto miedo tiene que no se arriesga ni arriesga a los suyos.'],
  },
  features: {
    bold: ['Audaz', 'Confía en sus capacidades y se expone al peligro sin dudar.'],
    cunning: ['Astuto', 'Tiene un ingenio agudo y lo usa en su provecho.'],
    eager: ['Entusiasta', 'Se entusiasma y se impacienta cuando algo despierta su interés.'],
    faithful: ['Leal', 'Fiel con firmeza a los ideales y personas que ha elegido.'],
    fair: ['Bello', 'Resulta atractivo incluso para otros pueblos.'],
    'fair-spoken': ['Bienhablado', 'Habla agradable y respetuosa que rara vez ofende.'],
    fierce: ['Fiero', 'Puede dejar salir su lado salvaje cuando lo provocan.'],
    generous: ['Generoso', 'Da con generosidad y atiende a las necesidades de los demás.'],
    honourable: ['Honorable', 'Actúa con justicia y hace lo correcto.'],
    inquisitive: ['Curioso', 'De curiosidad fácil y difícil de engañar con apariencias.'],
    'keen-eyed': ['Vista aguda', 'Tiene mejor vista que la mayoría.'],
    lordly: ['Señorial', 'Porte digno que inspira respeto.'],
    merry: ['Alegre', 'Difícil de desanimar; encuentra luz en tiempos oscuros.'],
    patient: ['Paciente', 'Tarda en enfadarse y soporta retrasos y penurias con calma.'],
    proud: ['Orgulloso', 'Tiene en alta estima sus hazañas o las de su pueblo.'],
    rustic: ['Rústico', 'Maneras sencillas, incluso toscas, con un juicio práctico.'],
    secretive: ['Reservado', 'Oculta pensamientos e intenciones, sobre todo a los forasteros.'],
    stern: ['Severo', 'Severo en sus modales, su habla y su porte.'],
    subtle: ['Sutil', 'Logra sus objetivos por medios astutos e indirectos.'],
    swift: ['Veloz', 'Se mueve rápido y actúa con presteza.'],
    tall: ['Alto', 'Sobresale en altura sobre la mayoría de su pueblo.'],
    'true-hearted': ['Sincero', 'Sincero; sus palabras y actos muestran intenciones honestas.'],
    wary: ['Cauteloso', 'Siempre atento al entorno y a los desconocidos.'],
    wilful: ['Voluntarioso', 'De carácter firme; actúa según su propio criterio.'],
    leadership: [
      'Liderazgo',
      'Bajo presión, los demás buscan de forma natural la guía de este héroe.',
    ],
    'enemy-lore': [
      'Conocimiento del enemigo',
      'Conoce los hábitos, fuerzas y debilidades de un tipo de enemigo elegido.',
    ],
    'folk-lore': [
      'Saber popular',
      'Conoce costumbres, creencias, relatos y algo de las lenguas de los Pueblos Libres.',
    ],
    'rhymes-of-lore': [
      'Rimas de saber',
      'Recuerda los antiguos versos mnemotécnicos que conservan la historia olvidada.',
    ],
    burglary: ['Saqueo', 'Vaciar bolsillos, forzar cerraduras y entrar en lugares vigilados.'],
    'shadow-lore': [
      'Conocimiento de la Sombra',
      'Percibe el hilo oscuro que une los males de la Tierra Media.',
    ],
  },
  weapons: {
    dagger: ['Daga', ''],
    cudgel: ['Porra', ''],
    club: ['Garrote', ''],
    'short-sword': ['Espada corta', ''],
    sword: ['Espada', ''],
    'long-sword': ['Espada larga', ''],
    'short-spear': ['Lanza corta', ''],
    spear: ['Lanza', ''],
    'great-spear': ['Gran lanza', ''],
    axe: ['Hacha', ''],
    'long-hafted-axe': ['Hacha de asta larga', ''],
    'great-axe': ['Gran hacha', ''],
    mattock: ['Azadón', ''],
    bow: ['Arco', ''],
    'great-bow': ['Gran arco', ''],
  },
  armour: {
    'leather-shirt': ['Camisa de cuero', ''],
    'leather-corslet': ['Coselete de cuero', ''],
    'mail-shirt': ['Camisa de malla', ''],
    'coat-of-mail': ['Cota de malla', ''],
    helm: ['Yelmo', ''],
  },
  shields: {
    buckler: ['Rodela', ''],
    shield: ['Escudo', ''],
    'great-shield': ['Gran escudo', ''],
  },
  standards: {
    poor: ['Pobre', ''],
    frugal: ['Frugal', ''],
    common: ['Corriente', ''],
    prosperous: ['Próspero', ''],
    rich: ['Rico', ''],
    'very-rich': ['Muy rico', ''],
  },
  virtues: {
    confidence: ['Confianza', 'Aumenta en 2 tu Esperanza máxima.'],
    'dour-handed': [
      'Mano dura',
      'En combate, suma +1 a tu Fuerza en un golpe contundente y +1 al número del dado de Proeza en una perforación.',
    ],
    hardiness: ['Robustez', 'Aumenta en 2 tu Aguante máximo.'],
    mastery: ['Maestría', 'Elige dos habilidades y hazlas favorecidas.'],
    nimbleness: ['Agilidad', 'Aumenta en 1 tu Parada.'],
    prowess: ['Destreza', 'Reduce en 1 el NO de un atributo a tu elección.'],
    cram: [
      'Cram',
      'Ganas 1 punto menos de Fatiga por cada evento de viaje; en un descanso breve toda la Compañía recupera Aguante extra igual a tu Sabiduría.',
    ],
    'dragon-slayer': [
      'Matadragones',
      'Tus tiradas de ataque son favorecidas contra criaturas con Poderío 2 o más.',
    ],
    'dwarf-friend': [
      'Amigo de los Enanos',
      'Si tu foco de Comunidad es un Enano y ambos están en postura defensiva, pueden Proteger a un compañero como acción secundaria; los Enanos te son Amistosos en los consejos.',
    ],
    'fierce-shot': [
      'Disparo feroz',
      'Cuando causas un golpe perforante con un ataque a distancia, la tirada de Protección del objetivo es desfavorecida.',
    ],
    'high-destiny': [
      'Alto destino',
      'Una sola vez, una herida que te mataría te deja Herido pero vivo, y tu Esperanza máxima aumenta en 2.',
    ],
    'the-language-of-birds': [
      'El lenguaje de las aves',
      'Puedes hablar con las aves mediante tiradas de habilidad; al aire libre, una vez por combate, consejo o viaje, puedes estar Inspirado en una tirada.',
    ],
    'baruk-khazad': [
      '¡Baruk Khazâd!',
      'Una vez por combate en postura adelantada, tu tirada de ataque es favorecida y puedes Intimidar al enemigo como acción secundaria.',
    ],
    'broken-spells': [
      'Hechizos rotos',
      'Marca una habilidad de Fuerza, una de Corazón y una de Ingenio; con cualquiera de ellas puedes gastar 1 de Esperanza para un éxito mágico.',
    ],
    'dark-for-dark-business': [
      'Oscuridad para asuntos oscuros',
      'En la oscuridad (de noche o bajo tierra) estás Inspirado en todas tus tiradas.',
    ],
    'durins-way': [
      'El camino de Durin',
      '+2 a la Parada al luchar bajo tierra o en espacios reducidos.',
    ],
    'stone-hard': [
      'Duro como la piedra',
      'Tus tiradas de Protección son favorecidas mientras no estés Abatido.',
    ],
    'untameable-spirit': [
      'Espíritu indomable',
      '+1 a la Esperanza máxima y (1d) en las pruebas de Sombra contra la Hechicería.',
    ],
    'against-the-unseen': [
      'Contra lo invisible',
      'Las pruebas de Sombra contra el Pavor son favorecidas, con (1d) extra si la fuente es un espíritu, un fantasma o una criatura poseída.',
    ],
    'deadly-archery': [
      'Arquería letal',
      'Con un arco (no un gran arco) en postura retrasada, puedes Preparar disparo como acción secundaria.',
    ],
    'elbereth-gilthoniel': [
      '¡Elbereth Gilthoniel!',
      '+1 a la Esperanza máxima; en cada fase de aventura puedes estar Inspirado en tantas tiradas como tu Sabiduría.',
    ],
    'elvish-dreams': [
      'Sueños élficos',
      'No necesitas dormir si puedes hacer tareas sencillas y repetitivas, y un descanso breve cuenta para ti como uno prolongado.',
    ],
    'gleam-of-wrath': [
      'Destello de ira',
      'Un ataque con éxito también le quita al adversario 1 de Odio o Resolución, más 1 por cada icono de éxito.',
    ],
    'memory-of-ancient-days': [
      'Memoria de los Días Antiguos',
      'Los eventos de viaje que te afectan se tiran como en una Tierra Fronteriza (dos dados de Proeza, quedándose con el mejor).',
    ],
    'art-of-disappearing': [
      'El arte de desaparecer',
      'Con cualquier ocasión de esconderte, tira Sigilo; con al menos un icono de éxito puedes gastarlo para desaparecer de la vista.',
    ],
    'brave-at-a-pinch': [
      'Valiente en un apuro',
      'Mientras estés Abatido, Cansado o Herido estás Inspirado en todas tus tiradas.',
    ],
    'small-folk': [
      'Gente pequeña',
      '+2 a la Parada en cuerpo a cuerpo contra criaturas más grandes, y la postura retrasada solo exige un compañero en postura de cuerpo a cuerpo.',
    ],
    'sure-at-the-mark': [
      'Puntería certera',
      'Todos tus ataques a distancia son favorecidos; una piedra arrojada causa un golpe perforante con la runa de Gandalf, con Herida 12.',
    ],
    'three-is-company': [
      'Tres son compañía',
      '+1 a la puntuación de Comunidad de la Compañía, y puedes elegir un segundo foco de Comunidad.',
    ],
    'tough-as-old-tree-roots': [
      'Duro como raíces viejas',
      'Tira dos dados de Proeza y quédate con el mejor para la gravedad de las heridas, y duplica tu Fuerza para el Aguante que recuperas al descansar.',
    ],
    'bree-pony': [
      'Poni de Bree',
      '+1 a la Esperanza máxima y un poni leal con Vigor 4 sea cual sea tu nivel de vida.',
    ],
    defiance: [
      'Desafío',
      'Tras cada combate, si no estás Herido ni Abatido, recuperas Aguante igual al mayor entre tu Corazón y tu Valor.',
    ],
    'desperate-courage': [
      'Valor desesperado',
      'Cuando gastas Esperanza en una tirada, puedes ganar además 1 de Sombra para estar Inspirado en ella.',
    ],
    'friendly-and-familiar': [
      'Amistoso y familiar',
      '+1 al número máximo de tiradas de habilidad que puedes hacer en un consejo, y la gente que encuentras siempre te es Amistosa.',
    ],
    'strange-as-news-from-bree': [
      'Extraño como noticias de Bree',
      'En cualquier fase de Comunidad, una tirada con éxito de Perspicacia o Acertijos te da un rumor del Maestro del Saber.',
    ],
    'the-art-of-smoking': [
      'El arte de fumar',
      'Cada vez que recuperas Esperanza, recuperas 1 punto adicional.',
    ],
    'endurance-of-the-ranger': [
      'Aguante del Montaraz',
      'Con armadura de cuero o sin armadura, y sin escudo, nunca ganas Fatiga en los viajes.',
    ],
    'foresight-of-their-kindred': [
      'Presciencia de su linaje',
      'Tantas veces por fase de aventura como tu Sabiduría, tú o un compañero pueden repetir todos los dados de una tirada, incluida la de un adversario contra él.',
    ],
    'heir-of-arnor': [
      'Heredero de Arnor',
      'Con el Maestro del Saber, crea un Artefacto Maravilloso familiar o un Arma Famosa con una recompensa encantada (p161); pasa a tu heredero.',
    ],
    'royalty-revealed': [
      'Realeza revelada',
      'Una vez por combate en postura abierta, Reagrupar a los compañeros como acción secundaria; toda la Compañía está Inspirada en todas sus tiradas el asalto siguiente.',
    ],
    'strength-of-will': [
      'Fuerza de voluntad',
      'Ganas (1d) en las pruebas de Sombra contra el Pavor.',
    ],
    'ways-of-the-wild': [
      'Caminos de lo salvaje',
      'Gasta 1 de Esperanza para un éxito mágico en tiradas de Explorar, Caza o Viajar, y puedes ocupar más de un papel de viaje.',
    ],
  },
  rewards: {
    'close-fitting': [
      'Ajustada',
      'Suma +2 al resultado de las tiradas de Protección mientras lleves esta armadura o yelmo.',
    ],
    'cunning-make': ['Factura ingeniosa', 'Reduce la Carga del objeto en 2, hasta un mínimo de 0.'],
    fell: [
      'Funesta',
      'Aumenta en 2 la Herida del arma; un arma de una o dos manos aumenta ambos valores.',
    ],
    grievous: ['Atroz', 'Aumenta en 1 el Daño del arma.'],
    keen: [
      'Afilada',
      'Los ataques con esta arma también causan un golpe perforante con un 9 en el dado de Proeza.',
    ],
    reinforced: ['Reforzado', 'Aumenta en 1 el bonificador de Parada del escudo.'],
  },
  attributes: {
    strength: ['Fuerza', 'Cuerpo, aguante y arrojo.'],
    heart: ['Corazón', 'Ánimo, calidez y coraje.'],
    wits: ['Ingenio', 'Percepción, astucia y memoria.'],
  },
  proficiencies: {
    axes: ['Hachas', ''],
    bows: ['Arcos', ''],
    spears: ['Lanzas', ''],
    swords: ['Espadas', ''],
    brawling: ['Pelea', 'Cualquiera puede usarla; no sube nunca.'],
  },
  enemyTypes: {
    'evil-men': ['Hombres malvados', ''],
    orcs: ['Orcos', ''],
    spiders: ['Arañas', ''],
    trolls: ['Trolls', ''],
    wargs: ['Huargos', ''],
    undead: ['No muertos', ''],
  },
  patrons: {
    balin: ['Balin, hijo de Fundin', 'Para Capitanes y Campeones. +1 a Comunidad.'],
    bilbo: ['Bilbo Bolsón', 'Para Buscatesoros y Eruditos. +2 a Comunidad.'],
    cirdan: ['Círdan el Carpintero de Barcos', 'Para Mensajeros y Eruditos. +1 a Comunidad.'],
    gandalf: ['Gandalf el Gris', 'Para Mensajeros y Capitanes. +2 a Comunidad.'],
    gilraen: ['Gilraen la Bella', 'Para Guardianes y Campeones. Sin bono de Comunidad.'],
    'tom-and-goldberry': [
      'Tom Bombadil y la Señora Baya de Oro',
      'Para Guardianes y Buscatesoros. +2 a Comunidad.',
    ],
  },
  regions: {
    border: ['Tierra fronteriza', 'Márgenes habitados; el viaje es más amable. Umbral de Caza 18.'],
    wild: ['Tierra salvaje', 'Territorio indómito. Umbral de Caza 16.'],
    dark: ['Tierra oscura', 'Tierras bajo la Sombra. Umbral de Caza 14.'],
  },
  huntModifiers: {
    'wizard-blessing': ['Bendición de un mago', 'Un protector sabio oculta a la Compañía: +4.'],
    discreet: ['Viaje discreto', 'La Compañía no llama la atención: +2.'],
    'great-renown': ['Gran renombre', 'Sus hazañas se conocen por todas partes: −2.'],
    'enemy-searching': ['El Enemigo los busca', 'Los siervos de la Sombra siguen su rastro: −4.'],
  },
  tellingChances: {
    certain: ['Segura', 'Sí con 1 o más.'],
    likely: ['Probable', 'Sí con 4 o más.'],
    middling: ['Incierta', 'Sí con 6 o más.'],
    doubtful: ['Dudosa', 'Sí con 8 o más.'],
    unthinkable: ['Impensable', 'Sí con 10 o más.'],
  },
  journeyEvents: {
    'terrible-misfortune': ['Desgracia terrible', 'Si la tirada falla, el héroe queda Herido.'],
    despair: ['Desesperanza', 'Si la tirada falla, gana 2 de Sombra (Pavor).'],
    'ill-choices': ['Malas decisiones', 'Si la tirada falla, gana 1 de Sombra (Pavor).'],
    mishap: [
      'Contratiempo',
      'Si la tirada falla, el viaje dura 1 día más y ganas 1 de Fatiga extra.',
    ],
    'short-cut': ['Atajo', 'Si la tirada sale bien, el viaje dura 1 día menos.'],
    'chance-meeting': [
      'Encuentro casual',
      'Si la tirada sale bien, no hay Fatiga y el encuentro es amistoso.',
    ],
    'joyful-sight': ['Visión alegre', 'Si la tirada sale bien, recuperas 1 de Esperanza.'],
  },
  loreColumns: {
    action: ['Acción', 'Qué se hace.'],
    aspect: ['Aspecto', 'Cómo es o cómo se siente.'],
    focus: ['Foco', 'De qué trata.'],
  },
  skillGroups: {
    personality: ['Personalidad', ''],
    movement: ['Movimiento', ''],
    perception: ['Percepción', ''],
    survival: ['Supervivencia', ''],
    custom: ['Costumbres', ''],
    vocation: ['Oficio', ''],
  },
  rollKinds: {
    skill: ['Tirada de habilidad', ''],
    combat: ['Ataque', ''],
    valour: ['Tirada de Valor', ''],
    wisdom: ['Tirada de Sabiduría', ''],
    protection: ['Tirada de Protección', ''],
    shadow: ['Prueba de Sombra', ''],
  },
  shadowSources: {
    dread: ['Pavor', 'Se resiste con VALOR.'],
    greed: ['Codicia', 'Se resiste con SABIDURÍA.'],
    sorcery: ['Hechicería', 'Se resiste con SABIDURÍA.'],
    misdeed: ['Fechoría', 'No se resiste: viene de los propios actos del héroe.'],
  },
  modes: {
    solo: [
      'En solitario (Strider Mode)',
      'Un héroe: NO 18 − atributo, 15 puntos de experiencia, Comunidad 3.',
    ],
    pair: [
      'Pareja (Strider Mode)',
      'Dos héroes: reglas de Strider, turnándose en los sucesos de viaje.',
    ],
    company: [
      'Compañía',
      'Tres o cuatro héroes: reglas básicas (NO 20 − atributo, 10 puntos, Comunidad = héroes).',
    ],
  },
  phases: {
    adventuring: ['Fase de Aventuras', ''],
    fellowship: ['Fase de Comunidad', 'Descanso y recuperación; el Ojo deja de contar.'],
  },
  degrees: {
    success: ['Éxito', ''],
    great: ['Gran éxito', ''],
    extraordinary: ['Éxito extraordinario', ''],
    failure: ['Fallo', ''],
  },
  risks: {
    standard: ['Normal', 'Si falla: no lo logra, o lo logra con un contratiempo (a tu elección).'],
    hazardous: ['Arriesgada', 'Si falla: no lo logra y además surge un problema nuevo.'],
    foolish: ['Temeraria', 'Si falla: desastre. Pasa algo grave que ya no se puede evitar.'],
  },
  specialSuccesses: {
    insight: ['Descubrir algo', 'Averiguas algo más, aunque no tenga que ver con la tarea.'],
    quiet: ['Sin que lo noten', 'Lo haces en silencio, sin llamar la atención.'],
    haste: ['Más rápido', 'Tardas más o menos la mitad.'],
    influence: ['Llegar a más', 'Afecta a una persona o grupo más.'],
    extra: ['Un éxito más', 'Si la tarea pide varios éxitos, este cuenta doble.'],
    rescue: [
      'Cubrir a un compañero',
      'Si tiraron varios héroes, uno que falló pasa a tener éxito.',
    ],
  },
  strider: {
    strider: [
      'Andariego',
      'Rasgo extra de Strider Mode: Inspirado en las tiradas de habilidad mientras viaja.',
    ],
  },
  stances: {
    forward: [
      'Adelantada',
      'Tus ataques ganan (1d), pero los cuerpo a cuerpo contra ti también. Tarea: Intimidar al enemigo.',
    ],
    open: ['Abierta', 'Sin modificadores. Tarea: Reagrupar a los compañeros.'],
    defensive: [
      'Defensiva',
      'Pierdes (1d) por cada enemigo trabado contigo; los ataques cuerpo a cuerpo contra ti pierden (1d). Tarea: Proteger a un compañero.',
    ],
    rearward: [
      'Retaguardia',
      'Solo armas a distancia, y solo te alcanzan los disparos. Hacen falta dos compañeros cuerpo a cuerpo por cada héroe atrás. Tarea: Preparar el disparo.',
    ],
    skirmish: [
      'Escaramuza',
      'Solo en Strider Mode. Disparas con (1d) menos y los ataques cuerpo a cuerpo contra ti pierden (1d). Tarea: Ganar terreno.',
    ],
  },
  combatTasks: {
    'intimidate-foe': [
      'Intimidar al enemigo',
      'PRESENCIA desde Adelantada: los enemigos de Poder 1 (2 con un icono, todos con dos) atacan Fatigados la próxima vez.',
    ],
    'rally-comrades': [
      'Reagrupar a los compañeros',
      'ALENTAR desde Abierta, un héroe por ronda: en la siguiente, quien ataque en Adelantada gana (1d); con un icono también Abierta, y con dos, Defensiva.',
    ],
    'protect-companion': [
      'Proteger a un compañero',
      'BATALLA desde Defensiva: el siguiente ataque contra un compañero cuerpo a cuerpo pierde (1d), más (1d) por icono.',
    ],
    'prepare-shot': [
      'Preparar el disparo',
      'ESCRUTAR desde Retaguardia: tu siguiente disparo gana (1d), más (1d) por icono.',
    ],
    'gain-ground': [
      'Ganar terreno',
      'ATLETISMO o ESCRUTAR desde Escaramuza: tu siguiente disparo gana (1d), más (1d) por icono.',
    ],
    'dull-witted': [
      'Liar al troll',
      'ACERTIJOS desde Adelantada contra un troll corto de entendederas: pierde 1 de Odio, más 1 por icono.',
    ],
  },
  combatSpecials: {
    'heavy-blow': [
      'Golpe fuerte',
      'Suma tu FUERZA al daño (el adversario suma su Nivel de Atributo).',
    ],
    'fend-off': ['Desviar', 'Tu Parada sube esta ronda: +1 hachas, +2 espadas, +3 lanzas.'],
    pierce: [
      'Perforar',
      'Sube el dado de Proeza: +1 espadas, +2 arcos, +3 lanzas (+2 los adversarios).',
    ],
    'shield-thrust': [
      'Empujón con escudo',
      'Con escudo y FUERZA mayor que su Nivel de Atributo, el enemigo pierde (1d) esta ronda.',
    ],
    'break-shield': ['Romper escudo', 'El escudo del héroe se rompe y deja de contar.'],
    seize: [
      'Agarrar',
      'El héroe queda agarrado: solo puede estar en Adelantada y pelear sin armas.',
    ],
    free: ['Soltarse', 'Un icono gastado en librarse de quien lo agarra.'],
  },
  adversaries: {
    'southerner-champion': [
      'Campeón sureño',
      'Guerrero curtido de las tierras del sur que encabeza a los saqueadores.',
    ],
    'southerner-raider': ['Saqueador sureño', 'Saqueador endurecido del sur, feroz en la lucha.'],
    footpad: ['Ratero', 'Ladronzuelo que ataca a escondidas y huye si se asusta.'],
    'ruffian-chief': [
      'Jefe de rufianes',
      'Cabecilla de una banda de matones; sus gritos los envalentonan.',
    ],
    'highway-robber': ['Bandido de caminos', 'Bandolero escurridizo que acecha en los caminos.'],
    'great-orc-chief': ['Gran jefe orco', 'Caudillo orco enorme, fuerte y rápido.'],
    'great-orc-bodyguard': [
      'Guardaespaldas gran orco',
      'Orco de élite que sigue luchando cuando debería caer.',
    ],
    'goblin-archer': ['Arquero trasgo', 'Arquero cobarde con flechas envenenadas.'],
    'orc-chieftain': ['Cabecilla orco', 'Jefe orco ágil que salta a la refriega.'],
    'orc-guard': ['Guardia orco', 'Centinela orco bien armado, con espada y escudo.'],
    'orc-soldier': ['Soldado orco', 'Guerrero orco corriente; huye si se queda sin Odio y solo.'],
    'great-cave-troll': [
      'Gran troll de las cavernas',
      'Troll inmenso de las profundidades con la piel como la piedra.',
    ],
    'cave-troll-slinker': [
      'Troll acechador de las cavernas',
      'Troll de las cavernas más pequeño que caza solo en la oscuridad.',
    ],
    'stone-troll-robber': [
      'Troll de piedra ladrón',
      'Troll astuto que ronda cerca de los poblados y odia a los enanos.',
    ],
    'stone-troll-chief': ['Jefe troll de piedra', 'Cabecilla de una banda de trolls de piedra.'],
    'barrow-wight': [
      'Tumulario',
      'Espíritu maligno de un túmulo antiguo que hechiza con el sueño.',
    ],
    'fell-wraith': ['Espectro maligno', 'Muerto sin descanso armado con hierros viejos y picados.'],
    'marsh-dwellers': [
      'Moradores del pantano',
      'Seres pálidos y torpes que arrastran a sus presas al agua.',
    ],
    'wild-wolf': ['Lobo salvaje', 'Lobo hambriento de las tierras salvajes, rápido y saltador.'],
    'wolf-chieftain': ['Caudillo lobo', 'Jefe de la manada; su aullido azuza a los demás.'],
    'hound-of-sauron': [
      'Sabueso de Sauron',
      'Espíritu con forma de lobo cuya mordedura emponzoña.',
    ],
  },
  fellAbilities: {
    'fierce-folk': [
      'Pueblo feroz',
      'Gasta 1 de Determinación: su ataque gana (1d) y es Favorecido.',
    ],
    craven: ['Cobarde', 'Si lo intimidan, pierde además 1 de Odio o Determinación.'],
    'craven-flee': [
      'Cobarde (huye)',
      'Al empezar la ronda, si no le queda Odio y nadie lo traba, huye.',
    ],
    'yell-of-triumph': [
      'Grito de triunfo',
      'Gasta 1: cada uno de los suyos que siga en la pelea recupera 1.',
    ],
    'howl-of-triumph': [
      'Aullido de triunfo',
      'Gasta 1: cada uno de los otros lobos de la pelea recupera 1.',
    ],
    'snake-like-speed': [
      'Rapidez de serpiente',
      'Cuando lo atacan, gasta 1 para que la tirada de ataque sea Desfavorecida.',
    ],
    'horrible-strength': [
      'Fuerza horrible',
      'Tras un Golpe Perforante, gasta 1 de Odio: la Protección del objetivo es Desfavorecida.',
    ],
    'hideous-toughness': [
      'Dureza espantosa',
      'El daño que lo dejaría a 0 de Aguante se convierte en un Golpe Perforante; si sobrevive, recupera todo el Aguante.',
    ],
    'great-leap': [
      'Gran salto',
      'Gasta 1 de Odio para atacar a un héroe en cualquier postura, incluso en Retaguardia.',
    ],
    'strike-fear': [
      'Infundir miedo',
      'Gasta 1 de Odio: los héroes que lo ven ganan Sombra (Pavor); quien falla la prueba no puede gastar Esperanza en el resto del combate.',
    ],
    'thick-hide': ['Piel gruesa', 'Gasta 1 de Odio: (2d) más en una tirada de Protección.'],
    'denizen-of-the-dark': [
      'Habitante de la oscuridad',
      'Sus ataques son Favorecidos en la oscuridad.',
    ],
    'fear-of-fire': [
      'Miedo al fuego',
      'Pierde 1 de Odio al empezar cada ronda en que lucha contra alguien que lleva fuego.',
    ],
    'hate-sunlight': [
      'Odio al sol',
      'Pierde 1 de Odio al empezar cada ronda bajo la plena luz del sol.',
    ],
    hatred: ['Odio a un pueblo', 'Sus ataques contra el pueblo que odia son Favorecidos.'],
    'hatred-all': [
      'Odio a un pueblo (todo)',
      'Todas sus tiradas contra el pueblo que odia son Favorecidas, también la Protección.',
    ],
    'deadly-wound': [
      'Herida mortal',
      'Los héroes a los que hiere tiran la gravedad con un dado de Proeza Desfavorecido.',
    ],
    'orc-poison': ['Veneno orco', 'El héroe al que hiere queda además envenenado.'],
    'dreadful-spells': [
      'Hechizos terribles',
      'Gasta 1 de Odio: un héroe gana 3 de Sombra (Hechicería); si falla la prueba o está Abatido, cae dormido.',
    ],
    deathless: [
      'Inmortal',
      'Gasta 1 de Odio para anular una Herida, o para volver a todo su Aguante en vez de caer a 0.',
    ],
    heartless: ['Sin corazón', 'Intimidar al enemigo no le afecta (salvo con un éxito mágico).'],
    'dull-witted': [
      'Corto de entendederas',
      'Desde Adelantada, un héroe puede liarlo con ACERTIJOS: pierde 1 de Odio, más 1 por icono.',
    ],
  },
  foeAttacks: {
    spear: ['Lanza', ''],
    'long-hafted-axe': ['Hacha de asta larga', ''],
    axe: ['Hacha', ''],
    'short-spear': ['Lanza corta', ''],
    cudgel: ['Porra', ''],
    bow: ['Arco', ''],
    'short-sword': ['Espada corta', ''],
    'heavy-scimitar': ['Cimitarra pesada', ''],
    'broad-headed-spear': ['Lanza de hoja ancha', ''],
    'orc-axe': ['Hacha orca', ''],
    'bow-of-horn': ['Arco de cuerno', ''],
    'jagged-knife': ['Cuchillo dentado', ''],
    scimitar: ['Cimitarra', ''],
    crush: ['Aplastar', ''],
    bite: ['Mordisco', ''],
    club: ['Garrote', ''],
    'ancient-sword': ['Espada antigua', ''],
    'chilling-touch': ['Toque helado', ''],
    'pitted-blade': ['Hoja picada', ''],
    'cruel-spear': ['Lanza cruel', ''],
    claws: ['Garras', ''],
    fangs: ['Colmillos', ''],
  },
  foePools: {
    hate: [
      'Odio',
      'Lo que mueve a los siervos de la Sombra; lo gastan en sus habilidades terribles.',
    ],
    resolve: [
      'Determinación',
      'La voluntad de los Hombres malvados; la gastan en sus habilidades.',
    ],
  },
  combatOutcomes: {
    victory: ['Victoria', ''],
    escape: ['Huida', ''],
    defeat: ['Derrota', ''],
    parley: ['Parlamento', ''],
    other: ['Otro final', ''],
  },
  wounds: {
    moderate: ['Herida leve', 'Se cura al terminar el combate.'],
    severe: ['Herida grave', 'Tarda en curarse tantos días como marcó el dado de Proeza.'],
    grievous: ['Herida gravísima', 'El héroe cae a 0 de Aguante y queda moribundo.'],
    dying: ['Moribundo', 'Una segunda herida: el héroe se muere.'],
  },
  milestones: {
    'accept-patron-mission': [
      'Aceptar la misión de un Mecenas',
      'Un Mecenas les encarga una tarea y la aceptan. 1 punto de Aventura.',
    ],
    'achieve-personal-goal': [
      'Lograr un objetivo personal importante',
      'Solo para el héroe que lo logra. 1 punto de Aventura y 1 de Habilidad.',
    ],
    'complete-patron-mission': [
      'Cumplir la misión de un Mecenas',
      '1 punto de Aventura y 1 de Habilidad.',
    ],
    'complete-meaningful-journey': [
      'Completar un viaje importante',
      'La Compañía llega al final de un viaje que contaba. 2 puntos de Habilidad.',
    ],
    'noteworthy-encounter': [
      'Afrontar un Encuentro Notable',
      'Un suceso de viaje se vuelve una escena con personajes. 1 punto de Habilidad.',
    ],
    'reveal-location-or-discovery': [
      'Revelar un lugar o un descubrimiento importante',
      '1 punto de Aventura.',
    ],
    'overcome-tricky-obstacle': ['Superar un obstáculo complicado', '1 punto de Habilidad.'],
    'participate-in-council': ['Participar en un Consejo', '1 punto de Habilidad.'],
    'survive-dangerous-combat': ['Sobrevivir a un combate peligroso', '1 punto de Aventura.'],
    'face-revelation-episode': ['Afrontar un Episodio de Revelación', '1 punto de Aventura.'],
  },
  undertakings: {
    'gather-rumours': [
      'Reunir rumores',
      'Escuchar noticias y cuentos viejos para dar con una pista para la próxima aventura; aquí la Tabla del Saber da el rumor. Gratis con un Guardián.',
    ],
    'heal-scars': [
      'Curar cicatrices',
      'Solo en Yule: 5 puntos de Aventura para quitar 1 cicatriz de Sombra.',
    ],
    'meet-patron': [
      'Visitar a un Mecenas',
      'Ver a uno de los grandes aliados de la Compañía, que puede pedir ayuda u ofrecer una tarea; pueden tomarlo como Mecenas. Gratis con un Mensajero.',
    ],
    'ponder-maps': [
      'Estudiar mapas e historias',
      'Estudiar mapas y pergaminos antiguos: +1 al dado de Proeza de los sucesos de viaje hasta la próxima Fase de Comunidad. Gratis con un Erudito.',
    ],
    'raise-heir': [
      'Criar un heredero',
      'Solo en Yule: poner hasta 5 de Tesoro y otros tantos puntos de Aventura en la reserva de un heredero. Con 10 puede tomar el relevo; como mucho, 20.',
    ],
    'recount-story': [
      'Contar una historia',
      'Solo en Yule: narrar una de sus aventuras y cambiar un rasgo distintivo por una cualidad que mostró en ella.',
    ],
    'strengthen-fellowship': [
      'Reforzar la comunidad',
      '+1 a la Comunidad hasta la próxima Fase de Comunidad. Gratis con un Capitán.',
    ],
    'study-magical-items': [
      'Estudiar objetos mágicos',
      'Averiguar todo sobre los objetos maravillosos que lleva la Compañía. Gratis con un Cazatesoros.',
    ],
    'write-a-song': [
      'Escribir una canción',
      'Componer una balada, una canción de victoria o una canción de camino para la lista de la Compañía. Gratis con un Campeón.',
    ],
  },
  songKinds: {
    lay: ['Balada', 'Para los consejos.'],
    victory: ['Canción de victoria', 'Para el combate.'],
    walking: ['Canción de camino', 'Para los viajes.'],
  },
  councilResistances: {
    '3': ['Petición razonable', 'Algo que la audiencia puede conceder sin perder nada.'],
    '6': ['Petición audaz', 'A la audiencia le cuesta algo o le pone algo en riesgo.'],
    '9': ['Petición descabellada', 'Algo que la audiencia preferiría no dar en absoluto.'],
  },
  councilAttitudes: {
    reluctant: [
      'Reacia',
      'Desconfía o no quiere escuchar: un dado menos en cada tirada de Interacción.',
    ],
    open: ['Abierta', 'Escucha sin prejuicios: las tiradas no cambian.'],
    friendly: ['Amistosa', 'Ya se inclina a su favor: un dado más en cada tirada de Interacción.'],
  },
  councilOutcomes: {
    success: ['Éxito', 'La Compañía consigue lo que pedía.'],
    failure: ['Fracaso', 'La audiencia se niega, sin más daño.'],
    woe: ['Éxito con pesar', 'Lo consiguen, pero a un precio: la Tabla del Saber sugiere cuál.'],
    disaster: ['Desastre', 'La audiencia se niega y se vuelve contra la Compañía.'],
  },
  bouts: {
    fear: ['Miedo', 'Lo vence el miedo: huye del peligro y solo piensa en ponerse a salvo.'],
    lust: ['Codicia', 'Desea algo que no es suyo e intenta quedárselo, a escondidas o a la vista.'],
    rage: [
      'Ira',
      'Rumia un agravio, real o imaginado, y arremete contra quien se le ponga delante.',
    ],
    betrayal: ['Traición', 'Falta a su palabra o abandona un deber, y la Compañía lo paga.'],
    aggression: [
      'Agresión',
      'Un arrebato, de palabra o de obra, contra quien tenga más cerca (a menudo su Foco de Comunidad).',
    ],
  },
  journeyRoles: {
    guide: [
      'Guía',
      'Decide el camino, los descansos y las provisiones, y hace las Tiradas de Marcha (VIAJAR).',
    ],
    hunter: [
      'Cazador',
      'Busca comida en tierras salvajes. Afronta los sucesos de los Cazadores (CAZA).',
    ],
    lookout: ['Vigía', 'Monta guardia. Afronta los sucesos de los Vigías (ALERTA).'],
    scout: [
      'Explorador',
      'Prepara el campamento y abre caminos nuevos. Afronta los sucesos de los Exploradores (EXPLORAR).',
    ],
  },
  focusHarms: {
    wounded: ['Herido', 'Su Foco de Comunidad quedó Herido.'],
    madness: ['Ataque de locura', 'Su Foco de Comunidad sufrió un ataque de locura.'],
    harm: ['Daño serio', 'Su Foco de Comunidad sufrió un daño serio.'],
  },
  groupEvents: {
    'terrible-misfortune': [
      'Desgracia terrible',
      'Si la tirada falla, el héroe que tiró queda Herido.',
    ],
    despair: ['Desesperanza', 'Si la tirada falla, toda la Compañía gana 1 de Sombra (Pavor).'],
    'ill-choices': [
      'Malas decisiones',
      'Si la tirada falla, el héroe que tiró gana 1 de Sombra (Pavor).',
    ],
    mishap: [
      'Contratiempo',
      'Si la tirada falla, el viaje dura 1 día más y el héroe que tiró gana 1 de Fatiga extra.',
    ],
    'short-cut': ['Atajo', 'Si la tirada sale bien, el viaje dura 1 día menos.'],
    'chance-meeting': [
      'Encuentro casual',
      'Si la tirada sale bien, no hay Fatiga y el encuentro favorece a la Compañía.',
    ],
    'joyful-sight': [
      'Visión alegre',
      'Si la tirada sale bien, toda la Compañía recupera 1 de Esperanza.',
    ],
  },
  rests: {
    short: [
      'Descanso Corto',
      'Un alto de una hora: cada héroe recupera tanto Aguante como su FUERZA. Quien está Herido no recupera nada.',
    ],
    prolonged: [
      'Descanso Prolongado',
      'Una noche de sueño: cada héroe recupera todo su Aguante, o su FUERZA si está Herido. Quien está a 0 de Esperanza recupera 1.',
    ],
  },
  harmSources: {
    cold: ['Frío extremo', 'A 0 de Aguante, el frío deja al héroe moribundo.'],
    falling: ['Caída', 'A 0 de Aguante, la caída deja al héroe Herido.'],
    fire: ['Fuego', 'A 0 de Aguante, el fuego deja al héroe Herido.'],
    suffocation: ['Asfixia', 'A 0 de Aguante, la falta de aire deja al héroe moribundo.'],
    poison: ['Veneno', 'A 0 de Aguante, el veneno deja al héroe moribundo.'],
  },
  harmLevels: {
    moderate: [
      'Moderado',
      'Daño moderado: se tiran dos dados de Proeza y cuenta el que menos duele.',
    ],
    severe: ['Severo', 'Daño severo: se tira un solo dado de Proeza.'],
    grievous: ['Atroz', 'Daño atroz: se tiran dos dados de Proeza y cuenta el que más duele.'],
  },
};

export const TOR_NAMES: Readonly<Record<Locale, Table>> = { es: ES, en: EN };

/** Nombre legible; si no se conoce el id, lo devuelve tal cual. */
export function torName(group: TorNameGroup, id: string, locale: Locale): string {
  return TOR_NAMES[locale][group][id]?.[0] ?? id;
}

export function torDescription(group: TorNameGroup, id: string, locale: Locale): string {
  return TOR_NAMES[locale][group][id]?.[1] ?? '';
}
