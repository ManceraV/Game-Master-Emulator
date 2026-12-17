/**
 * Tools MCP de The One Ring 2e + Strider Mode (docs/07-the-one-ring.md). Llaman a los mismos casos
 * de uso que REST (modules/tor/service.ts): misma autorización y mismo registro firmado.
 */
import {
  foeName,
  fortuneText,
  journeyDetailText,
  loreWord,
  mapPlaceName,
  revelationText,
  rewardText,
  torDescription,
  torName,
  torProblemText,
  torQuest,
} from '@gme/content';
import {
  BookKey,
  CreateTorHeroRequest,
  Odds,
  type OracleEvent,
  TorCombatAttackRequest,
  TorCombatEndRequest,
  TorCombatFoesRequest,
  TorCombatStanceRequest,
  TorCombatStartRequest,
  TorCombatTaskRequest,
  TorCompany,
  TorCouncilEndRequest,
  TorCouncilStartRequest,
  TorAdvanceRequest,
  TorEyeRequest,
  TorFellowshipEndRequest,
  TorHardenWillRequest,
  TorMadnessRequest,
  TorFocusHarmRequest,
  TorQuestEndRequest,
  TorQuestStartRequest,
  TorFellowshipShadowRequest,
  TorFellowshipStartRequest,
  TorFoeSpec,
  TorMilestoneRequest,
  TorUndertakingRequest,
  TorFortuneRequest,
  TorHarmRequest,
  TorHeroBuild,
  TorHeroState,
  TorJourneyEventRequest,
  TorLoreRequest,
  TorPlayResponse,
  TorRestRequest,
  TorRevelationRequest,
  TorRollRequest,
  TorSkill,
  TorTellingRequest,
  UpdateTorCompanyRequest,
} from '@gme/contracts';
import {
  adversaryStats,
  HARM_REPEAT,
  heroOrder,
  heroVirtueIds,
  isRollVirtue,
  levelCost,
  holdingPeril,
  terrainAt,
  TELLING_FOR_ODDS,
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
  atMadness,
  shadowPathComplete,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  COUNCIL_INTERACTION_SKILLS,
  COUNCIL_INTRODUCTION_SKILLS,
  TOR_MILESTONE_DATA,
  TOR_MILESTONES,
  TOR_UNDERTAKING_DATA,
  TOR_UNDERTAKINGS,
} from '@gme/engine';
import { z } from 'zod';
import { AppError, ruleViolation } from '../../../http/errors.ts';
import { bookFoe, gmRun } from '../../books/gm.ts';
import * as books from '../../books/play.ts';
import * as tor from '../../tor/service.ts';
import {
  explainEvents,
  type McpToolContext,
  type McpToolModule,
  ok,
  PLAY,
  pendingCorrections,
  READ_ONLY,
  run,
} from './kit.ts';

const adventureId = z.uuid().describe('Adventure id (from list_campaigns or get_adventure_state).');
const campaignId = z
  .uuid()
  .describe('Campaign id (from list_campaigns, or campaign.id in get_adventure_state).');
const heroId = z.uuid().describe('Hero id (from tor_get_company).');

type Company = z.output<typeof TorCompany>;
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;

// ── Resúmenes para el modelo (en inglés) ───────────────────────────────────

function heroSummary(hero: Company['heroes'][number], fellowship = false) {
  const { sheet, state, conditions } = hero;
  return {
    id: hero.id,
    name: hero.name,
    player: hero.playerName,
    culture: torName('cultures', hero.build.culture, 'en'),
    calling: torName('callings', hero.build.calling, 'en'),
    attributes: sheet.attributes,
    targetNumbers: sheet.tn,
    endurance: `${state.endurance}/${sheet.maxEndurance}`,
    hope: `${state.hope}/${sheet.maxHope}`,
    shadow: state.shadow,
    shadowScars: state.shadowScars,
    shadowPath: torName('shadowPaths', TOR_CALLING_DATA[hero.build.calling].shadowPath, 'en'),
    flaws: state.flaws.map((f) => ({ id: f, name: torName('flaws', f, 'en') })),
    madness: madnessNote(hero, fellowship),
    fatigue: state.fatigue,
    load: sheet.load,
    parry: sheet.parry + sheet.shieldParry,
    protection: sheet.protection,
    valour: state.valour,
    wisdom: state.wisdom,
    skillPoints: state.skillPoints,
    adventurePoints: state.adventurePoints,
    virtues: [{ virtue: hero.build.virtue }, ...hero.advancement.virtues].map((v) =>
      torName('virtues', v.virtue, 'en'),
    ),
    ...virtueSummary(hero),
    rewards: [
      { reward: hero.build.reward, target: hero.build.rewardTarget },
      ...hero.advancement.rewards,
    ].map((r) => rewardText(r, 'en')),
    heir: hero.advancement.heir,
    conditions: Object.entries(conditions)
      .filter(([, on]) => on)
      .map(([name]) => name),
    skills: Object.fromEntries(
      Object.entries(sheet.skills)
        .filter(([, line]) => line.rank > 0 || line.favoured)
        .map(([skill, line]) => [skill, `${line.rank}${line.favoured ? ' (favoured)' : ''}`]),
    ),
    combat: sheet.proficiencies,
    features: sheet.features.map((f) => torName('features', f, 'en')),
    strider: sheet.strider,
  };
}

/** Virtudes que el jugador elige en una tirada (`virtue`) y lo que ya gastó. */
function virtueSummary(hero: Company['heroes'][number]) {
  const choose = heroVirtueIds(hero.build, hero.advancement, hero.state).filter(isRollVirtue);
  return {
    ...(choose.length > 0 && {
      virtuesToChoose: choose.map((v) => ({
        virtue: v,
        name: torName('virtues', v, 'en'),
        effect: torDescription('virtues', v, 'en'),
      })),
    }),
    ...(Object.keys(hero.state.virtueUses).length > 0 && { virtueUses: hero.state.virtueUses }),
    ...(hero.state.brokenSpells.length > 0 && { brokenSpells: hero.state.brokenSpells }),
  };
}

/** Al borde de la locura: qué toca (ataque de locura, o caer ante la Sombra con el Sendero completo). */
function madnessNote(hero: Company['heroes'][number], fellowship: boolean): string | null {
  const limit = {
    shadow: hero.state.shadow,
    shadowScars: hero.state.shadowScars,
    maxHope: hero.sheet.maxHope,
  };
  if (!atMadness(limit)) return null;
  if (fellowship) {
    return 'Ended the Adventuring Phase at the edge of madness: by the book the hero leaves the Company. Tell the players and offer tor_retire_hero (or an heir); nothing happens automatically.';
  }
  return shadowPathComplete(hero.build.calling, hero.state.flaws)
    ? 'Fallen: all four Flaws of the Shadow Path and Shadow at maximum Hope. The hero falls to the Shadow and leaves play: agree on their fate with the player, then tor_retire_hero (or tor_create_hero with heirOf if an heir is ready).'
    : 'At the edge of madness: every roll is Ill-favoured. When it fits the story, narrate a bout of madness and call tor_bout_of_madness.';
}

type Hero = Company['heroes'][number];

/** Lo que cambia de un héroe al jugar; su hoja no cambia y se lee con `tor_get_company`. */
function heroNow(hero: Hero) {
  const { sheet, state, conditions, advancement } = hero;
  const inPlay = Object.entries(conditions).flatMap(([name, on]) => (on ? [name] : []));
  const virtues = heroVirtueIds(hero.build, advancement, state).filter(isRollVirtue);
  const madness = madnessNote(hero, false);
  return {
    id: hero.id,
    name: hero.name,
    endurance: `${state.endurance}/${sheet.maxEndurance}`,
    hope: `${state.hope}/${sheet.maxHope}`,
    ...(state.shadow > 0 && { shadow: state.shadow }),
    ...(state.shadowScars > 0 && { shadowScars: state.shadowScars }),
    ...(state.fatigue > 0 && { fatigue: state.fatigue }),
    ...(inPlay.length > 0 && { conditions: inPlay }),
    ...(madness && { madness }),
    ...(state.flaws.length > 0 && {
      flaws: state.flaws.map((f) => ({ id: f, name: torName('flaws', f, 'en') })),
    }),
    ...(virtues.length > 0 && { virtuesToChoose: virtues }),
    ...(Object.keys(state.virtueUses).length > 0 && { virtueUses: state.virtueUses }),
  };
}

/**
 * La Compañía tras una jugada: solo lo que se mueve. Con las hojas enteras, cada tirada ocupaba más
 * de mil tokens en la conversación de Claude. En la Fase de Comunidad sí van: se gastan puntos.
 */
function companyNow(company: Company, newFoes: boolean) {
  if (company.phase === 'fellowship') return companySummary(company);
  const journey = company.combat ? null : journeySummary(company.journey);
  const roles = journey ? rolesSummary(company) : null;
  const council = councilSummary(company);
  return {
    campaignId: company.campaignId,
    region: company.region,
    fellowship: company.fellowship,
    eyeAwareness: company.eye,
    heroes: company.heroes.map(heroNow),
    ...(journey && {
      journey: {
        from: journey.from,
        to: journey.to,
        hexes: journey.hexes,
        progress: journey.progress,
        daysSoFar: journey.daysSoFar,
        terrainHere: journey.terrainHere,
        ...(journey.pendingEvent && { pendingEvent: journey.pendingEvent }),
        next: journey.next,
      },
    }),
    ...(roles && 'missing' in roles && { journeyRoles: roles }),
    ...(company.combat && { combat: combatSummary(company, newFoes) }),
    ...(council && { council }),
    more: 'Full hero sheets: tor_get_company.',
  };
}

function companySummary(company: Company) {
  return {
    campaignId: company.campaignId,
    mode: company.mode,
    name: company.name,
    patron: company.patron,
    safeHaven: company.safeHaven,
    region: company.region,
    phase: company.phase,
    fellowshipPhase: company.fellowshipPhase,
    songs: company.songs,
    strengthened: company.strengthened,
    ponderedMaps: company.ponderedMaps,
    fellowship: company.fellowship,
    eyeAwareness: company.eye,
    huntModifiers: company.huntModifiers,
    journey: journeySummary(company.journey),
    useFortuneTables: company.useFortuneTables,
    heroes: company.heroes.map((h) => ({
      ...heroSummary(h, company.phase === 'fellowship'),
      fellowshipFocus:
        company.mode === 'solo'
          ? null
          : (company.heroes.find((o) => o.id === h.state.fellowshipFocus)?.name ?? null),
    })),
    journeyRoles: rolesSummary(company),
    combat: combatSummary(company),
    council: councilSummary(company),
    quest: questSummary(company),
    questsDone: company.questsDone,
    savedFoes: company.ownFoes.map((f) => f.name),
  };
}

