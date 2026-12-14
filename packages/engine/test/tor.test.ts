import { describe, expect, it } from 'vitest';
import {
  changeEyeAwareness,
  computeTorSheet,
  featFromD12,
  featMode,
  fellowshipScore,
  fortuneTable,
  huntThreshold,
  initialTorState,
  journeyEvent,
  journeyEventFor,
  loreTable,
  previousExperienceBudget,
  revelationEpisode,
  RULE_IDS,
  rollTor,
  scriptedRng,
  startingEyeAwareness,
  tellingTable,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  TOR_CULTURES,
  TOR_FEATURES,
  TOR_RULE_IDS,
  TOR_SKILLS,
  torConditions,
  type TorHeroBuild,
  validateTorBuild,
} from '../src/index.ts';

describe('TOR: dados', () => {
  it('el d12 se lee como dado de Proeza', () => {
    expect(featFromD12(11)).toBe('eye');
    expect(featFromD12(12)).toBe('rune');
    expect(featFromD12(7)).toBe(7);
  });

  it('Favorecida e Inmerecida se anulan', () => {
    expect(featMode(true, true)).toBe('normal');
    expect(featMode(true, false)).toBe('favoured');
    expect(featMode(false, true)).toBe('illFavoured');
  });

  it('suma Proeza y Éxito contra el NO y cuenta iconos', () => {
    const { value, trace } = rollTor(scriptedRng([8, 6, 4]), { baseDice: 2, tn: 14 });
    expect(value.total).toBe(18);
    expect(value.success).toBe(true);
    expect(value.icons).toBe(1);
    expect(value.degree).toBe('great');
    expect(trace.map((s) => s.rule)).toContain('TOR.RESULT');
  });

  it('Favorecida se queda con el mejor; Desfavorecida con el peor', () => {
    expect(rollTor(scriptedRng([3, 9]), { baseDice: 0, tn: 9, favoured: true }).value.success).toBe(
      true,
    );
    const ill = rollTor(scriptedRng([12, 2]), { baseDice: 0, tn: 9, illFavoured: true }).value;
    expect(ill.feat?.kept).toBe(2);
    expect(ill.success).toBe(false);
  });

  it('la runa es éxito automático y el Ojo, fallo automático si está Abatido', () => {
    expect(rollTor(scriptedRng([12]), { baseDice: 0, tn: 20 }).value.automatic).toBe('rune');
    const eye = rollTor(scriptedRng([11, 6, 6, 6, 6]), { baseDice: 4, tn: 10, miserable: true });
    expect(eye.value.success).toBe(false);
    expect(eye.value.automatic).toBe('eyeMiserable');
  });

  it('Fatigado: los dados con 1-3 no suman', () => {
    const { value } = rollTor(scriptedRng([5, 3, 2, 6]), { baseDice: 3, tn: 12, weary: true });
    expect(value.counted).toEqual([0, 0, 6]);
    expect(value.total).toBe(11);
    expect(value.success).toBe(false);
  });

  it('la Esperanza añade 1 dado, o 2 si está Inspirado', () => {
    expect(rollTor(scriptedRng([1, 1, 1]), { baseDice: 1, tn: 30, hope: 'hope' }).value.dice).toBe(
      2,
    );
    expect(
      rollTor(scriptedRng([1, 1, 1, 1]), { baseDice: 1, tn: 30, hope: 'inspired' }).value.dice,
    ).toBe(3);
  });

  it('el éxito mágico no tira Proeza', () => {
    const { value, rolls } = rollTor(scriptedRng([6, 6]), { baseDice: 2, tn: 30, magical: true });
    expect(value.success).toBe(true);
    expect(value.degree).toBe('extraordinary');
    expect(rolls).toHaveLength(2);
  });
});

