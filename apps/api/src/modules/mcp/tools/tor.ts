/**
 * Tools MCP de The One Ring 2e + Strider Mode (docs/07-the-one-ring.md). Llaman a los mismos casos
 * de uso que REST (modules/tor/service.ts): misma autorización y mismo registro firmado.
 */
import {
  fortuneText,
  journeyDetailText,
  loreWord,
  revelationText,
  torName,
  torProblemText,
} from '@gme/content';
import {
  CreateTorHeroRequest,
  Odds,
  type OracleEvent,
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
import { TELLING_FOR_ODDS } from '@gme/engine';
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
    journey: company.journey,
    useFortuneTables: company.useFortuneTables,
    heroes: company.heroes.map(heroSummary),
  };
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
      return `Journey event "${name}" — ${detail}. Fatigue ${v.fatigue} for the target (apply with tor_update_hero). ${how}`;
    }
    case 'eye':
      return v.eye.hunt
        ? 'The Hunt threshold was reached: a Revelation Episode follows (next event).'
        : `Eye Awareness is ${v.eye.to}; the Hunt starts at ${v.eye.threshold}.`;
    case 'revelation':
      return `Revelation Episode: ${revelationText(v.entry, 'en')} Introduce this threat soon. Eye Awareness resets to ${v.eyeAfter}.`;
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
- Valour (fear, courage), Wisdom (temptation, judgement), Protection (after a Piercing Blow, injury = TN) and Shadow tests (shadowSource dread/greed/sorcery + shadowPoints) are tor_roll kinds too.
- An Eye outside combat raises Eye Awareness. With Fortune tables on, a rune success or an Eye failure adds a Fortune/Ill-Fortune twist automatically.

## Questions about the world
- Yes/no: tor_ask (Telling Table). Pick the chance honestly: certain, likely, middling, doubtful, unthinkable. Rune = emphatic yes, Eye = emphatic no.
- Open questions ("who is at the inn?", "what does the ruin hold?"): tor_lore (Action, Aspect, Focus words). Mythic tools (mythic_meaning, mythic_random_event, scenes and Chaos) still work for scene framing.

## Journeys
- Set the region with tor_update_company (border, wild, dark). For each stage call tor_journey_event, then have the target hero make the skill roll it names (tor_roll with journey: true) and apply Fatigue/consequences with tor_update_hero.

## The Eye of Mordor
- The app tracks Eye Awareness and rolls a Revelation Episode when the Hunt threshold is reached. Use tor_eye to add Eye Awareness for Shadow gained outside combat or magic (reason required), or to reset it.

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
        'Read once before running a The One Ring campaign (ruleset "tor-strider"): which tor_* tool to use for skill rolls, yes/no questions, inspiration, journeys and the Eye of Mordor.',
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
        'Resolve a hero action with the Feat die + Success dice against the hero’s Target Number. kind: "skill" (with skill), "combat" (proficiency + targetParry), "valour", "wisdom", "protection" (injury = TN) or "shadow" (shadowSource + shadowPoints). The sheet decides dice, TN and Favoured; Weary and Miserable apply automatically. Set spendHope only when the player chooses to.',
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
        'Roll the next journey event (Strider Mode): event type from the region (border Favoured, wild normal, dark Ill-favoured), a detail and the skill the target hero must roll. Terrain: "hard" (−1 die) or "road" (+1 die). Without heroId the target alternates between heroes.',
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
        'Change Company trackers: Fellowship points, region (border/wild/dark), hunt modifiers, phase (adventuring/fellowship: entering fellowship refills Fellowship, returning to adventuring resets the Eye), patron, safe haven, journey (from, to, days) or notes.',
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