/** Papeles de viaje (3-4 héroes): quién ocupa cada uno, o qué falta. */
function rolesSummary(company: Company) {
  if (company.mode !== 'company') return null;
  const roles = company.journeyRoles;
  if (!roles) {
    return {
      missing:
        'Assign journey roles before travelling: tor_update_company journeyRoles {guide: [one id], hunter, lookout, scout: [ids]}; every hero holds at least one role.',
    };
  }
  const name = (id: string) => company.heroes.find((h) => h.id === id)?.name ?? id;
  return Object.fromEntries(Object.entries(roles).map(([role, ids]) => [role, ids.map(name)]));
}

/** La misión de Mecenas en curso: el encargo, sus preguntas, lo apuntado y qué toca. */
function questSummary(company: Company) {
  const q = company.quest;
  if (!q) return null;
  const text = torQuest(q.patron, q.number, 'en');
  return {
    patron: torName('patrons', q.patron, 'en'),
    patronId: q.patron,
    number: q.number,
    task: text.task,
    questions: text.questions,
    notes: q.notes,
    next: 'Play it out. Note answers and the destination with tor_update_company questNotes; when the errand is done, tor_quest_end outcome "completed" (then award "complete-patron-mission"), or "abandoned".',
  };
}

/** El consejo en curso: cuánto llevan y qué toca. */
function councilSummary(company: Company) {
  const c = company.council;
  if (!c) return null;
  const spokesperson = company.heroes.find((h) => h.id === c.spokespersonId)?.name ?? null;
  const timeUp = c.timeLimit !== null && c.attempts >= c.timeLimit;
  const next =
    c.timeLimit === null
      ? `Introduction: the spokesperson rolls ${COUNCIL_INTRODUCTION_SKILLS.join(', ')} (tor_council_roll).`
      : timeUp
        ? 'Time is up: ask the players to choose failure or success with woe (tor_council_end choice).'
        : `Interaction: ${String(c.timeLimit - c.attempts)} roll(s) left; each hero speaks with ${COUNCIL_INTERACTION_SKILLS.join(', ')} (tor_council_roll).`;
  return {
    goal: c.goal,
    audience: c.audience,
    resistance: c.resistance,
    attitude: c.attitude,
    successes: c.successes,
    rolls: c.timeLimit === null ? null : `${String(c.attempts)}/${String(c.timeLimit)}`,
    spokesperson,
    introductionFailed: c.introductionFailed,
    next,
  };
}

/** El viaje en curso: por dónde va la Compañía y qué toca ahora. */
function journeySummary(j: Company['journey']) {
  if (!j) return null;
  const legEnd = j.legs.find((end) => end > j.progress) ?? j.hexes;
  const area = holdingPeril(j.perils, j.progress);
  // Tras cada Tirada de Marcha que no termina etapa hay un suceso en ese hexágono.
  const eventDue =
    j.progress > 0 && !j.legs.includes(j.progress) && !j.stops.some((s) => s.hex === j.progress);
  const next =
    j.hexes === 0
      ? 'Count the hexes first (tor_update_company journey.hexes), or use two Eriador places.'
      : j.pending
        ? `Next: resolve the journey event "${torName('journeyEvents', j.pending.event, 'en')}" with tor_roll kind "skill", skill "${j.pending.skill}", resolveEvent: true.`
        : j.progress >= j.hexes
          ? 'Arrived: the journey is over. End it with tor_update_company journey: null.'
          : area
            ? `Next: tor_journey_event. The Company cannot leave the Perilous Area${area.name ? ` "${area.name}"` : ''} before facing ${String(area.left)} more event(s).`
            : eventDue
              ? 'Next: tor_journey_event. The Company has just marched and faces an event here.'
              : `Next: a Marching Test (tor_roll kind "skill", skill "travel", march: true). ${String(legEnd - j.progress)} hexes left in this leg.`;
  return {
    from: j.from,
    to: j.to,
    season: j.season === 'summer' ? 'spring/summer' : 'autumn/winter',
    hexes: j.hexes,
    progress: j.progress,
    daysSoFar: j.days,
    legEnds: j.legs,
    terrainHere: j.hexes > 0 ? terrainAt(j.terrain, j.progress, j.perils) : null,
    mounted: j.mounted,
    forcedMarch: j.forced,
    perilousAreas: j.perils.map((p) => ({
      name: p.name,
      hexes: `${String(p.from)}-${String(p.to)}`,
      peril: p.rating,
      eventsLeft: p.left,
    })),
    pendingEvent: j.pending
      ? {
          event: torName('journeyEvents', j.pending.event, 'en'),
          skill: j.pending.skill,
          // Siempre una lista, aunque le toque a un solo héroe; vacía si cualquiera puede.
          heroIds:
            j.pending.targets.length > 0
              ? j.pending.targets
              : j.pending.heroId === null
                ? []
                : [j.pending.heroId],
        }
      : null,
    route: j.waypoints.flatMap((w) => {
      const name = mapPlaceName(w.place, 'en');
      return name ? [`${name} (hex ${String(w.hex)})`] : [];
    }),
    events: j.stops.map(
      (s) => `${torName('journeyEvents', s.event, 'en')} at hex ${String(s.hex)}`,
    ),
    next,
  };
}

type FoeStats = NonNullable<Company['combat']>['foes'][number]['stats'];

function attackSummary(a: FoeStats['attacks'][number]) {
  const specials = a.specials.map((x) => torName('combatSpecials', x, 'en'));
  return `${torName('foeAttacks', a.id, 'en')} ${String(a.rating)} (damage ${String(a.damage)}, injury ${String(a.injury)}${a.ranged ? ', ranged' : ''}${specials.length > 0 ? `, ${specials.join(', ')}` : ''})`;
}

function statsSummary(stats: FoeStats) {
  return {
    attributeLevel: stats.attributeLevel,
    might: stats.might,
    parry: stats.parry,
    armour: stats.armour,
    attacks: stats.attacks.map(attackSummary),
    abilities: stats.abilities.map((x) => torName('fellAbilities', x, 'en')),
  };
}

/** El combate en curso, para que el modelo sepa a quién le toca y cómo está cada cual. */
function combatSummary(company: Company, withStats = true) {
  const c = company.combat;
  if (!c) return null;
  const heroName = (id: string) => company.heroes.find((h) => h.id === id)?.name ?? id;
  const foeLabel = (id: string) => {
    const foe = c.foes.find((f) => f.id === id);
    return foe ? foeName(foe, 'en') : id;
  };
  return {
    round: c.round,
    description: c.description,
    conditions: [
      c.darkness && 'darkness',
      c.sunlight && 'sunlight',
      c.fire && 'fire',
      c.cramped && 'cramped quarters',
      c.inspiredRound === c.round && 'the whole Company is Inspired this round',
    ].filter((x) => x !== false),
    ...(c.fit && {
      fit: `Adjusted for ${String(c.fit.heroes)} hero(es), the adventure wants ${String(c.fit.table)}: ${String(c.fit.missing)} foe(s) left out${c.fit.weakened > 0 ? `, ${String(c.fit.weakened)} leader(s) weakened` : ''}. tor_combat_unadjust brings the full fight.`,
    }),
    heroOrder: heroOrder(c).map(heroName),
    heroes: c.heroes.map((s) => ({
      heroId: s.heroId,
      name: heroName(s.heroId),
      stance: s.stance,
      notes: [
        s.left && 'left the fight',
        s.dying && 'dying',
        s.asleep && 'asleep',
        s.daunted && 'daunted (no Hope this fight)',
        s.seizedBy !== null && `seized by ${foeLabel(s.seizedBy)}`,
        s.shieldBroken && 'shield broken',
        s.fendOff > 0 && `fending off (${String(s.fendOff)})`,
        s.protectDice > 0 && `protected (+${String(s.protectDice)}d)`,
        s.shotDice > 0 && `prepared shot (+${String(s.shotDice)}d)`,
      ].filter((x) => x !== false),
    })),
    foes: c.foes.map((f) =>
      f.status === 'active'
        ? {
            id: f.id,
            name: foeName(f, 'en'),
            status: f.status,
            endurance: `${String(f.endurance)}/${String(f.stats.endurance)}`,
            [f.stats.pool]: `${String(f.pool)}/${String(f.stats.poolMax)}`,
            engagedWith: f.engagedWith === null ? null : heroName(f.engagedWith),
            weary: f.weary,
            wounds: f.wounds,
            ...(withStats && statsSummary(f.stats)),
          }
        : { id: f.id, name: foeName(f, 'en'), status: f.status },
    ),
  };
}

type March = NonNullable<Extract<SystemRoll['value'], { action: 'roll' }>['march']>;

/** « Except Bran: 0 (Endurance of the Ranger).» */
const reliefHint = (reliefs: March['reliefs']) =>
  reliefs
    .map((r) => ` ${r.heroName} only ${String(r.fatigue)} (${torName('virtues', r.virtue, 'en')}).`)
    .join('');

function marchHint(m: March): string {
  const forced =
    m.forced && m.fatigue > 0
      ? ` Forced march: every hero gains ${String(m.fatigue)} Fatigue (apply with tor_update_hero).${reliefHint(m.reliefs)}`
      : '';
  const moved = `The Company advances ${String(m.to - m.from)} hexes (hex ${String(m.to)} of ${String(m.hexes)}; ${String(m.totalDays)} days on the road).${forced}`;
  const arrival =
    'Arrival: each hero rolls TRAVEL (tor_roll, journey: true); a success removes 1 Fatigue + 1 per icon (tor_update_hero). Mounts remove their Vigour first.';
  if (m.finished)
    return `${moved} The journey ends. ${arrival} Then end the journey with tor_update_company journey: null.`;
  if (m.arrived)
    return `${moved} End of this leg. ${arrival} Then go on with the next Marching Test.`;
  if (m.peril)
    return `${moved} The Company enters a Perilous Area${m.peril.name ? ` ("${m.peril.name}")` : ''} and stops: it must face ${String(m.peril.left)} event(s) before the next Marching Test. Describe the dangerous ground, then call tor_journey_event.`;
  return `${moved} Now call tor_journey_event: the event happens here. Describe the road so far.`;
}

type JourneyOutcome = NonNullable<Extract<SystemRoll['value'], { action: 'roll' }>['journeyEvent']>;