describe('TOR: herramientas de Strider Mode', () => {
  it('Tabla de lo que se Cuenta: umbral por probabilidad', () => {
    expect(tellingTable(scriptedRng([6]), 'middling').value.answer).toBe('yes');
    expect(tellingTable(scriptedRng([5]), 'middling').value.answer).toBe('no');
    expect(tellingTable(scriptedRng([1]), 'certain').value.answer).toBe('yes');
    expect(tellingTable(scriptedRng([9]), 'unthinkable').value.answer).toBe('no');
    const rune = tellingTable(scriptedRng([12]), 'unthinkable').value;
    expect(rune).toMatchObject({ answer: 'yes', extreme: true });
    expect(tellingTable(scriptedRng([11]), 'certain').value).toMatchObject({
      answer: 'no',
      extreme: true,
    });
  });

  it('Tabla del Saber: una Proeza y un Éxito por columna', () => {
    const { value } = loreTable(scriptedRng([11, 2, 12, 6, 5, 3]), ['action', 'aspect', 'focus']);
    expect(value.map((e) => [e.column, e.section, e.row])).toEqual([
      ['action', 0, 2],
      ['aspect', 11, 6],
      ['focus', 5, 3],
    ]);
  });

  it('Fortuna y Mala Fortuna mueven el Ojo solo con su cara', () => {
    expect(fortuneTable(scriptedRng([11]), 'fortune').value.eyeAwarenessDelta).toBe(-1);
    expect(fortuneTable(scriptedRng([11]), 'illFortune').value.eyeAwarenessDelta).toBe(2);
    expect(fortuneTable(scriptedRng([4]), 'illFortune').value.eyeAwarenessDelta).toBe(0);
  });

  it('sucesos de viaje: cara → suceso y fila → habilidad', () => {
    expect(journeyEventFor('eye')).toBe('terrible-misfortune');
    expect(journeyEventFor(1)).toBe('despair');
    expect(journeyEventFor(3)).toBe('ill-choices');
    expect(journeyEventFor(7)).toBe('mishap');
    expect(journeyEventFor(8)).toBe('short-cut');
    expect(journeyEventFor(10)).toBe('chance-meeting');
    expect(journeyEventFor('rune')).toBe('joyful-sight');
    // Región oscura: Desfavorecida (peor de dos).
    const dark = journeyEvent(scriptedRng([9, 11, 1]), 'dark', 'hard').value;
    expect(dark.event).toBe('terrible-misfortune');
    expect(dark.noteworthyEncounter).toBe(true);
    expect(dark.fatigue).toBe(3);
    expect(dark.skillDiceModifier).toBe(-1);
  });

  it('Comunidad: 3 en solitario o pareja, uno por héroe en Compañía', () => {
    expect(fellowshipScore(['hobbits-of-the-shire'], 'bilbo')).toBe(5);
    expect(fellowshipScore(['men-of-bree', 'bardings'], null)).toBe(4);
    expect(fellowshipScore(['bardings', 'bardings', 'bardings', 'bardings'], 'gilraen')).toBe(4);
  });

  it('Umbral de Caza por región y modificadores', () => {
    expect(huntThreshold('border', [])).toBe(18);
    expect(huntThreshold('dark', ['wizard-blessing', 'great-renown'])).toBe(16);
  });

  it('Conciencia del Ojo inicial: solo y en Compañía', () => {
    expect(startingEyeAwareness([{ culture: 'elves-of-lindon', valour: 4, famousItems: 1 }])).toBe(
      4,
    );
    expect(
      startingEyeAwareness([
        { culture: 'dwarves-of-durins-folk', valour: 1 },
        { culture: 'hobbits-of-the-shire', valour: 4, famousItems: 1 },
      ]),
    ).toBe(1 + 1 + 2);
  });

  it('el Ojo nunca baja de 0 y avisa al llegar al umbral', () => {
    expect(changeEyeAwareness(1, -3, 16).value.to).toBe(0);
    expect(changeEyeAwareness(15, 1, 16).value.hunt).toBe(true);
    expect(revelationEpisode(scriptedRng([5])).value.face).toBe(5);
  });

  it('todas las reglas TOR están en el catálogo', () => {
    for (const id of TOR_RULE_IDS) expect(RULE_IDS).toContain(id);
  });
});

describe('TOR: datos', () => {
  it('cada fila de atributos suma 14 y las referencias existen', () => {
    for (const culture of TOR_CULTURES) {
      const data = TOR_CULTURE_DATA[culture];
      expect(data.attributeSets).toHaveLength(6);
      for (const set of data.attributeSets) expect(set.strength + set.heart + set.wits).toBe(14);
      expect(data.features).toHaveLength(8);
      for (const f of data.features) expect(TOR_FEATURES).toContain(f);
      for (const s of data.favouredOptions) expect(TOR_SKILLS).toContain(s);
    }
    for (const calling of Object.values(TOR_CALLING_DATA)) {
      expect(calling.favouredOptions).toHaveLength(3);
      expect(TOR_FEATURES).toContain(calling.feature);
    }
  });
});

const hobbit: TorHeroBuild = {
  name: 'Pía Tallarrisas',
  culture: 'hobbits-of-the-shire',
  attributeRow: 1,
  cultureFavoured: TOR_CULTURE_DATA['hobbits-of-the-shire'].favouredOptions[0],
  combatPrimary: TOR_CULTURE_DATA['hobbits-of-the-shire'].combatOptions[0],
  combatSecondary: 'swords',
  features: TOR_CULTURE_DATA['hobbits-of-the-shire'].features.slice(0, 2),
  calling: 'treasure-hunter',
  callingFavoured: TOR_CALLING_DATA['treasure-hunter'].favouredOptions.slice(0, 2),
  experienceSkills: {},
  experienceProficiencies: {},
  weapons: ['short-sword', 'bow'],
  armour: 'leather-shirt',
  helm: false,
  shield: null,
  virtue: 'hardiness',
  reward: 'close-fitting',
  rewardTarget: 'armour',
};

