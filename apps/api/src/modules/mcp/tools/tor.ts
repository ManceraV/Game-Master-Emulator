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
  torDescription,
  torName,
  torProblemText,
} from '@gme/content';
import {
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
  TorEyeRequest,
  TorFortuneRequest,
  TorHeroBuild,
  TorHeroState,
  TorJourneyEventRequest,
  TorLoreRequest,
  TorPlayResponse,
  TorRevelationRequest,
  TorRollRequest,
  TorTellingRequest,
  UpdateTorCompanyRequest,
} from '@gme/contracts';
import {
  adversaryStats,
  heroOrder,
  terrainAt,
  TELLING_FOR_ODDS,
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
} from '@gme/engine';
import { z } from 'zod';
import { AppError } from '../../../http/errors.ts';
import * as tor from '../../tor/service.ts';
import {
  explainEvents,
  type McpToolContext,
  type McpToolModule,
  ok,
  PLAY,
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

function heroSummary(hero: Company['heroes'][number]) {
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
    fatigue: state.fatigue,
    load: sheet.load,
    parry: sheet.parry + sheet.shieldParry,
    protection: sheet.protection,
    valour: state.valour,
    wisdom: state.wisdom,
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

function companySummary(company: Company) {
  return {
    campaignId: company.campaignId,
    mode: company.mode,
    name: company.name,
    patron: company.patron,
    safeHaven: company.safeHaven,
    region: company.region,
    phase: company.phase,
    fellowship: company.fellowship,
    eyeAwareness: company.eye,
    huntModifiers: company.huntModifiers,
    journey: journeySummary(company.journey),
    useFortuneTables: company.useFortuneTables,
    heroes: company.heroes.map(heroSummary),
    combat: combatSummary(company),
  };
}

/** El viaje en curso: por dónde va la Compañía y qué toca ahora. */
function journeySummary(j: Company['journey']) {
  if (!j) return null;
  const legEnd = j.legs.find((end) => end > j.progress) ?? j.hexes;
  const next =
    j.hexes === 0
      ? 'Count the hexes first (tor_update_company journey.hexes), or use two Eriador places.'
      : j.progress >= j.hexes
        ? 'Arrived: the journey is over. End it with tor_update_company journey: null.'
        : `Next: a Marching Test (tor_roll kind "skill", skill "travel", march: true). ${String(legEnd - j.progress)} hexes left in this leg.`;
  return {
    from: j.from,
    to: j.to,
    season: j.season === 'summer' ? 'spring/summer' : 'autumn/winter',
    hexes: j.hexes,
    progress: j.progress,
    daysSoFar: j.days,
    legEnds: j.legs,
    terrainHere: j.hexes > 0 ? terrainAt(j.terrain, j.progress) : null,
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
function combatSummary(company: Company) {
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
    conditions: [c.darkness && 'darkness', c.sunlight && 'sunlight', c.fire && 'fire'].filter(
      (x) => x !== false,
    ),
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
            ...statsSummary(f.stats),
          }
        : { id: f.id, name: foeName(f, 'en'), status: f.status },
    ),
  };
}

type March = NonNullable<Extract<SystemRoll['value'], { action: 'roll' }>['march']>;

function marchHint(m: March): string {
  const moved = `The Company advances ${String(m.to - m.from)} hexes (hex ${String(m.to)} of ${String(m.hexes)}; ${String(m.totalDays)} days on the road).`;
  const arrival =
    'Arrival: each hero rolls TRAVEL (tor_roll, journey: true); a success removes 1 Fatigue + 1 per icon (tor_update_hero). Mounts remove their Vigour first.';
  if (m.finished)
    return `${moved} The journey ends. ${arrival} Then end the journey with tor_update_company journey: null.`;
  if (m.arrived)
    return `${moved} End of this leg. ${arrival} Then go on with the next Marching Test.`;
  return `${moved} Now call tor_journey_event: the event happens here. Describe the road so far.`;
}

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
      const eye = v.eye ? ` Eye Awareness ${v.eye.from} → ${v.eye.to}.` : '';
      if (v.march)
        return `${v.heroName}: Marching Test, ${outcome.toLowerCase()} (${v.total} vs TN ${v.tn}).${eye} ${marchHint(v.march)}`;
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
      const how = v.skill
        ? `The target hero rolls ${v.skill.toUpperCase()} (tor_roll kind "skill"${v.skillDiceModifier ? `, modifierDice ${v.skillDiceModifier}` : ''}, journey true). ${torName('journeyEvents', v.event, 'en')}: the consequence applies on ${v.event === 'short-cut' || v.event === 'chance-meeting' || v.event === 'joyful-sight' ? 'a success' : 'a failure'}.`
        : 'Noteworthy Encounter: play it as a short scene with characters met on the road.';
      const at = v.hex !== null ? ` at hex ${String(v.hex)}` : '';
      return `Journey event "${name}"${at} — ${detail}. Fatigue ${v.fatigue} for the target (apply with tor_update_hero). ${how}`;
    }
    case 'eye':
      return v.eye.hunt
        ? 'The Hunt threshold was reached: a Revelation Episode follows (next event).'
        : `Eye Awareness is ${v.eye.to}; the Hunt starts at ${v.eye.threshold}.`;
    case 'revelation':
      return `Revelation Episode: ${revelationText(v.entry, 'en')} Introduce this threat soon. Eye Awareness resets to ${v.eyeAfter}.`;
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
      return `${v.heroName} hits ${foe} for ${String(v.damage)} damage${v.piercing ? ' with a Piercing Blow' : ''}.${left}`;
    }
    case 'combatFoeAttack': {
      const foe = foeName(v.foe, 'en');
      if (!v.roll.success) return `${foe} misses ${v.heroName}. Narrate the near miss.`;
      const wound = v.wound ? ` Wound: ${torName('wounds', v.wound, 'en')}.` : '';
      const out = v.endurance.to === 0 ? ` ${v.heroName} is knocked out.` : '';
      return `${foe} hits ${v.heroName}: Endurance ${String(v.endurance.from)} → ${String(v.endurance.to)}.${wound}${out} Narrate the blow; hero trackers are already updated.`;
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
      return `${v.heroName} ${v.roll.success ? 'succeeds at' : 'fails'} ${torName('combatTasks', v.task, 'en')}. ${torDescription('combatTasks', v.task, 'en')}`;
    case 'combatEnd':
      return `Combat over after ${String(v.rounds)} round(s): ${torName('combatOutcomes', v.outcome, 'en')}.${v.dying.length > 0 ? ' Some heroes are dying: make it the next scene.' : ''} Narrate the aftermath.`;
  }
}