/** La tirada que resuelve un suceso: los días ya cambiaron; lo del héroe se apunta en su ficha. */
function journeyOutcomeHint(o: JourneyOutcome, success: boolean): string {
  const name = torName('journeyEvents', o.event, 'en');
  const days = o.days
    ? ` The journey is now ${String(o.totalDays)} day(s) long (${o.days > 0 ? '+' : ''}${String(o.days)}, already applied).`
    : '';
  const next = ' Narrate how the event ends; then the next step of the journey.';
  if (!o.applies) {
    return `Event "${name}": ${success ? 'overcome, no consequences' : 'the chance slips away'}.${next}`;
  }
  const who = o.everyone ? 'every hero' : 'the hero who rolled';
  const effect = {
    wound: `${who} is Wounded (tor_update_hero)`,
    shadow: `${who} gains ${String(o.amount)} Shadow (Dread; tor_update_hero, and tor_eye for the Eye)`,
    fatigue: `${who} gains ${String(o.amount)} more Fatigue (tor_update_hero)`,
    hope: `${who} regains ${String(o.amount)} Hope (tor_update_hero)`,
    noFatigue: 'this event brings no Fatigue after all, and the meeting favours the Company',
    none: '',
  }[o.effect ?? 'none'];
  return `Event "${name}" resolved${effect ? `: ${effect}` : ''}.${days}${next}`;
}

type CouncilProgress = NonNullable<Extract<SystemRoll['value'], { action: 'roll' }>['council']>;

function councilHint(p: CouncilProgress, success: boolean): string {
  if (p.stage === 'introduction') {
    return `${success ? 'A good Introduction' : 'A failed Introduction (falling short now means disaster)'}: ${String(p.timeLimit)} Interaction roll(s) to reach ${String(p.resistance)} successes. Roleplay the conversation; each hero then rolls with tor_council_roll.`;
  }
  const tally = `${String(p.successes)}/${String(p.resistance)} successes after ${String(p.attempts)}/${String(p.timeLimit)} rolls`;
  switch (p.result) {
    case 'success':
      return `${tally}: the audience agrees (the council ends by itself, next event).`;
    case 'disaster':
      return `${tally}: time is up and the council ends in disaster (next event).`;
    case 'timeUp':
      return `${tally}: time is up. Ask the players: failure, or success with woe? Then tor_council_end with choice.`;
    case null:
      return `${tally}. Keep the conversation going and roll again; a speech that touches what the audience cares about earns modifierDice 1 or 2.`;
  }
}

const virtuesHint = (virtues: readonly string[]) =>
  virtues.length > 0
    ? ` Virtue${virtues.length > 1 ? 's' : ''}: ${virtues.map((v) => torName('virtues', v, 'en')).join(', ')}.`
    : '';

const face = (f: 'eye' | 'rune' | number) =>
  f === 'eye' ? 'Eye' : f === 'rune' ? 'Gandalf rune' : String(f);

/** Pista en inglés para interpretar cada evento TOR. */
function torHint(event: SystemRoll): string {
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      const outcome = v.success
        ? `${v.degree === 'extraordinary' ? 'Extraordinary' : v.degree === 'great' ? 'Great' : 'Plain'} success`
        : 'Failure';
      const icons =
        v.success && v.icons > 0
          ? ` ${v.icons} icon(s): grant that many special successes (faster, more, better, extra benefit).`
          : '';
      const shadow = v.shadowGained !== null ? ` The hero gains ${v.shadowGained} Shadow.` : '';
      const eye =
        (v.eye ? ` Eye Awareness ${v.eye.from} → ${v.eye.to}.` : '') +
        (v.support
          ? ` ${v.support.heroName} supported (+${v.support.dice}d${v.support.focus ? ', their Fellowship Focus' : ''}).`
          : '') +
        virtuesHint(v.virtues) +
        (v.virtueShadow > 0 ? ` The Virtue cost ${String(v.virtueShadow)} Shadow.` : '');
      if (v.march)
        return `${v.heroName}: Marching Test, ${outcome.toLowerCase()} (${v.total} vs TN ${v.tn}).${eye} ${marchHint(v.march)}`;
      if (v.journeyEvent)
        return `${v.heroName}: ${outcome} (${v.total} vs TN ${v.tn}).${eye} ${journeyOutcomeHint(v.journeyEvent, v.success)}`;
      if (v.council)
        return `${v.heroName}: ${outcome} (${v.total} vs TN ${v.tn}).${eye} ${councilHint(v.council, v.success)}`;
      return `${v.heroName}: ${outcome} (${v.total} vs TN ${v.tn}, Feat die ${v.feat ? face(v.feat.kept) : '—'}).${icons}${shadow}${eye} Narrate the result; on a failure, complicate the situation rather than stopping the story.`;
    }
    case 'telling':
      return `${v.answer === 'yes' ? 'Yes' : 'No'}${v.extreme ? (v.answer === 'yes' ? ' — emphatic, with an extra benefit (rune)' : ' — emphatic, with an added complication (Eye)') : ''}. Narrate the answer as a fact of the world.`;
    case 'lore': {
      const words = v.entries.map(
        (e) =>
          `${torName('loreColumns', e.column, 'en')}: "${loreWord(e.column, e.section, e.row, 'en')}"`,
      );
      return `Lore Table: ${words.join(', ')}. Combine the words with the current situation into one concrete idea.`;
    }
    case 'fortune':
      return `${v.table === 'fortune' ? 'Fortune (a twist in the heroes’ favour)' : 'Ill-Fortune (a twist against the heroes)'}: ${fortuneText(v.table, v.entry, 'en')}`;
    case 'journeyEvent': {
      const name = torName('journeyEvents', v.event, 'en');
      const detail = journeyDetailText(v.event, v.row, 'en');
      const consequence = v.group
        ? torDescription('groupEvents', v.event, 'en')
        : torDescription('journeyEvents', v.event, 'en');
      const who = v.role
        ? `It falls to the ${torName('journeyRoles', v.role, 'en')} (Success die ${String(v.targetDie)}): the hero holding that role rolls`
        : 'The target hero rolls';
      const args =
        v.hex !== null
          ? ', resolveEvent true: the terrain dice and the change in days are applied by the app'
          : `${v.skillDiceModifier ? `, modifierDice ${v.skillDiceModifier}` : ''}, journey true`;
      const how = v.skill
        ? `${who} ${v.skill.toUpperCase()} (tor_roll kind "skill"${args}${v.role ? '; another hero in the same role may support with supportBy' : ''}). ${consequence}`
        : 'Noteworthy Encounter: play it as a short scene with characters met on the road.';
      const at = v.hex !== null ? ` at hex ${String(v.hex)}` : '';
      const fatigue = v.group
        ? `Fatigue ${v.fatigue} for every hero`
        : `Fatigue ${v.fatigue} for the target`;
      return `Journey event "${name}"${at} — ${detail}. ${fatigue} (apply with tor_update_hero).${reliefHint(v.reliefs)}${v.remembered ? ' Memory of Ancient Days: rolled as in a Border Land.' : ''} ${how}`;
    }
    case 'eye':
      return v.eye.hunt
        ? 'The Hunt threshold was reached: a Revelation Episode follows (next event).'
        : `Eye Awareness is ${v.eye.to}; the Hunt starts at ${v.eye.threshold}.`;
    case 'revelation':
      return `Revelation Episode: ${revelationText(v.entry, 'en')} Introduce this threat soon. Eye Awareness resets to ${v.eyeAfter}.`;
    case 'rest':
      return `${v.kind === 'short' ? 'Short Rest (about an hour)' : 'Prolonged Rest (a night’s sleep)'}: ${v.heroes
        .map(
          (h) =>
            `${h.heroName} Endurance ${String(h.endurance.from)} → ${String(h.endurance.to)}, Hope ${String(h.hope.from)} → ${String(h.hope.to)}, Fatigue ${String(h.fatigue.from)} → ${String(h.fatigue.to)}${virtuesHint(h.virtues)}`,
        )
        .join(
          '; ',
        )}. Already applied.${v.fellowship > 0 ? ` Fellowship left: ${String(v.fellowshipLeft)}.` : ''} Let the heroes talk while they rest.`;
    case 'harm': {
      const what = `${v.heroName}: ${torName('harmLevels', v.level, 'en').toLowerCase()} harm from ${torName('harmSources', v.source, 'en').toLowerCase()}`;
      if (v.unharmed) return `${what} — unharmed (rune). Narrate the lucky escape.`;
      const end = v.dying
        ? ' They are DYING: a HEALING roll (tor_roll) within the hour saves them, otherwise they die.'
        : v.wound
          ? ` They are Wounded (${torName('wounds', v.wound, 'en')}).`
          : '';
      const every = HARM_REPEAT[v.source];
      const again = every
        ? ` While they stay exposed, roll again ${{ 'half-hour': 'every half hour', round: 'every round', day: 'at the end of each day' }[every]}.`
        : '';
      return `${what}: Endurance ${String(v.endurance.from)} → ${String(v.endurance.to)} (already applied).${end}${virtuesHint(v.virtues)}${again}`;
    }
    case 'combatStart':
      return `Combat begins (round ${String(v.round)}) against ${v.foes.map((f) => foeName(f, 'en')).join(', ')}. Ask each player for a stance (tor_set_stance), then let heroes act in stance order (tor_attack or tor_combat_task), then call tor_adversary_attack.`;
    case 'combatStance':
      return 'Stances set. Heroes act in order: Forward, Open, Defensive, Rearward (Skirmish with Open). Each hero gets one action: tor_attack or tor_combat_task.';
    case 'combatAttack': {
      if (v.escape) {
        return v.escaped
          ? `${v.heroName} leaves the fight; nobody can attack them now.`
          : `${v.heroName} fails to break away and stays in the fight.`;
      }
      const foe = v.foe ? foeName(v.foe, 'en') : 'the foe';
      if (!v.roll?.success) return `${v.heroName} misses ${foe}. Narrate the parry or dodge.`;
      const left = v.change
        ? v.change.status === 'active'
          ? ` ${foe} has ${String(v.change.endurance.to)} Endurance left.`
          : ` ${foe} is ${v.change.status} — describe it.`
        : '';
      return `${v.heroName} hits ${foe} for ${String(v.damage)} damage${specialsHint(v.specials)}${v.piercing ? ' with a Piercing Blow' : ''}.${left}${virtuesHint(v.virtues)}`;
    }
    case 'combatFoeAttack': {
      const foe = foeName(v.foe, 'en');
      if (!v.roll.success) return `${foe} misses ${v.heroName}. Narrate the near miss.`;
      const wound = v.wound ? ` Wound: ${torName('wounds', v.wound, 'en')}.` : '';
      const out = v.endurance.to === 0 ? ` ${v.heroName} is knocked out.` : '';
      const extra = `${specialsHint(v.specials)}${v.poolSpent > 0 ? `, spending ${String(v.poolSpent)} Hate/Resolve to hit harder` : ''}`;
      return `${foe} hits ${v.heroName}${extra}: Endurance ${String(v.endurance.from)} → ${String(v.endurance.to)}.${wound}${out} Narrate the blow; hero trackers are already updated.`;
    }
    case 'combatFell':
      return `${foeName(v.foe, 'en')} uses ${torName('fellAbilities', v.ability, 'en')}: ${torDescription('fellAbilities', v.ability, 'en')}`;
    case 'combatRound': {
      const gone = v.morale.filter((m) => m.result !== 'hold');
      const morale =
        gone.length > 0
          ? ` Morale broke: ${gone.map((m) => `${m.foes.map((f) => foeName(f, 'en')).join(', ')} ${m.result}`).join('; ')}.`
          : '';
      return `Round ${String(v.round)} begins.${morale} Players may change stance (tor_set_stance); then heroes act again.`;
    }
    case 'combatTask':
      return `${v.heroName} ${v.roll.success ? 'succeeds at' : 'fails'} ${torName('combatTasks', v.task, 'en')}. ${torDescription('combatTasks', v.task, 'en')}${virtuesHint(v.virtues)}${v.secondary ? ' Secondary action: they can still attack this round.' : ''}`;
    case 'combatEnd':
      return `Combat over after ${String(v.rounds)} round(s): ${torName('combatOutcomes', v.outcome, 'en')}.${v.dying.length > 0 ? ' Some heroes are dying: make it the next scene.' : ''}${v.recovered.map((h) => ` Defiance: ${h.heroName} regains ${String(h.endurance.to - h.endurance.from)} Endurance.`).join('')} Narrate the aftermath. If the fight was dangerous, award tor_milestone "survive-dangerous-combat".`;
    case 'milestone':
      return `Milestone "${torName('milestones', v.milestone, 'en')}": ${v.heroes.map((h) => h.heroName).join(', ')} gain ${String(v.skillPoints)} Skill and ${String(v.adventurePoints)} Adventure points, to spend in the next Fellowship Phase. Only one milestone per scene or challenge.`;
    case 'fellowshipStart':
      return `${v.yule ? 'Yule: a' : 'A'} Fellowship Phase of ${String(v.days)} days${v.haven ? ` in ${v.haven}` : ''}. Hope, Endurance and Fatigue are already updated. Next: tor_spiritual_recovery (ask how much the adventure thwarted the Shadow: 0-3), then let each player spend points (tor_advance), choose undertakings (tor_undertaking) and finally tor_fellowship_end.`;
    case 'fellowshipShadow':
      return `Spiritual recovery: ${v.heroes.map((h) => `${h.heroName} −${String(h.removed)} Shadow`).join(', ')}. Shadow scars stay.`;
    case 'advance': {
      const bought = [
        ...v.skills.map((x) => `${torName('skills', x.skill, 'en')} ${String(x.to)}`),
        ...v.proficiencies.map((x) => `${x.proficiency} ${String(x.to)}`),
        ...(v.valour
          ? [`VALOUR ${String(v.valour.to)} (${rewardText(v.valour.reward, 'en')})`]
          : []),
        ...(v.wisdom
          ? [`WISDOM ${String(v.wisdom.to)} (${torName('virtues', v.wisdom.virtue.virtue, 'en')})`]
          : []),
      ];
      return `${v.heroName} raises ${bought.join(', ')}. Points left: ${String(v.skillPoints.to)} Skill, ${String(v.adventurePoints.to)} Adventure.`;
    }
    case 'undertaking': {
      const who = v.heroName ?? 'The Company';
      return `${who} chose "${torName('undertakings', v.undertaking, 'en')}"${v.free ? ' (free)' : ''}. ${torDescription('undertakings', v.undertaking, 'en')} Play it as a short scene.`;
    }
    case 'councilStart':
      return `Council${v.audience ? ` before ${v.audience}` : ''}: "${v.goal}". Resistance ${String(v.resistance)} (${torName('councilResistances', String(v.resistance), 'en').toLowerCase()}), ${v.attitude} audience${v.resistanceTelling || v.attitudeTelling ? ' (the Telling Table decided)' : ''}. Ask who speaks for the Company and how they introduce themselves, then tor_council_roll with Awe, Courtesy or Riddle.`;
    case 'councilEnd': {
      const how = {
        success: 'The audience grants the request. Narrate how the deal is sealed.',
        failure: v.withdrawn
          ? 'The Company withdrew: the request is not granted.'
          : 'The request is refused, with no further harm.',
        woe: 'They get it, at a price: use the Lore Table words in the next event to decide the price.',
        disaster:
          'The request is refused and the audience turns against the Company (thrown out, imprisoned, attacked…).',
      }[v.outcome];
      return `Council over: ${torName('councilOutcomes', v.outcome, 'en')} (${String(v.successes)}/${String(v.resistance)} successes). ${how} If it mattered, award tor_milestone "participate-in-council".`;
    }
    case 'madness':
      return `${v.heroName} suffers a bout of madness (${torName('bouts', v.bout, 'en')}: ${torDescription('bouts', v.bout, 'en')}) and becomes ${torName('flaws', v.flaw, 'en')} — ${torDescription('flaws', v.flaw, 'en')} ${String(v.removed)} Shadow removed (scars stay). Narrate the outburst and the regret after it. From now on, pass flaw "${v.flaw}" to tor_roll when this Flaw makes a roll worse.${v.lastStep ? ' The Shadow Path is complete: next time the hero reaches the limit, they fall to the Shadow.' : ''}`;
    case 'hardenWill':
      return `${v.heroName} hardens their will: ${String(v.removed)} Shadow removed for a single scar (${String(v.scars)} now). Narrate the moment of clarity.`;
    case 'questStart': {
      const quest = torQuest(v.patron, v.number, 'en');
      const patron = torName('patrons', v.patron, 'en');
      const how =
        v.how === 'roll'
          ? `The Success die showed ${String(v.die ?? v.number)}`
          : v.how === 'next'
            ? 'The next quest not yet completed'
            : 'The table chose it';
      return `${how}: ${patron}'s quest ${String(v.number)} — ${quest.task} Open questions: ${quest.questions.join(' ')} Picture how ${patron} hands it over and answer the questions with the players (tor_lore or tor_ask can inspire the answers); if it involves travel, set the destination. Award tor_milestone "accept-patron-mission" once the Company accepts it.${v.adopted ? ` The Company had no patron: ${patron} is now its patron.` : ''}`;
    }
    case 'questEnd': {
      const quest = torQuest(v.patron, v.number, 'en');
      const patron = torName('patrons', v.patron, 'en');
      return v.outcome === 'completed'
        ? `Quest completed: ${quest.task} Award tor_milestone "complete-patron-mission"; the Company can report to ${patron} in the next Fellowship Phase.`
        : `Quest abandoned: ${quest.task} No milestone. Think about how ${patron} takes the news; a new quest can be asked for whenever it fits.`;
    }
    case 'focusShadow': {
      const what =
        v.reason === 'wounded'
          ? 'was Wounded'
          : v.reason === 'madness'
            ? 'suffered a bout of madness'
            : 'came to serious harm';
      const who = v.heroes
        .map((h) => `${h.heroName} (Shadow ${String(h.shadow.from)} → ${String(h.shadow.to)})`)
        .join(', ');
      return `${v.heroName} ${what}: as their Fellowship Focus, ${who} gain 1 Shadow, no roll allowed (already applied).${v.eye ? ` Eye Awareness ${String(v.eye.from)} → ${String(v.eye.to)}.` : ''} Show how it weighs on them.`;
    }
    case 'fellowshipEnd':
      return `Back to adventure. Eye Awareness resets to ${String(v.eyeAfter)}${v.songs > 0 ? `; the Company's ${String(v.songs)} song(s) can be sung again` : ''}. Frame the opening scene of the next adventure.`;
  }
}