describe('TOR: creación de héroes', () => {
  it('una construcción completa es válida', () => {
    expect(validateTorBuild(hobbit)).toEqual([]);
  });

  it('calcula NO, Aguante, Esperanza, Parada y Carga', () => {
    const culture = TOR_CULTURE_DATA['hobbits-of-the-shire'];
    const row = culture.attributeSets[0] ?? { strength: 0, heart: 0, wits: 0 };
    const sheet = computeTorSheet(hobbit);
    expect(sheet.tn.strength).toBe(20 - row.strength);
    expect(sheet.maxEndurance).toBe(culture.base.endurance + row.strength + 2);
    expect(sheet.maxHope).toBe(culture.base.hope + row.heart);
    expect(sheet.parry).toBe(culture.base.parry + row.wits);
    expect(sheet.skills[hobbit.cultureFavoured].favoured).toBe(true);
    expect(sheet.proficiencies[hobbit.combatPrimary]).toBe(2);
    expect(sheet.proficiencies.swords).toBe(1);
    expect(sheet.valour).toBe(1);
    expect(sheet.favouredRolls).toEqual(['wisdom']);
    expect(sheet.features).toHaveLength(3);
  });

  it('la Experiencia previa cuesta 1/2/3/5 por paso de habilidad', () => {
    const culture = TOR_CULTURE_DATA['hobbits-of-the-shire'];
    const skill = TOR_SKILLS.find((s) => culture.skills[s] === 0) ?? 'awe';
    const sheet = computeTorSheet({ ...hobbit, experienceSkills: { [skill]: 4 } });
    expect(sheet.skills[skill].rank).toBe(4);
    expect(sheet.experienceSpent).toBe(11);
    expect(
      validateTorBuild({ ...hobbit, experienceSkills: { [skill]: 4 } }, 'company'),
    ).toContainEqual(expect.objectContaining({ code: 'experienceOverBudget' }));
    expect(validateTorBuild({ ...hobbit, experienceSkills: { [skill]: 4 } }, 'solo')).toEqual([]);
    expect(previousExperienceBudget(1)).toBe(15);
    expect(previousExperienceBudget(2)).toBe(15);
    expect(previousExperienceBudget(3)).toBe(10);
    expect(computeTorSheet(hobbit, 'pair').tn.wits).toBe(computeTorSheet(hobbit).tn.wits - 2);
    expect(computeTorSheet(hobbit, 'solo').strider).toBe(true);
  });

  it('detecta elecciones inválidas', () => {
    const codes = validateTorBuild({
      ...hobbit,
      name: ' ',
      combatSecondary: hobbit.combatPrimary,
      features: ['tall', 'tall'],
      weapons: ['great-axe'],
      shield: 'great-shield',
      reward: 'keen',
      rewardTarget: 'sword',
    }).map((p) => p.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'nameRequired',
        'combatSecondaryDiffers',
        'featuresCount',
        'featureNotInCulture',
        'gearForbidden',
        'standardTooLow',
        'rewardTargetNotOwned',
      ]),
    );
  });

  it('los Montaraces deben elegir su +1 de Reyes de los Hombres', () => {
    const ranger: TorHeroBuild = {
      ...hobbit,
      culture: 'rangers-of-the-north',
      cultureFavoured: TOR_CULTURE_DATA['rangers-of-the-north'].favouredOptions[0],
      combatPrimary: TOR_CULTURE_DATA['rangers-of-the-north'].combatOptions[0],
      combatSecondary: TOR_CULTURE_DATA['rangers-of-the-north'].combatOptions[1],
      features: TOR_CULTURE_DATA['rangers-of-the-north'].features.slice(0, 2),
      weapons: [],
      reward: 'close-fitting',
    };
    expect(validateTorBuild(ranger).map((p) => p.code)).toContain('kingsOfMenRequired');
    const row = TOR_CULTURE_DATA['rangers-of-the-north'].attributeSets[0] ?? {
      strength: 0,
      heart: 0,
      wits: 0,
    };
    expect(computeTorSheet({ ...ranger, kingsOfMen: 'wits' }).tn.wits).toBe(20 - row.wits - 1);
  });

  it('condiciones: Fatigado, Abatido y Sombra ≥ Esperanza máxima', () => {
    const sheet = computeTorSheet(hobbit);
    const state = initialTorState(sheet);
    expect(torConditions(sheet, state)).toEqual({
      weary: false,
      miserable: false,
      wounded: false,
      illFavouredAll: false,
    });
    expect(torConditions(sheet, { ...state, endurance: sheet.load }).weary).toBe(true);
    expect(torConditions(sheet, { ...state, hope: 2, shadow: 1, shadowScars: 1 }).miserable).toBe(
      true,
    );
    expect(torConditions(sheet, { ...state, shadow: sheet.maxHope }).illFavouredAll).toBe(true);
  });
});