function playResult(ctx: McpToolContext, raw: unknown, lead?: string) {
  const { events, state, company } = TorPlayResponse.parse(raw);
  const explained = explainEvents(events, state, ctx.locale).map((e, i) => {
    const event = events[i];
    return event?.kind === 'systemRoll' ? { ...e, interpretation: torHint(event) } : e;
  });
  const summary = [lead, ...explained.map((e) => e.explanation)].filter(Boolean).join('\n');
  return ok(summary, {
    events: explained.map(({ seq, kind, explanation, interpretation }) => ({
      seq,
      kind,
      explanation,
      interpretation,
    })),
    company: companySummary(company),
  });
}

function companyResult(raw: unknown, lead: string) {
  const company = TorCompany.parse(raw);
  return ok(lead, companySummary(company));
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

## Resolving actions
- When a hero attempts something risky, call tor_roll (kind "skill" + skill). Spend Hope only if the player says so. Use journey: true for skill rolls while travelling (Strider heroes become Inspired). inCombat: true during fights (the Eye does not count).
- Roll only when failing would matter (danger, hidden knowledge, an unwilling character). Before the roll, tell the player the risk and pass it as risk: "standard" (on a failure, a plain failure or a success with a setback), "hazardous" (failure plus a new problem) or "foolish" (disaster).
- After the roll, always narrate the consequence. On a success, each icon buys one advantage: learn something extra, go unnoticed, take half the time, reach one more person or group, count one extra success, or save a companion who failed the same roll. On a failure, apply the risk; the hero may try again only with a different skill, keeping what went wrong.
- Valour (fear, courage), Wisdom (temptation, judgement), Protection (after a Piercing Blow, injury = TN) and Shadow tests (shadowSource dread/greed/sorcery + shadowPoints) are tor_roll kinds too.
- An Eye outside combat raises Eye Awareness. With Fortune tables on, a rune success or an Eye failure adds a Fortune/Ill-Fortune twist automatically.

## Questions about the world
- Yes/no: tor_ask (Telling Table). Pick the chance honestly: certain, likely, middling, doubtful, unthinkable. Rune = emphatic yes, Eye = emphatic no.
- Open questions ("who is at the inn?", "what does the ruin hold?"): tor_lore (Action, Aspect, Focus words). Mythic tools (mythic_meaning, mythic_random_event, scenes and Chaos) still work for scene framing.

## Journeys
- Set the region with tor_update_company (border, wild, dark) and the journey: journey.from and journey.to. Places in Eriador (Hobbiton, Bree, Weathertop, Rivendell, Fornost, Tharbad, Moria…) get a route on the map and a hex count automatically; elsewhere, also give journey.hexes (10 miles each) and journey.hardHexes. Set journey.season (summer = spring/summer, winter = autumn/winter).
- Loop: a Marching Test (tor_roll kind "skill", skill "travel", march: true) moves the Company 2 hexes on a failure (1 in autumn/winter) or 3 + 1 per icon on a success. Unless it arrives, call tor_journey_event there, have the target hero make the skill roll it names (tor_roll with journey: true; the terrain modifier is already in the event) and apply Fatigue/consequences with tor_update_hero. Then the next Marching Test.
- Journeys over 20 hexes are split into legs; the app stops the Company at the end of each leg. On arrival each hero rolls TRAVEL to shed Fatigue (1 + 1 per icon). Mishap adds a day and Short Cut removes one: change journey.days with tor_update_company. End the journey with journey: null.

## The Eye of Mordor
- The app tracks Eye Awareness and rolls a Revelation Episode when the Hunt threshold is reached. Use tor_eye to add Eye Awareness for Shadow gained outside combat or magic (reason required), or to reset it.

## Combat
- tor_adversaries lists the book adversaries (stats, attacks, fell abilities). Start with tor_combat_start (foes: adversary + count, or your own stats). The app tracks rounds, stances, Endurance, Hate/Resolve, wounds and who is engaged with whom; tor_combat_status shows it all.
- Each round: players pick stances (tor_set_stance; Skirmish only in Strider Mode, Rearward needs cover). Heroes act in stance order: tor_attack (best weapon by default, spendHope only if the player says so, escape: true to flee) or tor_combat_task (Intimidate Foe, Rally Comrades, Protect Companion, Prepare Shot, Gain Ground...).
- Then tor_adversary_attack: every foe acts (fell abilities, then as many attacks as its Might) and the next round starts. Give foeId to move a single foe.
- Hero Endurance, Hope, Shadow and wounds update automatically. End with tor_combat_end when the foes are gone, the heroes flee or you decide (victory, escape, defeat, parley).

## Trackers
- tor_update_hero changes Endurance, Hope, Shadow, Fatigue, Wounded, etc. after damage, rest or consequences. tor_update_company changes Fellowship points, phase (adventuring/fellowship), region, patron, safe haven and journey.
`;

export const torTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;
  const { db } = deps;

  server.registerTool(
    'tor_how_to_play',
    {
      title: 'How to run The One Ring (Strider Mode)',
      description:
        'Read once before running a The One Ring campaign (ruleset "tor-strider"): which tor_* tool to use for skill rolls, yes/no questions, inspiration, journeys, combat and the Eye of Mordor.',
      annotations: READ_ONLY,
    },
    () => Promise.resolve({ content: [{ type: 'text', text: TOR_GUIDE }] }),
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
        'Resolve a hero action with the Feat die + Success dice against the hero’s Target Number. kind: "skill" (with skill), "combat" (proficiency + targetParry), "valour", "wisdom", "protection" (injury = TN) or "shadow" (shadowSource + shadowPoints). The sheet decides dice, TN and Favoured; Weary and Miserable apply automatically. Set spendHope only when the player chooses to. march: true (skill "travel") is a Marching Test that moves the current journey forward.',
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
        'Roll the next journey event (Strider Mode): event type from the region (border Favoured, wild normal, dark Ill-favoured), a detail and the skill the target hero must roll. Terrain: "hard" (−1 die), "road" (+1 die) or null; on a journey with a route it defaults to the terrain where the Company is, and the event is marked on the map there. Without heroId the target alternates between heroes.',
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
        'Start a fight against one or more groups of foes: { adversary, count } from tor_adversaries, or your own stats. Optional description, darkness/sunlight/fire, and initial stances per hero id (default Open). Only one combat at a time.',
      inputSchema: TorCombatStartRequest.extend({ adventureId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...body } = args;
        return playResult(
          ctx,
          await tor.torCombatStart(deps, actor, id, TorCombatStartRequest.parse(body)),
        );
      }),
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
        'A hero attacks a foe (default: the one engaged with them). The app picks the best weapon for the stance unless you name one, spends icons on special damage (heavy-blow, fend-off, pierce, shield-thrust) and resolves Piercing Blows and foe Protection. escape: true to flee (Defensive/Skirmish roll; Rearward leaves freely). volley: true for the opening ranged volley. spendHope only when the player says so.',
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
        'Instead of attacking, a hero attempts their stance task: intimidate-foe (Forward, AWE), rally-comrades (Open, ENHEARTEN), protect-companion (Defensive, BATTLE; targetHeroId), prepare-shot (Rearward, SCAN), gain-ground (Skirmish, ATHLETICS or SCAN), dull-witted (Forward, RIDDLE against a troll; foeId). The skill is chosen automatically unless you pass one.',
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
          { combat, heroes: company.heroes.map(heroSummary) },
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
    'tor_update_hero',
    {
      title: 'Update a hero’s trackers',
      description:
        'Change a hero’s current Endurance, Hope, Shadow, Shadow scars, Fatigue, Wounded, Valour, Wisdom, treasure, flaws or notes (after damage, rest, journey Fatigue or a consequence). Values are clamped to the sheet. Send only the fields that change.',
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
        ),
      ),
  );

  server.registerTool(
    'tor_update_company',
    {
      title: 'Update the Company',
      description:
        'Change Company trackers: Fellowship points, region (border/wild/dark), hunt modifiers, phase (adventuring/fellowship: entering fellowship refills Fellowship, returning to adventuring resets the Eye), patron, safe haven, journey or notes. journey: from and to (two Eriador places get a map route and hex count; otherwise also hexes and hardHexes), season (summer or winter), days so far, progress (hex reached); changing from or to starts a new journey; null ends it.',
      inputSchema: UpdateTorCompanyRequest.extend({ campaignId }).shape,
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { campaignId: id, ...body } = args;
        return companyResult(
          await tor.updateTorCompany(db, actor, id, UpdateTorCompanyRequest.parse(body)),
          'Company updated.',
        );
      }),
  );

  server.registerTool(
    'tor_preview_hero',
    {
      title: 'Preview a hero build',
      description:
        'Check a hero build without saving: returns the computed sheet and any rule problems (in English). Use it to help players build a hero step by step before tor_create_hero.',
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
        return Promise.resolve(
          ok(
            problems.length === 0
              ? 'The build is valid.'
              : problems.map((p) => torProblemText(p, 'en')).join(' '),
            { sheet, problems },
          ),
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
};