/** « (Heavy Blow ×2)»: en qué se gastaron los iconos, que explica el daño. */
function specialsHint(specials: readonly string[]): string {
  const spent = specials.filter((s) => s !== 'free');
  const named = [...new Set(spent)].map((s) => {
    const times = spent.filter((x) => x === s).length;
    return `${torName('combatSpecials', s, 'en')}${times > 1 ? ` ×${String(times)}` : ''}`;
  });
  return named.length > 0 ? ` (${named.join(', ')})` : '';
}

function playResult(ctx: McpToolContext, raw: unknown, lead?: string) {
  const { events, state, company } = TorPlayResponse.parse(raw);
  const explained = explainEvents(events, state, ctx.locale).map((e, i) => {
    const event = events[i];
    return event?.kind === 'systemRoll' ? { ...e, interpretation: torHint(event) } : e;
  });
  const summary = [lead, ...explained.map((e) => e.explanation)].filter(Boolean).join('\n');
  return ok(summary, {
    events: explained.map(({ id, seq, kind, explanation, interpretation }) => ({
      id,
      seq,
      kind,
      explanation,
      interpretation,
    })),
    company: companyNow(
      company,
      events.some((e) => e.kind === 'systemRoll' && e.value.action === 'combatStart'),
    ),
    ...pendingCorrections(state),
  });
}

/** La Compañía entera. Con `sheets`, solo esos héroes llevan su hoja: los demás, lo que cambia. */
function companyResult(raw: unknown, lead: string, sheets?: readonly string[]) {
  const company = TorCompany.parse(raw);
  const full = companySummary(company);
  if (!sheets || company.phase === 'fellowship') return ok(lead, full);
  const heroes = company.heroes.map((h, i) =>
    sheets.includes(h.id) ? full.heroes[i] : heroNow(h),
  );
  return ok(lead, { ...full, heroes });
}

/** Los problemas de construcción vuelven legibles para el modelo. */
async function withProblems<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError && Array.isArray(error.details?.['problems'])) {
      const problems = error.details['problems'] as {
        code: string;
        params?: Record<string, string | number>;
      }[];
      throw new AppError(
        error.code,
        `${error.message} ${problems.map((p) => torProblemText(p, 'en')).join(' ')}`,
        error.status,
        error.details,
      );
    }
    throw error;
  }
}

export const TOR_GUIDE = `# Playing The One Ring (Strider Mode, no Loremaster)

You are the Loremaster's voice for a Company of 1-4 heroes sharing one screen. The app enforces the rules; you narrate and ask.

## Before play
- tor_get_company: heroes, Endurance/Hope/Shadow, Fellowship, Eye Awareness, region. Heroes are created in the web app (tor_preview_hero / tor_create_hero exist if the players ask you to build one).
- Modes: 1 hero = solo, 2 = pair (both Strider Mode: TN 18 − attribute, Strider feature), 3-4 = company (core rules, TN 20 − attribute).

## Narrating
- Narrate aloud with gm_narrate (how_to_gm → "Voice at the Table"): the Table reads it to the players. Keep rolls and numbers in the chat.

## Resolving actions
- When a hero attempts something risky, call tor_roll (kind "skill" + skill). Spend Hope only if the player says so. Use journey: true for skill rolls while travelling (Strider heroes become Inspired). inCombat: true during fights (the Eye does not count).
- Roll only when failing would matter (danger, hidden knowledge, an unwilling character). Before the roll, tell the player the risk and pass it as risk: "standard" (on a failure, a plain failure or a success with a setback), "hazardous" (failure plus a new problem) or "foolish" (disaster). If you cannot tell how risky it is, let the dice say: tor_ask "Is this an ordinary risk?" at likely — yes: standard, no: hazardous, the Eye: foolish.
- Virtues that always count are applied by the app; pass dark: true (night or underground) and spirit: true (a ghost causes the Shadow) when they are true, because some Virtues depend on it. Virtues the player chooses to use on a roll are in virtuesToChoose: offer them when they fit and pass virtue. Those that Inspire or give a Magical success already spend 1 Hope.
- After the roll, always narrate the consequence. On a success, each icon buys one advantage: learn something extra, go unnoticed, take half the time, reach one more person or group, count one extra success, or save a companion who failed the same roll. On a failure, apply the risk; the hero may try again only with a different skill, keeping what went wrong.
- Valour (fear, courage), Wisdom (temptation, judgement), Protection (after a Piercing Blow, injury = TN) and Shadow tests (shadowSource dread/greed/sorcery + shadowPoints) are tor_roll kinds too.
- An Eye outside combat raises Eye Awareness. With Fortune tables on, a rune success or an Eye failure adds a Fortune/Ill-Fortune twist automatically.

## Questions about the world
- Yes/no: tor_ask (Telling Table). Pick the chance honestly: certain, likely, middling, doubtful, unthinkable. Rune = emphatic yes, Eye = emphatic no.
- Open questions ("who is at the inn?", "what does the ruin hold?"): tor_lore (Action, Aspect, Focus words). Mythic tools (mythic_meaning, mythic_random_event, scenes and Chaos) still work for scene framing.

## Journeys
- Set the region with tor_update_company (border, wild, dark) and the journey: journey.from and journey.to. Places in Eriador (Hobbiton, Bree, Weathertop, Rivendell, Fornost, Tharbad, Moria…) get a route on the map and a hex count automatically; elsewhere, also give journey.hexes (10 miles each) and journey.hardHexes. Set journey.season (summer = spring/summer, winter = autumn/winter).
- Loop: a Marching Test (tor_roll kind "skill", skill "travel", march: true) moves the Company 2 hexes on a failure (1 in autumn/winter) or 3 + 1 per icon on a success. Unless it arrives, call tor_journey_event there, have the target hero make the skill roll it names (tor_roll with resolveEvent: true: the app adds the terrain dice, and Mishap or Short Cut change the days by themselves) and apply Fatigue/consequences with tor_update_hero. Then the next Marching Test.
- Horseback: if every hero rides, set journey.mounted: true; days are halved (rounded up), except inside Perilous Areas, where nobody can ride. Set it back to false if they dismount.
- Forced march: if the Company is in a hurry and on foot, set journey.forced: true; days are halved, but every hero gains 1 Fatigue per day. The Marching Test says how much; apply it with tor_update_hero.
- Perilous Areas (thick forest, mountain passes, marshes, haunted barrows): when the route crosses one, set journey.perils [{name, from, to, rating}] with the hexes it covers and its Peril (1 mild, 2-3 serious). The Company stops on entering and must face that many events before the next Marching Test. Use them sparingly, for places the story has warned about.
- Solo uses the Strider event table; with 2+ heroes the core table applies: every hero gains the event's Fatigue, Despair gives everyone 1 Shadow and Joyful Sight everyone 1 Hope.
- 3-4 heroes use journey roles: Guide (makes the Marching Tests), Hunter, Look-out and Scout. Before the first journey, propose roles from the heroes' best TRAVEL, HUNTING, AWARENESS and EXPLORE and set them with tor_update_company journeyRoles (one Guide, every role covered, every hero in at least one). A Success die on each event picks the role that faces it.
- Journeys over 20 hexes are split into legs; the app stops the Company at the end of each leg. On arrival each hero rolls TRAVEL to shed Fatigue (1 + 1 per icon). End the journey with journey: null.

## Rests and harm outside combat
- tor_rest when the Company stops: "short" (an hour: each hero regains STRENGTH in Endurance, the Wounded none) or "prolonged" (a night's sleep: all of it, or STRENGTH if Wounded; a hero at 0 Hope regains 1). refuge: true for a safe, sheltered place (a house, a hidden dell), which also removes 1 Fatigue. Players may spend Fellowship points on Hope: fellowship {heroId: points}.
- tor_harm for cold, falls, fire, suffocation or poison (instead of inventing a number): level moderate, severe or grievous. A failed risky roll usually means moderate, a hazardous one severe and a disaster grievous. At 0 Endurance a fall or fire Wounds the hero; cold, suffocation and poison leave them dying.

## The Eye of Mordor
- The app tracks Eye Awareness and rolls a Revelation Episode when the Hunt threshold is reached. Use tor_eye to add Eye Awareness for Shadow gained outside combat or magic (reason required), or to reset it.

## Combat
- tor_adversaries lists the book adversaries (stats, attacks, fell abilities). Start with tor_combat_start (foes: adversary + count, your own stats, or saved: the name of one in savedFoes; keep: true saves your own stats for other fights; cramped: true underground or indoors). The app tracks rounds, stances, Endurance, Hate/Resolve, wounds and who is engaged with whom; tor_combat_status shows it all.
- Each round: players pick stances (tor_set_stance; Skirmish only in Strider Mode, Rearward needs cover). Heroes act in stance order: tor_attack (best weapon by default, spendHope only if the player says so, escape: true to flee) or tor_combat_task (Intimidate Foe, Rally Comrades, Protect Companion, Prepare Shot, Gain Ground...). Some Virtues let a hero do the task and attack in the same round: secondary: true.
- Then tor_adversary_attack: every foe acts (fell abilities, then as many attacks as its Might) and the next round starts. Give foeId to move a single foe.
- Hero Endurance, Hope, Shadow and wounds update automatically. End with tor_combat_end when the foes are gone, the heroes flee or you decide (victory, escape, defeat, parley).

## Adventures from the library
- In an adventure from the library (how_to_gm → "Adventures from the library"), start its combats with tor_combat_start book: key, its journeys with tor_update_company bookJourney and its councils with tor_council_start book: key. They come with the book's numbers; combats are adjusted to fewer heroes by themselves (tor_combat_unadjust undoes it if the players want the full fight).

## Councils
- When the Company asks something of someone powerful or wary (a lord, an Elf, a suspicious mayor), run a council: tor_council_start with the goal, the audience, the Resistance (3 reasonable, 6 bold, 9 outrageous) and the audience attitude (reluctant −1d, open, friendly +1d). Let the players choose; if they hesitate, pass two options {likely, other} and the Telling Table decides.
- Introduction: the spokesperson rolls Awe, Courtesy or Riddle (tor_council_roll). It sets the time limit: Resistance rolls, +1 per icon on a success. A failed Introduction means falling short ends in disaster.
- Interaction: roleplay the conversation, then each speaker rolls (tor_council_roll) with the skill that fits their words (Enhearten, Insight, Persuade, Riddle, Song). Each success adds 1 + 1 per icon; give modifierDice 1-2 when the speech touches what matters to the audience.
- Reaching the Resistance ends it in success; running out with no successes (or after a failed Introduction) ends it in disaster. With some successes, the players choose with tor_council_end: "failure" or "woe" (success at a price, inspired by the Lore Table). Without a choice, tor_council_end means the Company withdraws. Award the "participate-in-council" milestone if it mattered.

## Shadow and madness
- Shadow (points + scars) at or above current Hope: Miserable (an Eye on the Feat die fails the roll). At maximum Hope: every roll is Ill-favoured until a bout of madness. tor_get_company says when a hero is at that edge.
- Bout of madness: when it fits the story, narrate how the hero loses control for a moment and does something they will regret (fear, lust, rage, betrayal, or an outburst against whoever is closest), then tor_bout_of_madness. Their Shadow points go (scars stay) and they gain the next Flaw of their calling's Shadow Path.
- Flaws: when a Flaw plausibly makes a roll worse (an Arrogant hero's Courtesy, a Fearful hero's Valour), pass flaw to tor_roll: the roll is Ill-favoured.
- With all four Flaws, the next time the Shadow reaches the limit the hero falls to the Shadow: agree on their fate with the player, then tor_retire_hero (or an heir). A hero who ends the Adventuring Phase at the edge also leaves the Company: warn before tor_fellowship_start.
- tor_harden_will: before the limit, the player may trade all Shadow points for one scar.

## Patron quests
- The Company's patron gives quests: tor_patron_quest with how "roll" (a Success die), "pick" (the players choose one of the six) or "next" (the first one not yet completed). Offer the three; it suits the start of a campaign, a meet-patron undertaking or the next goal after a quest ends.
- Picture how the patron hands it over and answer its open questions with the players; tor_lore or tor_ask can inspire answers, and leave room for what neither the heroes nor the patron know. If it involves travel, set the destination (tor_update_company journey).
- Keep notes with tor_update_company questNotes. One quest at a time: tor_quest_end "completed" or "abandoned" before asking for another. Award "accept-patron-mission" on accepting and "complete-patron-mission" on completing it.

## Fellowship Focus and support
- With 2+ heroes, each may choose another hero as their Fellowship Focus (tor_update_hero state.fellowshipFocus). A solo hero has none.
- Support: on a skill roll another hero may spend 1 Hope (tor_roll supportBy) for +1 die, or +2 if the roller is their Focus. Only one supporter, who needs ranks in a fitting skill; ask the player.
- When a hero is Wounded in combat or suffers a bout of madness, whoever has them as Focus gains 1 Shadow automatically. For other serious harm (a journey wound, capture, near death) call tor_focus_harm.

## Experience and the Fellowship Phase
- Award milestones with tor_milestone when the Company reaches one (one per scene or challenge): completing a meaningful journey, a noteworthy encounter, overcoming a tricky obstacle, a council, surviving a dangerous combat, facing a Revelation Episode, revealing a location or discovery, accepting or completing a patron's mission. "achieve-personal-goal" goes to a single hero (heroIds).
- Between adventures, start a Fellowship Phase with tor_fellowship_start (days 7-120, or yule: true about one phase in three; Yule gives WITS Skill points and lasts the winter). Rest is applied automatically.
- Then: tor_spiritual_recovery once (0-3 Shadow removed, depending on how much the adventure thwarted the Enemy), tor_advance per hero (skills with Skill points; combat proficiencies, VALOUR + a Reward or WISDOM + a Virtue with Adventure points; each skill and proficiency +1 per phase; VALOUR or WISDOM, not both), and tor_undertaking (ordinary phase: one for the Company plus a free one if someone has the matching calling; Yule: one per hero). Finish with tor_fellowship_end.

## Trackers
- tor_update_hero changes Endurance, Hope, Shadow, Fatigue, Wounded, etc. after damage, rest or consequences. tor_update_company changes Fellowship points, phase (adventuring/fellowship), region, patron, safe haven and journey.

## The campaign
- Recap at the start of a session from get_adventure_state; read_events pages back through older events.
- A mistaken tor_ask or tor_lore (wrong question or chance, asked twice) can be cancelled with retcon (eventId from read_events). Hero rolls, combat and the Eye change the Company, so they cannot be cancelled: fix the trackers with tor_update_hero or tor_update_company instead.
- When an adventure's story is told, award its milestones, run the Fellowship Phase and then start_adventure: it finishes the current adventure and opens the next one (the Company, heroes and Eye carry over).
- tor_retire_hero removes a hero only when the player asks; a hero with a ready heir is replaced with tor_create_hero and heirOf.
`;

/** Un grupo de adversarios: además, uno de la aventura de la biblioteca por su clave (D35). */
const McpFoe = z.object({
  ...TorFoeSpec.shape,
  book: BookKey.optional().describe(
    'Key of an adversary of the library adventure (book_outline → index.adversaries): its name and stats.',
  ),
});

export const torTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;
  const { db } = deps;
  const bookDeps: books.BookDeps = { play: deps, images: deps.images };

  server.registerTool(
    'tor_how_to_play',
    {
      title: 'How to run The One Ring (Strider Mode)',
      description:
        'Read once before running a The One Ring campaign (ruleset "tor-strider"): which tor_* tool to use for skill rolls, yes/no questions, inspiration, journeys, councils, Shadow and madness, patron quests, combat, the Eye of Mordor and the Fellowship Phase.',
      annotations: READ_ONLY,
    },
    () => Promise.resolve({ content: [{ type: 'text', text: TOR_GUIDE }] }),
  );
  server.registerResource(
    'tor-guide',
    'gme://tor-guide',
    {
      title: 'The One Ring guide',
      description: 'How to run The One Ring (Strider Mode) with the tor_* tools.',
      mimeType: 'text/markdown',
    },
    (uri) =>
      Promise.resolve({
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: TOR_GUIDE }],
      }),
  );
  server.registerPrompt(
    'tor_session',
    {
      title: 'Run a The One Ring session',
      description:
        'Start or resume a The One Ring (Strider Mode) game with Claude as the Loremaster’s voice.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${TOR_GUIDE}\n\nNow be the Loremaster's voice for our Company. Call list_campaigns and pick the campaign with ruleset "tor-strider" (ask us if there are several; offer create_campaign if there is none), then tor_get_company and get_adventure_state. Recap in a few lines what happened last time (read_events if you need more), say where the Company stands (open scene, journey, combat or Fellowship Phase) and ask us what the heroes do.`,
          },
        },
      ],
    }),
  );

  server.registerTool(
    'tor_get_company',
    {
      title: 'Get the Company (The One Ring)',
      description:
        'Heroes with their sheets and current Endurance, Hope, Shadow, Fatigue and conditions (weary, miserable…), plus Fellowship, Eye Awareness and Hunt threshold, region and journey. Call it at the start of a session and whenever you need a hero id or a stat.',
      inputSchema: { campaignId },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const company = await tor.getTorCompany(db, actor, args.campaignId);
        return companyResult(
          company,
          `${company.heroes.length} hero(es), mode ${company.mode}. Eye ${company.eye.current}/${company.eye.threshold}, Fellowship ${company.fellowship.current}/${company.fellowship.max}.`,
        );
      }),
  );

  server.registerTool(
    'tor_roll',
    {
      title: 'Roll for a hero (The One Ring)',
      description:
        'Resolve a hero action with the Feat die + Success dice against the hero’s Target Number. kind: "skill" (with skill), "combat" (proficiency + targetParry), "valour", "wisdom", "protection" (injury = TN) or "shadow" (shadowSource + shadowPoints). The sheet decides dice, TN and Favoured; Weary and Miserable apply automatically. Set spendHope only when the player chooses to. march: true (skill "travel") is a Marching Test that moves the current journey forward. resolveEvent: true is the skill roll that the pending journey event asks for: the app checks the skill and the hero, adds the terrain dice and changes the journey days (Mishap, Short Cut). flaw: the id of one of the hero’s Flaws (see their summary) when it makes this roll worse: the roll is Ill-favoured. supportBy (skill rolls, 2+ heroes): another hero who spends 1 Hope to support: +1 die, or +2 if the roller is their Fellowship Focus; only one supporter. With 3-4 heroes the Marching Test is rolled by the Guide. virtue: one of the hero’s virtuesToChoose, when the player wants to use it (it spends its own Hope). dark: true at night or underground; spirit: true when a ghost causes the Shadow.',
      inputSchema: TorRollRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torRoll(deps, actor, id, TorRollRequest.parse(body)),
          body.intent ? `Attempt: ${body.intent}` : undefined,
        );
      }),
  );

  server.registerTool(
    'tor_ask',
    {
      title: 'Ask the Telling Table (yes/no)',
      description:
        'Answer a yes/no question about the world with the Strider Mode Telling Table (a Feat die). chance: certain, likely, middling (default), doubtful, unthinkable — or pass Mythic odds in `odds` and it is mapped. Rune = emphatic yes; Eye = emphatic no with a complication.',
      inputSchema: {
        adventureId,
        question: z.string().min(1).max(300).describe('The yes/no question.'),
        chance: TorTellingRequest.shape.chance.optional(),
        odds: Odds.optional().describe(
          'Mythic odds (fiftyFifty, likely…) if you prefer them; mapped to a Telling chance.',
        ),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const chance = args.chance ?? (args.odds ? TELLING_FOR_ODDS[args.odds] : 'middling');
        return playResult(
          ctx,
          await tor.torTelling(
            deps,
            actor,
            args.adventureId,
            TorTellingRequest.parse({ question: args.question, chance }),
          ),
          `Q: ${args.question}`,
        );
      }),
  );

  server.registerTool(
    'tor_lore',
    {
      title: 'Roll on the Lore Table (inspiration)',
      description:
        'Inspiration for open questions (who, what, how): rolls Action, Aspect and Focus words. Combine them with the scene into one concrete idea.',
      inputSchema: TorLoreRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torLore(deps, actor, id, TorLoreRequest.parse(body)),
          body.context ? `Context: ${body.context}` : undefined,
        );
      }),
  );

  server.registerTool(
    'tor_journey_event',
    {
      title: 'Journey event',
      description:
        'Roll the next journey event (Strider Mode): event type from the region (border Favoured, wild normal, dark Ill-favoured), a detail and the skill the target hero must roll. Terrain: "hard" (−1 die), "road" (+1 die) or null; on a journey with a route it defaults to the terrain where the Company is, and the event is marked on the map there. Solo uses the Strider table; with 2+ heroes the core table applies (Fatigue for everyone; Despair and Joyful Sight affect the whole Company). Pair: without heroId the target alternates. 3-4 heroes: a Success die picks the role (scout, look-out, hunter) and the hero holding it faces the event, so assign journeyRoles first (tor_update_company).',
      inputSchema: TorJourneyEventRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torJourneyEvent(deps, actor, id, TorJourneyEventRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_fortune',
    {
      title: 'Fortune or Ill-Fortune table',
      description:
        'Roll a twist on the Fortune (good) or Ill-Fortune (bad) table. tor_roll already does it automatically on a rune success or an Eye failure when the Company uses Fortune tables; call this only when the table asks for one explicitly.',
      inputSchema: TorFortuneRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torFortune(deps, actor, id, TorFortuneRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_eye',
    {
      title: 'Change Eye Awareness',
      description:
        'Raise or lower Eye Awareness (e.g. +N for Shadow points gained outside combat, +1/+2/+3 for using magic), or reset it to its starting value. Reaching the Hunt threshold triggers a Revelation Episode automatically. Always give a reason.',
      inputSchema: TorEyeRequest.extend({ adventureId, reason: z.string().min(1).max(200) }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(ctx, await tor.torEye(deps, actor, id, TorEyeRequest.parse(body)));
      }),
  );

  server.registerTool(
    'tor_revelation',
    {
      title: 'Revelation Episode',
      description:
        'Roll a Revelation Episode (how the Shadow strikes back) and reset Eye Awareness. Usually automatic when the Hunt threshold is reached; call it directly only if the table decides so.',
      inputSchema: { adventureId },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await tor.torRevelation(deps, actor, args.adventureId, TorRevelationRequest.parse({})),
        ),
      ),
  );

  server.registerTool(
    'tor_rest',
    {
      title: 'Short or Prolonged Rest',
      description:
        'The whole Company rests outside combat. kind "short": about an hour; each hero regains Endurance equal to STRENGTH (the Wounded, none). kind "prolonged": a night’s sleep; all Endurance (STRENGTH if Wounded), and a hero at 0 Hope regains 1. refuge: true in a safe, sheltered place: a Prolonged Rest also removes 1 Fatigue. fellowship: {heroId: points} spends the Company’s Fellowship points on Hope, if the players want. Everything is applied to the sheets.',
      inputSchema: TorRestRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(ctx, await tor.torRest(deps, actor, id, TorRestRequest.parse(body)));
      }),
  );

  server.registerTool(
    'tor_harm',
    {
      title: 'Harm outside combat',
      description:
        'A hero is hurt by extreme cold, a fall, fire, suffocation or poison: a Feat die decides how much Endurance they lose (rune: unharmed; Eye: all of it). level: moderate (two dice, the one that hurts less), severe (one die) or grievous (two dice, the one that hurts more). At 0 Endurance a fall or fire Wounds the hero; cold, suffocation and poison leave them dying. The sheet is updated. While the danger lasts, call it again: cold every half hour, fire and suffocation every round, poison at the end of each day.',
      inputSchema: TorHarmRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torHarm(deps, actor, id, TorHarmRequest.parse(body)),
          body.note,
        );
      }),
  );

  server.registerTool(
    'tor_adversaries',
    {
      title: 'List the adversaries (The One Ring)',
      description:
        'The adversaries from the core book with their stats, attacks and fell abilities, to pick foes for tor_combat_start.',
      annotations: READ_ONLY,
    },
    () =>
      run(() =>
        Promise.resolve(
          ok(
            `${String(TOR_ADVERSARIES.length)} adversaries.`,
            TOR_ADVERSARIES.map((id) => {
              const stats = adversaryStats(id);
              return {
                id,
                name: torName('adversaries', id, 'en'),
                endurance: stats.endurance,
                [stats.pool]: stats.poolMax,
                ...statsSummary(stats),
                features: TOR_ADVERSARY_DATA[id].features,
              };
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'tor_combat_start',
    {
      title: 'Start a combat',
      description:
        'Start a fight against one or more groups of foes: { adversary, count } from tor_adversaries, or your own stats (attributeLevel, endurance, might, pool, poolMax, parry, armour, attacks, abilities…; start from a similar book adversary and change what the story needs). name gives a group its own name; hatred (a hero culture) makes its attacks on that people Favoured: typical of Orcs. saved: the name of one of the Company’s savedFoes, instead of stats; keep: true (with name and stats) saves it for other fights. Optional description, darkness/sunlight/fire, cramped (underground or in close quarters), and initial stances per hero id (default Open). Only one combat at a time; join: true adds the foes to the fight in progress (reinforcements). In an adventure from the library, book: the key of one of its combats (book_scene → combats) brings its foes, counted for the heroes present and adjusted when there are fewer heroes than the book expects (adjust: false plays it as written); or name single adversaries with foes [{ book: key, count }].',
      inputSchema: TorCombatStartRequest.extend({
        adventureId,
        foes: z.array(McpFoe).min(1).max(10).optional().describe('Not needed with book.'),
        book: BookKey.optional().describe('Key of a combat of the library adventure.'),
        adjust: z
          .boolean()
          .default(true)
          .describe('With book: adjust it to fewer heroes than the book expects.'),
      }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, book, adjust, foes = [], ...body } = args;
        if (book !== undefined) {
          await gmRun(db, actor, id);
          const started = await books.startBookCombat(bookDeps, actor, id, book, {
            adjust,
            anywhere: true,
          });
          return playResult(ctx, started, 'From the adventure: the Table sees any adjustment.');
        }
        const own = foes.some((f) => f.book !== undefined) ? await gmRun(db, actor, id) : null;
        const named = foes.map(({ book: key, ...foe }) => {
          if (key === undefined || !own) return foe;
          const found = bookFoe(own, key);
          if (!found) throw ruleViolation(`The adventure has no adversary "${key}".`);
          return { ...foe, adversary: undefined, name: foe.name || found.name, stats: found.stats };
        });
        return playResult(
          ctx,
          await tor.torCombatStart(
            deps,
            actor,
            id,
            TorCombatStartRequest.parse({ ...body, foes: named }),
          ),
        );
      }),
  );

  server.registerTool(
    'tor_combat_unadjust',
    {
      title: 'Play the combat as the adventure has it',
      description:
        'A combat from the library adventure was adjusted to fewer heroes than the book expects (tor_combat_status → fit). This brings in the foes that were left out and restores the leaders, even mid-fight. Only when the players ask for the harder fight.',
      inputSchema: { adventureId },
      annotations: PLAY,
    },
    (args) =>
      run(async () => playResult(ctx, await tor.torCombatUnadjust(deps, actor, args.adventureId))),
  );

  server.registerTool(
    'tor_set_stance',
    {
      title: 'Set combat stances',
      description:
        'Change the stance of one or more heroes ({ heroId: stance }): forward (+1d, close attacks against you +1d), open, defensive (−1d per engaged foe, close attacks against you −1d), rearward (ranged only; needs two companions in close combat per rearward hero and at most twice as many foes as heroes; force: true if the terrain allows it), skirmish (Strider Mode only).',
      inputSchema: TorCombatStanceRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatStance(deps, actor, id, TorCombatStanceRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_attack',
    {
      title: 'Hero attacks',
      description:
        'A hero attacks a foe (default: the one engaged with them). The app picks the best weapon for the stance unless you name one, spends icons on special damage (heavy-blow, fend-off, pierce, shield-thrust; pass specials in order if the player wants something else) and resolves Piercing Blows and foe Protection. escape: true to flee (Defensive/Skirmish roll; Rearward leaves freely). volley: true for the opening ranged volley. twoHanded: a versatile weapon (long sword, spear, long-hafted axe) is held in both hands by default when there is no shield; false if the other hand is busy, for example with a torch. spendHope only when the player says so. virtue: one of the hero’s virtuesToChoose, when the player wants to use it.',
      inputSchema: TorCombatAttackRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatAttack(deps, actor, id, TorCombatAttackRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_combat_task',
    {
      title: 'Combat task',
      description:
        'Instead of attacking, a hero attempts their stance task: intimidate-foe (Forward, AWE), rally-comrades (Open, ENHEARTEN), protect-companion (Defensive, BATTLE; targetHeroId), prepare-shot (Rearward, SCAN), gain-ground (Skirmish, ATHLETICS or SCAN), dull-witted (Forward, RIDDLE against a troll; foeId). The skill is chosen automatically unless you pass one. secondary: true when a Virtue lets the hero do it besides attacking (Baruk Khazâd!, Royalty Revealed, Deadly Archery, Dwarf-friend); the app checks it. virtue: one of the hero’s virtuesToChoose.',
      inputSchema: TorCombatTaskRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatTask(deps, actor, id, TorCombatTaskRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_adversary_attack',
    {
      title: 'Adversaries act',
      description:
        'The foes take their turn after the heroes: fell abilities first, then as many attacks as their Might against the heroes they are engaged with; then the next round starts. foeId moves a single foe (add heroId, attack, volley or modifierDice for one single attack). knockback / protectionHope list the heroes who choose to be knocked back (half Endurance loss) or spend Hope on Protection.',
      inputSchema: TorCombatFoesRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatFoes(deps, actor, id, TorCombatFoesRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_combat_round',
    {
      title: 'Next combat round',
      description:
        'Start the next round without letting the foes act (tor_adversary_attack already does it). Applies fire, sunlight, weariness and morale.',
      inputSchema: { adventureId },
      annotations: PLAY,
    },
    (args) =>
      run(async () => playResult(ctx, await tor.torCombatRound(deps, actor, args.adventureId))),
  );

  server.registerTool(
    'tor_combat_status',
    {
      title: 'Combat status',
      description:
        'Round, hero order and stances, and every foe with Endurance, Hate/Resolve, attacks and who it is engaged with.',
      inputSchema: { campaignId },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const company = TorCompany.parse(await tor.getTorCompany(db, actor, args.campaignId));
        const combat = combatSummary(company);
        return ok(
          combat
            ? `Round ${String(combat.round)}. Order: ${combat.heroOrder.join(', ')}.`
            : 'No combat in progress.',
          { combat, heroes: company.heroes.map((h) => heroSummary(h)) },
        );
      }),
  );

  server.registerTool(
    'tor_combat_end',
    {
      title: 'End the combat',
      description:
        'Close the fight. outcome: victory, escape, defeat, parley or other (default: victory if no foe stands, escape/defeat if no hero does). Moderate wounds heal.',
      inputSchema: TorCombatEndRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatEnd(deps, actor, id, TorCombatEndRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_milestone',
    {
      title: 'Award an experience milestone',
      description: `Award a Strider Mode milestone: every hero present gains its Skill/Adventure points (default: all heroes). One milestone per scene or challenge. Milestones: ${TOR_MILESTONES.map((m) => `${m} (${String(TOR_MILESTONE_DATA[m].skillPoints)} SP, ${String(TOR_MILESTONE_DATA[m].adventurePoints)} AP)`).join(', ')}. "achieve-personal-goal" needs exactly one heroId.`,
      inputSchema: TorMilestoneRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torMilestone(deps, actor, id, TorMilestoneRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_fellowship_start',
    {
      title: 'Start a Fellowship Phase',
      description:
        'End the adventure and rest in a safe haven: heroes recover Hope (HEART, or all at Yule; Rangers at most half HEART), Endurance and Fatigue (one per day); wounds heal if the days suffice. Yule (about one phase in three) lasts the winter and gives WITS Skill points and a year of age. Fellowship refills.',
      inputSchema: TorFellowshipStartRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torFellowshipStart(deps, actor, id, TorFellowshipStartRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_spiritual_recovery',
    {
      title: 'Spiritual recovery (remove Shadow)',
      description:
        'Once per Fellowship Phase: every hero removes 0-3 Shadow points (1 if the adventure barely hindered the Shadow, 2 if it harmed it, 3 if it drew the Dark Lord’s attention). Elves remove at most 1. Scars stay.',
      inputSchema: TorFellowshipShadowRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torFellowshipShadow(deps, actor, id, TorFellowshipShadowRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_advance',
    {
      title: 'Spend experience points',
      description: `During a Fellowship Phase, raise a hero: skills cost Skill points, combat proficiencies, VALOUR (+ a Reward on one piece of gear) and WISDOM (+ a Virtue) cost Adventure points. Reaching levels 1-6 costs ${[1, 2, 3, 4, 5, 6].map((l) => String(levelCost(l))).join(', ')}. Per phase: each skill and proficiency +1 at most; VALOUR or WISDOM, not both. Ask the player what to buy.`,
      inputSchema: TorAdvanceRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torAdvance(deps, actor, id, TorAdvanceRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_undertaking',
    {
      title: 'Choose a Fellowship undertaking',
      description: `During a Fellowship Phase. Ordinary phase: one undertaking for the Company plus a free one if a hero has the matching calling (free: true); Yule: one per hero (heroId). All different except the Yule-only ones. Undertakings: ${TOR_UNDERTAKINGS.map(
        (u) => {
          const d = TOR_UNDERTAKING_DATA[u];
          return `${u}${d.yule ? ' (Yule)' : ''}${d.free ? ` (free with ${d.free})` : ''}`;
        },
      ).join(
        ', ',
      )}. Parameters: meet-patron → patron; raise-heir → heirName (first time) and amount 1-5; recount-story → featureFrom and featureTo; write-a-song → songKind (lay, victory, walking) and songTitle.`,
      inputSchema: TorUndertakingRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torUndertaking(deps, actor, id, TorUndertakingRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_fellowship_end',
    {
      title: 'End the Fellowship Phase',
      description:
        'Back to adventure: Eye Awareness resets to its starting value and the Company’s songs can be sung again.',
      inputSchema: { adventureId },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await tor.torFellowshipEnd(
            deps,
            actor,
            args.adventureId,
            TorFellowshipEndRequest.parse({}),
          ),
        ),
      ),
  );

  server.registerTool(
    'tor_bout_of_madness',
    {
      title: 'Bout of madness (The One Ring)',
      description:
        'When a hero’s Shadow (points + scars) reaches their maximum Hope, every roll is Ill-favoured until they suffer a bout of madness. Narrate it first (the hero loses control and does something they will regret), then call this: all Shadow points go (scars stay) and the hero gains the next Flaw of their calling’s Shadow Path. source (dread, greed, misdeed, sorcery) is where the last Shadow came from; description records what happened.',
      inputSchema: TorMadnessRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torMadness(deps, actor, id, TorMadnessRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_harden_will',
    {
      title: 'Harden will (The One Ring)',
      description:
        'Before their Shadow reaches their maximum Hope, a hero may remove all their Shadow points in exchange for a single Shadow scar. Only when the player chooses it.',
      inputSchema: TorHardenWillRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torHardenWill(deps, actor, id, TorHardenWillRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_patron_quest',
    {
      title: 'Get a quest from a patron (The One Ring)',
      description:
        'Strider Mode patron quests: each patron (balin, bilbo, cirdan, gandalf, gilraen, tom-and-goldberry) has six quests. how: "roll" (a Success die), "pick" (with number 1-6) or "next" (the first one not yet completed). patron defaults to the Company’s; if the Company has none, the given patron becomes it. Only one quest at a time. The result has the task and its open questions to answer with the players.',
      inputSchema: TorQuestStartRequest.omit({ manualRolls: true }).extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torQuestStart(deps, actor, id, TorQuestStartRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_quest_end',
    {
      title: 'End the current patron quest (The One Ring)',
      description:
        'End the Company’s current patron quest: outcome "completed" (it is remembered; award the "complete-patron-mission" milestone) or "abandoned". note: how it ended, for the log.',
      inputSchema: TorQuestEndRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torQuestEnd(deps, actor, id, TorQuestEndRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_focus_harm',
    {
      title: 'A Fellowship Focus comes to harm (The One Ring)',
      description:
        'When a hero comes to serious harm outside what the app tracks (Wounded by a journey event or a fall, captured, near death), every hero who has them as Fellowship Focus gains 1 Shadow, no roll allowed. Wounds in combat and bouts of madness already do this by themselves. note: what happened, for the log.',
      inputSchema: TorFocusHarmRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torFocusHarm(deps, actor, id, TorFocusHarmRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_council_start',
    {
      title: 'Start a council (The One Ring)',
      description:
        'A council: the Company asks something of someone powerful or wary. resistance 3 (reasonable request), 6 (bold) or 9 (outrageous); attitude reluctant (−1 die per Interaction roll), open or friendly (+1 die). Let the players decide; if they are unsure, pass two options {likely, other} and the Telling Table picks. Then the spokesperson makes the Introduction with tor_council_roll. In an adventure from the library, book: the key of one of its councils (book_scene → councils) brings its goal, audience, Resistance and attitude.',
      inputSchema: TorCouncilStartRequest.omit({ manualRolls: true }).extend({
        adventureId,
        goal: TorCouncilStartRequest.shape.goal.optional().describe('Not needed with book.'),
        resistance: TorCouncilStartRequest.shape.resistance
          .optional()
          .describe('Not needed with book.'),
        book: BookKey.optional().describe('Key of a council of the library adventure.'),
      }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, book, ...body } = args;
        if (book !== undefined) {
          await gmRun(db, actor, id);
          return playResult(ctx, await books.startBookCouncil(bookDeps, actor, id, book));
        }
        return playResult(
          ctx,
          await tor.torCouncilStart(deps, actor, id, TorCouncilStartRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_council_roll',
    {
      title: 'Council roll (The One Ring)',
      description:
        'A roll in the current council. First the Introduction (the spokesperson, Awe/Courtesy/Riddle): the time limit is the Resistance, +1 roll per icon on a success. Then Interaction rolls (Enhearten, Insight, Persuade, Riddle, Song…): each success adds 1 + 1 per icon. The audience attitude adds its die automatically; modifierDice 1-2 rewards a speech that touches what matters to the audience. virtue: one of the hero’s virtuesToChoose (dwarf-friend when speaking to Dwarves). The council ends by itself on success or disaster.',
      inputSchema: {
        adventureId,
        heroId,
        skill: TorSkill,
        intent: TorRollRequest.shape.intent,
        spendHope: TorRollRequest.shape.spendHope,
        modifierDice: TorRollRequest.shape.modifierDice,
        virtue: TorRollRequest.shape.virtue,
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torRoll(
            deps,
            actor,
            id,
            TorRollRequest.parse({ ...body, kind: 'skill', council: true }),
          ),
          body.intent ? `Speech: ${body.intent}` : undefined,
        );
      }),
  );

  server.registerTool(
    'tor_council_end',
    {
      title: 'End the council (The One Ring)',
      description:
        'When time ran out with some successes, the players choose: choice "failure" or "woe" (success at a price; the Lore Table suggests it). Without a choice before time runs out, the Company withdraws (failure). Success and disaster end the council by themselves.',
      inputSchema: TorCouncilEndRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCouncilEnd(deps, actor, id, TorCouncilEndRequest.parse(body)),
        );
      }),
  );

  server.registerTool(
    'tor_update_hero',
    {
      title: 'Update a hero’s trackers',
      description:
        'Change a hero’s current Endurance, Hope, Shadow, Shadow scars, Fatigue, Wounded, Valour, Wisdom, treasure, flaws, notes or fellowshipFocus (after damage, rest, journey Fatigue or a consequence). fellowshipFocus: the id of another hero (2+ heroes; null clears it). Values are clamped to the sheet. Send only the fields that change.',
      inputSchema: {
        campaignId,
        heroId,
        state: TorHeroState.partial().describe('Only the fields that change.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        companyResult(
          await tor.updateTorHero(db, actor, args.campaignId, args.heroId, { state: args.state }),
          'Hero updated.',
          [args.heroId],
        ),
      ),
  );

  server.registerTool(
    'tor_update_company',
    {
      title: 'Update the Company',
      description:
        'Change Company trackers: Fellowship points, region (border/wild/dark), hunt modifiers, phase (adventuring/fellowship: entering fellowship refills Fellowship, returning to adventuring resets the Eye), patron, safe haven, journey, notes or questNotes (notes on the current patron quest). journey: from and to (two Eriador places get a map route and hex count; otherwise also hexes and hardHexes), season (summer or winter), days so far, progress (hex reached), mounted (the whole Company rides: half the days), forced (forced march on foot: half the days, 1 Fatigue per day), perils (the full list of Perilous Areas on the route: name, from and to hexes, rating 1-6); changing from or to starts a new journey; null ends it. bookJourney: a journey of the library adventure ({ adventureId, key } from book_scene → journeys) starts it with the route, terrain and regions of the book. journeyRoles (3-4 heroes): {guide: [exactly one hero id], hunter, lookout, scout: [hero ids]}; every role covered and every hero in at least one; they are remembered between journeys.',
      inputSchema: UpdateTorCompanyRequest.extend({
        campaignId,
        bookJourney: z.object({ adventureId, key: BookKey }).optional(),
      }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { campaignId: id, bookJourney, ...body } = args;
        let company: unknown = null;
        if (bookJourney) {
          const own = await gmRun(db, actor, bookJourney.adventureId);
          if (own.campaign.id !== id) throw ruleViolation('That adventure is in another campaign.');
          company = await books.startBookJourney(
            bookDeps,
            actor,
            own.adventure.id,
            bookJourney.key,
            {
              anywhere: true,
            },
          );
        }
        const rest = UpdateTorCompanyRequest.parse(body);
        if (!company || Object.keys(rest).length > 0) {
          company = await tor.updateTorCompany(db, actor, id, rest);
        }
        return companyResult(company, bookJourney ? 'Journey started.' : 'Company updated.', []);
      }),
  );

  server.registerTool(
    'tor_preview_hero',
    {
      title: 'Preview a hero build',
      description:
        'Check a hero build without saving: returns the computed sheet, any rule problems (in English), the experience points left and what this culture and calling let you choose (options). Use it to help players build a hero step by step before tor_create_hero.',
      inputSchema: {
        build: TorHeroBuild,
        heroCount: z
          .int()
          .min(1)
          .max(4)
          .default(1)
          .describe('Heroes in the Company counting this one.'),
      },
      annotations: READ_ONLY,
    },
    (args) =>
      run(() => {
        const { sheet, problems } = tor.previewTorHero(args);
        const left = sheet.experienceBudget - sheet.experienceSpent;
        const lead = [
          ...(problems.length === 0
            ? ['The build is valid.']
            : problems.map((p) => torProblemText(p, 'en'))),
          ...(left > 0
            ? [
                `${String(left)} of ${String(sheet.experienceBudget)} Previous Experience points are still unspent and are lost if the hero is created like this: ask the player what to raise.`,
              ]
            : []),
        ];
        const culture = TOR_CULTURE_DATA[args.build.culture];
        return Promise.resolve(
          ok(lead.join(' '), {
            sheet,
            problems,
            options: {
              attributeRows: culture.attributeSets,
              cultureFavoured: culture.favouredOptions,
              combatPrimary: culture.combatOptions,
              features: culture.features,
              callingFavoured: TOR_CALLING_DATA[args.build.calling].favouredOptions,
            },
          }),
        );
      }),
  );

  server.registerTool(
    'tor_create_hero',
    {
      title: 'Create a hero',
      description:
        'Add a hero to the Company (1-4 heroes). Validate first with tor_preview_hero; the players can also use the creator in the web app.',
      inputSchema: CreateTorHeroRequest.extend({ campaignId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(() =>
        withProblems(async () => {
          const { campaignId: id, ...body } = args;
          return companyResult(
            await tor.createTorHero(db, actor, id, CreateTorHeroRequest.parse(body)),
            `${body.build.name} joined the Company.`,
          );
        }),
      ),
  );

  server.registerTool(
    'tor_retire_hero',
    {
      title: 'Retire a hero',
      description:
        'Remove a hero from the Company for good: only when a player asks (the hero retires, dies or leaves the story). Their sheet is deleted; past rolls stay in the log. An heir replaces a hero through tor_create_hero with heirOf instead.',
      inputSchema: { campaignId, heroId },
      annotations: { ...PLAY, destructiveHint: true },
    },
    (args) =>
      run(async () =>
        companyResult(
          await tor.deleteTorHero(db, actor, args.campaignId, args.heroId),
          'The hero left the Company.',
        ),
      ),
  );
};
