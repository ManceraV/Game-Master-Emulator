/**
 * The One Ring 2e + Strider Mode (docs/07-the-one-ring.md): Compañía, héroes y tiradas propias.
 *
 * La Compañía vive en `campaigns.system_state` y cada héroe en una fila de `player_characters`
 * (`sheet = { build, state }`). Las tiradas pasan por la misma `play()` que el oráculo de Mythic:
 * aventura bloqueada, eventos `systemRoll` encadenados y firmados, e idempotencia en la ruta.
 * REST y MCP comparten estas funciones.
 */
import {
  type CreateTorHeroRequest,
  type PreviewTorHeroRequest,
  TorAdvancement,
  type TorAdvanceRequest,
  type TorCouncilEndRequest,
  type TorCouncilStartRequest,
  type TorFellowshipEndRequest,
  type TorHardenWillRequest,
  type TorFocusHarmRequest,
  type TorQuestEndRequest,
  type TorQuestStartRequest,
  type TorMadnessRequest,
  type TorFellowshipShadowRequest,
  type TorFellowshipStartRequest,
  type TorMilestoneRequest,
  type TorUndertakingRequest,
  type SystemRollValue,
  type TorCombatAttackRequest,
  type TorCombatEndRequest,
  TorCombatFoesRequest,
  type TorCombatStanceRequest,
  TorCombatStartRequest,
  type TorCombatTaskRequest,
  type TorCompany,
  TorCompanyState,
  type TorEyeRequest,
  type TorFortuneRequest,
  type TorHarmRequest,
  type TorHero,
  TorHeroBuild,
  TorHeroState,
  type TorJourneyEventRequest,
  type TorLoreRequest,
  type TorJourneyEventOutcome,
  type TorMarch,
  TOR_MAX_OWN_FOES,
  type TorPlayResponse,
  type TorRestRequest,
  type TorRevelationRequest,
  type TorRollRequest,
  type TorTellingRequest,
  type UpdateTorCompanyRequest,
  type UpdateTorHeroRequest,
} from '@gme/contracts';
import { campaigns, type Database, type Executor, playerCharacters } from '@gme/db';
import * as engine from '@gme/engine';
import { and, asc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, notFound, ruleViolation } from '../../http/errors.ts';
import { ANY_ROLE, campaignFor, type CampaignRow, PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';
import { diceFor, play, type PlayContext, type PlayDeps, push } from '../play/service.ts';
import { regionAt, startsJourney, updateJourney } from './journey.ts';
import { heroConcept } from './pregens.ts';

type Body<T extends z.ZodType> = z.output<T>;
type HeroRow = typeof playerCharacters.$inferSelect;
type CompanyState = z.output<typeof TorCompanyState>;
type Build = z.output<typeof TorHeroBuild>;
type State = engine.TorHeroState;
type Advancement = z.output<typeof TorAdvancement>;

interface LoadedHero {
  row: HeroRow;
  build: Build;
  state: State;
  /** Lo ganado en las Fases de Comunidad (rangos, Virtudes, Recompensas, heredero). */
  advancement: Advancement;
}

// ── Lectura y DTO ──────────────────────────────────────────────────────────

function requireTor(campaign: CampaignRow): void {
  if (campaign.ruleset !== 'tor-strider') {
    throw conflict('Esta campaña no usa The One Ring. Crea una campaña con ese sistema.');
  }
}

function companyState(campaign: CampaignRow): CompanyState {
  const parsed = TorCompanyState.safeParse(campaign.systemState);
  return parsed.success ? parsed.data : TorCompanyState.parse({});
}

/** El motor espera `TorHeroState`; lo guardado puede venir de una versión anterior. */
function readHero(row: HeroRow): LoadedHero {
  const sheet = row.sheet as { build?: unknown; state?: unknown; advancement?: unknown };
  const build = TorHeroBuild.parse(sheet.build);
  const storedAdvancement = TorAdvancement.safeParse(sheet.advancement ?? {});
  const advancement = storedAdvancement.success ? storedAdvancement.data : TorAdvancement.parse({});
  const fresh = engine.initialTorState(engine.computeTorSheet(build, 'company', advancement));
  const stored = TorHeroState.partial().safeParse(sheet.state ?? {});
  const state = { ...fresh, ...(stored.success ? stripUndefined(stored.data) : {}) };
  return { row, build, state, advancement };
}

/** Hoja del héroe con lo ganado en las Fases de Comunidad. */
const sheetOf = (hero: LoadedHero, mode: engine.TorRulesMode): engine.TorSheet =>
  engine.computeTorSheet(hero.build, mode, hero.advancement);

function stripUndefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

async function loadHeroes(db: Executor, campaignId: string): Promise<LoadedHero[]> {
  const rows = await db
    .select()
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaignId))
    .orderBy(asc(playerCharacters.sortOrder), asc(playerCharacters.createdAt));
  // Solo los héroes de TOR (un PJ genérico sin `build` no cuenta en la Compañía).
  return rows.filter((r) => (r.sheet as { build?: unknown }).build !== undefined).map(readHero);
}

/** Lo que depende de la Compañía entera: modo, Comunidad, Ojo y Umbral de Caza. */
function derived(state: CompanyState, heroes: readonly LoadedHero[]) {
  const mode = engine.torModeFor(Math.max(1, heroes.length));
  // «Tres son compañía» (+1 por héroe con la Virtud) y «Reforzar la comunidad» (+1 hasta la
  // próxima Fase) suben la puntuación de Comunidad.
  const threeIsCompany = heroes.filter((h) =>
    engine.virtueIds(h.build, h.advancement).includes('three-is-company'),
  ).length;
  const fellowshipMax =
    engine.fellowshipScore(
      heroes.length > 0 ? heroes.map((h) => h.build.culture) : [],
      state.patron,
    ) +
    threeIsCompany +
    (state.strengthened ? 1 : 0);
  const startingEye = engine.startingEyeAwareness(
    heroes.map((h) => ({
      culture: h.build.culture,
      valour: h.state.valour,
      famousItems: h.state.famousItems,
    })),
  );
  const threshold = engine.huntThreshold(state.region, state.huntModifiers);
  const eye = state.eyeAwareness ?? startingEye;
  const fellowship = Math.min(state.fellowship ?? fellowshipMax, fellowshipMax);
  return { mode, fellowshipMax, startingEye, threshold, eye, fellowship };
}

function heroDto(hero: LoadedHero, mode: engine.TorRulesMode): z.input<typeof TorHero> {
  const sheet = sheetOf(hero, mode);
  return {
    id: hero.row.id,
    campaignId: hero.row.campaignId,
    name: hero.row.name,
    playerName: hero.row.playerName,
    sortOrder: hero.row.sortOrder,
    build: hero.build,
    sheet,
    state: hero.state,
    advancement: hero.advancement,
    conditions: engine.torConditions(sheet, hero.state),
    problems: engine.validateTorBuild(hero.build, mode),
  };
}

const countFoes = (groups: readonly { count?: number | undefined }[]): number =>
  groups.reduce((n, g) => n + (g.count ?? 1), 0);

/** La mesa ve que el combate está ajustado y cuánto, pero no a quién se quitó (D35). */
function combatView({
  adjusted,
  ...combat
}: engine.TorCombatState): z.input<typeof TorCompany>['combat'] {
  const fit = adjusted && {
    heroes: adjusted.heroes,
    table: adjusted.table,
    missing: countFoes(adjusted.missing),
    weakened: adjusted.weakened.length,
  };
  return { ...combat, fit };
}

function companyDto(
  campaign: CampaignRow,
  state: CompanyState,
  heroes: readonly LoadedHero[],
): z.input<typeof TorCompany> {
  const d = derived(state, heroes);
  return {
    campaignId: campaign.id,
    mode: d.mode,
    name: state.name,
    patron: state.patron,
    safeHaven: state.safeHaven,
    region: state.region,
    huntModifiers: state.huntModifiers,
    phase: state.phase,
    journey: state.journey,
    useFortuneTables: state.useFortuneTables,
    notes: state.notes,
    combat: state.combat && combatView(state.combat),
    fellowshipPhase: state.fellowshipPhase,
    council: state.council,
    quest: state.quest,
    questsDone: state.questsDone,
    journeyRoles: state.journeyRoles,
    strengthened: state.strengthened,
    ponderedMaps: state.ponderedMaps,
    songs: state.songs,
    ownFoes: state.ownFoes,
    fellowship: { current: d.fellowship, max: d.fellowshipMax },
    eye: { current: d.eye, starting: d.startingEye, threshold: d.threshold },
    experienceBudget: engine.previousExperienceBudget(Math.min(4, heroes.length + 1)),
    heroes: heroes.map((h) => heroDto(h, d.mode)),
  };
}

async function lockCampaign(tx: Executor, campaignId: string): Promise<CampaignRow> {
  const [row] = await tx
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1)
    .for('update');
  if (!row) throw notFound('La campaña');
  return row;
}

async function saveCompany(tx: Executor, campaignId: string, state: CompanyState): Promise<void> {
  await tx.update(campaigns).set({ systemState: state }).where(eq(campaigns.id, campaignId));
}

async function saveHero(tx: Executor, hero: LoadedHero): Promise<void> {
  await tx
    .update(playerCharacters)
    .set({
      name: hero.build.name,
      concept: heroConcept(hero.build),
      sheet: { build: hero.build, state: hero.state, advancement: hero.advancement },
    })
    .where(eq(playerCharacters.id, hero.row.id));
}

/** Recupera las Virtudes que se usan una vez por combate, consejo, viaje o Fase. */
function refreshUses(hero: LoadedHero, moment: engine.TorVirtueScene | 'fellowship'): boolean {
  const virtueUses = engine.refreshVirtueUses(hero.state.virtueUses, moment);
  if (Object.keys(virtueUses).length === Object.keys(hero.state.virtueUses).length) return false;
  hero.state = { ...hero.state, virtueUses };
  return true;
}

const virtuesOf = (hero: LoadedHero): engine.TorVirtue[] =>
  engine.heroVirtueIds(hero.build, hero.advancement, hero.state);

function failBuild(problems: engine.TorBuildProblem[]): never {
  throw ruleViolation('La construcción del héroe no es válida.', { problems });
}

// ── Compañía y héroes ──────────────────────────────────────────────────────

export async function getTorCompany(db: Executor, actor: Actor, campaignId: string) {
  const campaign = await campaignFor(db, actor, campaignId, ANY_ROLE);
  requireTor(campaign);
  return companyDto(campaign, companyState(campaign), await loadHeroes(db, campaign.id));
}

export function updateTorCompany(
  db: Database,
  actor: Actor,
  campaignId: string,
  body: Body<typeof UpdateTorCompanyRequest>,
) {
  return db.transaction(async (tx) => {
    await campaignFor(tx, actor, campaignId, PLAY_ROLES);
    const campaign = await lockCampaign(tx, campaignId);
    requireTor(campaign);
    const state = companyState(campaign);
    const { journey, questNotes, journeyRoles, ...rest } = body;
    const next: CompanyState = { ...state, ...stripUndefined(rest) };
    if (journeyRoles !== undefined) {
      const heroes = await loadHeroes(tx, campaign.id);
      if (journeyRoles !== null) {
        if (engine.torModeFor(heroes.length) !== 'company') {
          throw ruleViolation(
            'Los papeles de viaje solo se usan con 3 o 4 héroes: en solitario o en pareja, el suceso va directo a una habilidad.',
          );
        }
        const problem = engine.journeyRolesProblem(
          journeyRoles,
          heroes.map((h) => h.row.id),
        );
        if (problem) throw ruleViolation(ROLE_PROBLEMS[problem]);
      }
      next.journeyRoles = journeyRoles;
    }
    if (questNotes !== undefined) {
      if (!state.quest) throw conflict('No hay ninguna misión en curso.');
      next.quest = { ...state.quest, notes: questNotes };
    }
    if (journey !== undefined) {
      next.journey = journey === null ? null : updateJourney(state.journey, journey);
      if (journey !== null && startsJourney(state.journey, journey)) {
        for (const hero of await loadHeroes(tx, campaign.id)) {
          if (refreshUses(hero, 'journey')) await saveHero(tx, hero);
        }
      }
      next.region = rest.region ?? regionAt(next.journey) ?? next.region;
    }
    if (body.phase === 'fellowship' && state.phase !== 'fellowship') {
      // Fase de Comunidad: la Comunidad se recupera entera.
      next.fellowship = null;
    }
    if (body.phase === 'adventuring' && state.phase === 'fellowship') {
      // Nueva Fase de Aventuras: el Ojo vuelve a su valor inicial (Strider Mode p. 13) y las
      // canciones se pueden cantar otra vez.
      next.eyeAwareness = null;
      next.fellowshipPhase = null;
      next.songs = next.songs.map((song) => ({ ...song, used: false }));
    }
    await saveCompany(tx, campaign.id, next);
    return companyDto(campaign, next, await loadHeroes(tx, campaign.id));
  });
}

export function previewTorHero(body: Body<typeof PreviewTorHeroRequest>) {
  const mode = engine.torModeFor(body.heroCount);
  return {
    sheet: engine.computeTorSheet(body.build, mode),
    problems: engine.validateTorBuild(body.build, mode),
  };
}

export function createTorHero(
  db: Database,
  actor: Actor,
  campaignId: string,
  body: Body<typeof CreateTorHeroRequest>,
) {
  return db.transaction(async (tx) => {
    await campaignFor(tx, actor, campaignId, PLAY_ROLES);
    const campaign = await lockCampaign(tx, campaignId);
    requireTor(campaign);
    const heroes = await loadHeroes(tx, campaign.id);
    const parent = body.heirOf ? heroes.find((h) => h.row.id === body.heirOf?.parentId) : null;
    if (body.heirOf && !parent) throw notFound('El héroe que se retira');
    if (!parent && heroes.length >= engine.MAX_COMPANY_HEROES) {
      throw conflict(`La Compañía ya tiene ${engine.MAX_COMPANY_HEROES} héroes.`);
    }
    // Un heredero ocupa el sitio del héroe que se retira: la Compañía no crece.
    const mode = engine.torModeFor(parent ? heroes.length : heroes.length + 1);
    const { build, advancement } = parent
      ? heirBuild(parent, body.build, body.heirOf?.heirlooms ?? [], mode)
      : {
          build: { ...body.build, heir: null, fromBook: null },
          advancement: TorAdvancement.parse({}),
        };
    const problems = engine.validateTorBuild(build, mode);
    if (problems.length > 0) failBuild(problems);
    const sheet = engine.computeTorSheet(build, mode, advancement);
    await tx.insert(playerCharacters).values({
      campaignId: campaign.id,
      name: build.name,
      concept: heroConcept(build),
      playerName: parent ? parent.row.playerName : body.playerName,
      sortOrder: parent ? parent.row.sortOrder : heroes.length,
      sheet: { build, state: engine.initialTorState(sheet), advancement },
    });
    if (parent) {
      await tx
        .delete(playerCharacters)
        .where(
          and(eq(playerCharacters.id, parent.row.id), eq(playerCharacters.campaignId, campaign.id)),
        );
    }
    return companyDto(campaign, companyState(campaign), await loadHeroes(tx, campaign.id));
  });
}

/**
 * Heredero (reglas básicas p. 57): presupuesto = la reserva del héroe que se retira (10+), su nivel
 * de vida, una de sus habilidades Favorecidas como herencia y, con 15+ de reserva, sus piezas con
 * Recompensas como reliquias (1; 2 con 20).
 */
function heirBuild(
  parent: LoadedHero,
  build: Build,
  heirlooms: readonly engine.TorRewardTarget[],
  mode: engine.TorRulesMode,
): { build: Build; advancement: Advancement } {
  const reserve = parent.advancement.heir?.reserve ?? 0;
  if (reserve < engine.TOR_HEIR_READY) {
    throw ruleViolation(
      `${parent.build.name} necesita un heredero con ${engine.TOR_HEIR_READY} puntos de reserva o más (empresa «Criar un heredero», en Yule).`,
    );
  }
  const parentSheet = sheetOf(parent, mode);
  const heritage = build.heir?.heritage;
  if (!heritage || !parentSheet.skills[heritage].favoured) {
    throw ruleViolation(
      `La herencia tiene que ser una habilidad Favorecida de ${parent.build.name}.`,
    );
  }
  const allowed = engine.heirloomsFor(reserve);
  const unique = [...new Set(heirlooms)];
  if (unique.length > allowed) {
    throw ruleViolation(
      allowed === 0
        ? 'Las reliquias llegan con 15 puntos de reserva o más.'
        : `Con ${reserve} puntos de reserva se hereda${allowed === 1 ? ' una reliquia' : 'n dos reliquias'}.`,
    );
  }
  const own = engine.heroRewards(build);
  const rewards: engine.TorRewardChoice[] = [];
  for (const target of unique) {
    const inherited = engine.gearRewards(parent.build, parent.advancement, target);
    if (inherited.length === 0) {
      throw ruleViolation(
        'Una reliquia es una pieza del héroe que se retira con alguna Recompensa.',
      );
    }
    if (!engine.ownsGear(build, target)) {
      throw ruleViolation('El heredero tiene que llevar la pieza que hereda: añádela a su equipo.');
    }
    for (const reward of inherited) {
      const repeated = [...own, ...rewards].some((r) => r.reward === reward && r.target === target);
      if (!repeated) rewards.push({ reward, target });
    }
  }
  return {
    build: {
      ...build,
      fromBook: null,
      heir: {
        parentName: parent.build.name,
        heritage,
        standard: parentSheet.standard,
        budget: reserve,
      },
    },
    advancement: TorAdvancement.parse({ rewards }),
  };
}

async function heroIn(tx: Executor, campaignId: string, heroId: string): Promise<LoadedHero> {
  const heroes = await loadHeroes(tx, campaignId);
  const hero = heroes.find((h) => h.row.id === heroId);
  if (!hero) throw notFound('El héroe');
  return hero;
}

export function updateTorHero(
  db: Database,
  actor: Actor,
  campaignId: string,
  heroId: string,
  body: Body<typeof UpdateTorHeroRequest>,
) {
  return db.transaction(async (tx) => {
    await campaignFor(tx, actor, campaignId, PLAY_ROLES);
    const campaign = await lockCampaign(tx, campaignId);
    requireTor(campaign);
    const heroes = await loadHeroes(tx, campaign.id);
    const hero = heroes.find((h) => h.row.id === heroId);
    if (!hero) throw notFound('El héroe');
    const mode = engine.torModeFor(heroes.length);
    if (body.build) {
      // Lo que trae la hoja del libro no se puede poner ni quitar editando: se conserva.
      const build = { ...body.build, fromBook: hero.build.fromBook ?? null };
      const problems = engine.validateTorBuild(build, mode);
      if (problems.length > 0) failBuild(problems);
      hero.build = build;
    }
    if (body.state) {
      const focus = body.state.fellowshipFocus;
      if (focus && !engine.TOR_MODE_RULES[mode].fellowshipFocus) {
        throw ruleViolation(
          'Un héroe en solitario no tiene Foco de Comunidad (Strider Mode p. 5).',
        );
      }
      if (focus && (focus === hero.row.id || !heroes.some((h) => h.row.id === focus))) {
        throw ruleViolation('El Foco de Comunidad debe ser otro héroe de la Compañía.');
      }
      hero.state = { ...hero.state, ...stripUndefined(body.state) };
    }
    hero.state = engine.clampTorState(sheetOf(hero, mode), hero.state);
    await saveHero(tx, hero);
    if (body.playerName !== undefined || body.sortOrder !== undefined) {
      await tx
        .update(playerCharacters)
        .set({
          ...(body.playerName !== undefined && { playerName: body.playerName }),
          ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
        })
        .where(eq(playerCharacters.id, hero.row.id));
    }
    return companyDto(campaign, companyState(campaign), await loadHeroes(tx, campaign.id));
  });
}

export function deleteTorHero(db: Database, actor: Actor, campaignId: string, heroId: string) {
  return db.transaction(async (tx) => {
    await campaignFor(tx, actor, campaignId, PLAY_ROLES);
    const campaign = await lockCampaign(tx, campaignId);
    requireTor(campaign);
    await heroIn(tx, campaign.id, heroId);
    await tx
      .delete(playerCharacters)
      .where(and(eq(playerCharacters.id, heroId), eq(playerCharacters.campaignId, campaign.id)));
    // Quien lo tenía como Foco se queda sin Foco, y deja su papel de viaje libre.
    const heroes = await loadHeroes(tx, campaign.id);
    for (const hero of heroes) {
      if (hero.state.fellowshipFocus === heroId) {
        hero.state = { ...hero.state, fellowshipFocus: null };
        await saveHero(tx, hero);
      }
    }
    const state = companyState(campaign);
    if (state.journeyRoles) {
      const roles = state.journeyRoles;
      state.journeyRoles = {
        guide: roles.guide.filter((id) => id !== heroId),
        hunter: roles.hunter.filter((id) => id !== heroId),
        lookout: roles.lookout.filter((id) => id !== heroId),
        scout: roles.scout.filter((id) => id !== heroId),
      };
      await saveCompany(tx, campaign.id, state);
    }
    return companyDto(campaign, state, heroes);
  });
}

// ── Tiradas ────────────────────────────────────────────────────────────────

interface TorContext {
  ctx: PlayContext;
  campaign: CampaignRow;
  company: CompanyState;
  heroes: LoadedHero[];
  dirtyHeroes: Set<LoadedHero>;
  dirtyCompany: boolean;
}

type TorPlayResult = z.input<typeof TorPlayResponse>;

/** `play()` + la Compañía: carga, deja que `run` tire y guarda lo que cambió. */
async function torPlay(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  run: (t: TorContext) => void,
): Promise<TorPlayResult> {
  let campaignId = '';
  const result = await play(deps, actor, adventureId, async (ctx) => {
    const campaign = await lockCampaign(ctx.tx, ctx.loaded.campaign.id);
    requireTor(campaign);
    campaignId = campaign.id;
    const t: TorContext = {
      ctx,
      campaign,
      company: companyState(campaign),
      heroes: await loadHeroes(ctx.tx, campaign.id),
      dirtyHeroes: new Set(),
      dirtyCompany: false,
    };
    const woundedBefore = new Set(t.heroes.filter((h) => h.state.wounded).map((h) => h.row.id));
    run(t);
    // Quien ve a su Foco caer Herido gana 1 de Sombra sin tirada (p. 55).
    for (const hero of t.heroes) {
      if (hero.state.wounded && !woundedBefore.has(hero.row.id)) {
        focusShadowFor(t, hero, 'wounded', { automatic: true });
      }
    }
    for (const hero of t.dirtyHeroes) await saveHero(ctx.tx, hero);
    if (t.dirtyCompany) await saveCompany(ctx.tx, campaign.id, t.company);
  });
  return { ...result, company: await getTorCompany(deps.db, actor, campaignId) };
}

function heroOf(t: TorContext, heroId: string): LoadedHero {
  const hero = t.heroes.find((h) => h.row.id === heroId);
  if (!hero) throw notFound('El héroe');
  return hero;
}

// ── Foco de Comunidad y papeles de viaje (docs/07-the-one-ring.md §14) ─────

const ROLE_PROBLEMS: Record<engine.JourneyRolesProblem, string> = {
  unknown: 'Los papeles de viaje nombran a un héroe que no está en la Compañía.',
  guide: 'Los papeles de viaje necesitan un único Guía.',
  uncovered: 'Cada papel de viaje necesita al menos un héroe: Guía, Cazador, Vigía y Explorador.',
  idle: 'Cada héroe necesita al menos un papel de viaje.',
};

/** Los papeles de viaje de una Compañía de 3-4 héroes; si faltan o no valen, para la jugada. */
function journeyRolesOf(t: TorContext): engine.TorJourneyRoles {
  const roles = t.company.journeyRoles;
  if (!roles) {
    throw ruleViolation(
      'Con 3 o 4 héroes, primero asignen los papeles de viaje: un Guía y al menos un Cazador, un Vigía y un Explorador.',
    );
  }
  const problem = engine.journeyRolesProblem(
    roles,
    t.heroes.map((h) => h.row.id),
  );
  if (problem) throw ruleViolation(ROLE_PROBLEMS[problem]);
  return roles;
}

/**
 * Sombra por el Foco (p. 55): quienes tienen a `harmed` como Foco ganan 1 de Sombra sin tirada.
 * Fuera de combate, esa Sombra sube el Ojo (Strider Mode p. 13). Devuelve si alguien la ganó.
 */
function focusShadowFor(
  t: TorContext,
  harmed: LoadedHero,
  reason: engine.TorFocusHarm,
  input: { automatic: boolean; note?: string | undefined },
): boolean {
  const { mode } = derived(t.company, t.heroes);
  if (!engine.TOR_MODE_RULES[mode].fellowshipFocus) return false;
  const outcome = engine.focusShadow(
    t.heroes.map((h) => ({ id: h.row.id, focus: h.state.fellowshipFocus })),
    harmed.row.id,
    reason,
  );
  if (outcome.value.heroIds.length === 0) return false;
  const heroes = outcome.value.heroIds.map((id) => {
    const hero = heroOf(t, id);
    const from = hero.state.shadow;
    hero.state = engine.clampTorState(sheetOf(hero, mode), { ...hero.state, shadow: from + 1 });
    t.dirtyHeroes.add(hero);
    return { heroId: id, heroName: hero.build.name, shadow: { from, to: hero.state.shadow } };
  });
  const gained = heroes.reduce((sum, h) => sum + h.shadow.to - h.shadow.from, 0);
  const outside = reason !== 'wounded' && !t.company.combat && t.company.phase === 'adventuring';
  const eye = outside ? moveEye(t, gained) : null;
  pushValue(
    t,
    {
      action: 'focusShadow',
      heroId: harmed.row.id,
      reason,
      automatic: input.automatic,
      ...(input.note ? { note: input.note } : {}),
    },
    { rolls: outcome.rolls, trace: [...outcome.trace, ...(eye?.trace ?? [])] },
    {
      action: 'focusShadow',
      heroId: harmed.row.id,
      heroName: harmed.build.name,
      reason,
      heroes,
      eye: eye?.value ?? null,
    },
  );
  revelationIfHunted(t, eye?.value ?? null);
  return true;
}

/** Sube o baja el Ojo; si alcanza el Umbral de Caza, tira la Revelación y lo reinicia. */
function moveEye(t: TorContext, delta: number): engine.Outcome<engine.EyeChange> | null {
  if (delta === 0) return null;
  const d = derived(t.company, t.heroes);
  const outcome = engine.changeEyeAwareness(d.eye, delta, d.threshold);
  t.company.eyeAwareness = outcome.value.to;
  t.dirtyCompany = true;
  return outcome;
}

function revelationIfHunted(t: TorContext, change: engine.EyeChange | null): void {
  if (!change?.hunt || change.to <= change.from) return;
  const outcome = engine.revelationEpisode(t.ctx.deps.rng());
  const starting = derived({ ...t.company, eyeAwareness: null }, t.heroes).startingEye;
  t.company.eyeAwareness = null;
  t.dirtyCompany = true;
  pushValue(t, { action: 'revelation' }, outcome, {
    action: 'revelation',
    face: outcome.value.face,
    entry: engine.featIndex(outcome.value.face),
    eyeAfter: starting,
  });
}

function pushValue(
  t: TorContext,
  input: Record<string, unknown>,
  outcome: { rolls: engine.DiceRoll[]; trace: engine.TraceStep[] },
  value: z.input<typeof SystemRollValue>,
  source: 'server' | 'manual' = 'server',
): string {
  return push(
    t.ctx,
    'systemRoll',
    input,
    { value, rolls: outcome.rolls, trace: outcome.trace },
    { source },
  );
}

/** Tabla de Fortuna o Mala Fortuna (manual o tras una runa / un Ojo). */
function rollFortune(
  t: TorContext,
  table: 'fortune' | 'illFortune',
  heroId: string | null,
  rng: engine.Rng,
  input: Record<string, unknown>,
  source: 'server' | 'manual',
): void {
  const outcome = engine.fortuneTable(rng, table);
  const eye =
    t.company.phase === 'adventuring' ? moveEye(t, outcome.value.eyeAwarenessDelta) : null;
  pushValue(
    t,
    input,
    {
      rolls: outcome.rolls,
      trace: [...outcome.trace, ...(eye?.trace ?? [])],
    },
    {
      action: 'fortune',
      table,
      face: outcome.value.face,
      entry: engine.featIndex(outcome.value.face),
      heroId,
      eye: eye?.value ?? null,
    },
    source,
  );
  revelationIfHunted(t, eye?.value ?? null);
}

interface RollPlan {
  baseDice: number;
  tn: number;
  favoured: boolean;
}

function planRoll(
  body: Body<typeof TorRollRequest>,
  sheet: engine.TorSheet,
  hero: LoadedHero,
): RollPlan {
  const { state } = hero;
  const favouredRoll = (kind: 'valour' | 'wisdom') => sheet.favouredRolls.includes(kind);
  switch (body.kind) {
    case 'skill': {
      if (!body.skill) throw ruleViolation('Indica la habilidad que se tira.');
      const roll = engine.skillRoll(sheet, body.skill);
      return { baseDice: roll.dice, tn: roll.tn, favoured: roll.favoured };
    }
    case 'combat': {
      if (!body.proficiency) throw ruleViolation('Indica la competencia de combate.');
      return {
        baseDice: sheet.proficiencies[body.proficiency],
        tn: sheet.tn.strength + (body.targetParry ?? 0),
        favoured: false,
      };
    }
    case 'valour':
      return { baseDice: state.valour, tn: sheet.tn.heart, favoured: favouredRoll('valour') };
    case 'wisdom':
      return { baseDice: state.wisdom, tn: sheet.tn.wits, favoured: favouredRoll('wisdom') };
    case 'protection': {
      if (body.injury === undefined) throw ruleViolation('Indica la Herida del arma enemiga.');
      // «Ajustada»: -2 al NO por pieza (armadura y yelmo).
      const closeFitting = (['armour', 'helm'] as const).filter((slot) =>
        engine.gearRewards(hero.build, hero.advancement, slot).includes('close-fitting'),
      ).length;
      return {
        baseDice: sheet.protection,
        tn: body.injury - 2 * closeFitting,
        favoured: false,
      };
    }
    case 'shadow': {
      const source = body.shadowSource ?? 'dread';
      return source === 'dread'
        ? { baseDice: state.valour, tn: sheet.tn.heart, favoured: favouredRoll('valour') }
        : { baseDice: state.wisdom, tn: sheet.tn.wits, favoured: favouredRoll('wisdom') };
    }
  }
}

export function torRoll(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorRollRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const hero = heroOf(t, body.heroId);
    const d = derived(t.company, t.heroes);
    const sheet = sheetOf(hero, d.mode);
    const plan = planRoll(body, sheet, hero);
    const journey = body.march ? marchingJourney(t, body) : null;
    const resolving = body.resolveEvent ? pendingEvent(t, body, hero) : null;
    const council = body.council ? councilOf(t, body) : null;
    if (body.flaw && !hero.state.flaws.includes(body.flaw)) {
      throw ruleViolation(`${hero.build.name} no tiene el Defecto «${body.flaw}».`);
    }
    const inspired =
      body.inspired ||
      ((body.journey || body.march || body.resolveEvent) && sheet.strider && body.kind === 'skill');
    // Con papeles de viaje, la Tirada de Marcha la hace el Guía (p. 110).
    if (journey && d.mode === 'company') {
      const guide = journeyRolesOf(t).guide[0];
      if (guide !== hero.row.id) {
        const name = guide ? heroOf(t, guide).build.name : '';
        throw ruleViolation(`La Tirada de Marcha la hace el Guía de la Compañía: ${name}.`);
      }
    }
    const help = rollHelp(t, body, hero, sheet, council, body.spendHope && inspired);
    const conditions = engine.torConditions(sheet, hero.state);
    const spent = help.value.hopeSpent;
    if (spent > 0) {
      if (hero.state.hope < spent)
        throw ruleViolation(`${hero.build.name} no tiene Esperanza que gastar.`);
      hero.state.hope -= spent;
      t.dirtyHeroes.add(hero);
    }
    // Virtudes que cambian cómo lo trata la audiencia: siempre, o solo en esta tirada.
    const familiar = virtuesOf(hero).includes('friendly-and-familiar');
    const friendly = familiar || (help.value.effect?.friendly ?? false);
    // Apoyo (p. 20-21): otro héroe gasta 1 de Esperanza; (2d) si quien tira es su Foco (p. 55).
    let support: { outcome: engine.Outcome<engine.TorSupport>; helper: LoadedHero } | null = null;
    if (body.supportBy) {
      if (body.kind !== 'skill') throw ruleViolation('Solo se apoyan tiradas de habilidad.');
      if (body.supportBy === hero.row.id) {
        throw ruleViolation('Un héroe no puede apoyar su propia tirada.');
      }
      const helper = heroOf(t, body.supportBy);
      if (helper.state.hope < 1) {
        throw ruleViolation(`${helper.build.name} no tiene Esperanza para apoyar.`);
      }
      helper.state.hope -= 1;
      t.dirtyHeroes.add(helper);
      const focus = engine.TOR_MODE_RULES[d.mode].fellowshipFocus
        ? helper.state.fellowshipFocus
        : null;
      support = { outcome: engine.support(focus, hero.row.id), helper };
    }
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.rollTor(dice.rng, {
      baseDice: plan.baseDice,
      // En la Interacción, la actitud de la audiencia pone o quita un dado (p. 106).
      modifierDice:
        body.modifierDice +
        (council ? engine.councilDice(council, friendly) : 0) +
        help.value.dice +
        // El terreno del suceso de viaje: +1 por camino, −1 si es difícil (p. 113).
        (resolving?.pending.dice ?? 0) +
        (support?.outcome.value.dice ?? 0),
      hope: help.value.hope,
      tn: body.tn ?? plan.tn,
      favoured: body.favoured || plan.favoured || help.value.favoured,
      // Un Defecto que empeora la tirada la hace Desfavorecida (p. 141).
      illFavoured: body.illFavoured || conditions.illFavouredAll || body.flaw !== undefined,
      weary: conditions.weary,
      miserable: conditions.miserable,
      magical: body.magical || (help.value.effect?.magical ?? false),
    });
    dice.finish();
    const v = outcome.value;
    const virtues = [...help.value.virtues];
    const virtueShadow = help.value.effect?.shadow ?? 0;

    let shadowGained: number | null = null;
    if (body.kind === 'shadow' && body.shadowPoints !== undefined) {
      shadowGained = v.success ? Math.max(0, body.shadowPoints - (1 + v.icons)) : body.shadowPoints;
      hero.state.shadow += shadowGained;
      hero.state = engine.clampTorState(sheet, hero.state);
      t.dirtyHeroes.add(hero);
    }
    // El Ojo vigila (Strider Mode p. 13): +1 por un Ojo fuera de combate, + la Sombra ganada.
    const counts = !body.inCombat && t.company.phase === 'adventuring';
    const eyeDelta = counts
      ? (v.feat?.kept === 'eye' ? 1 : 0) + (shadowGained ?? 0) + virtueShadow
      : 0;
    const eye = moveEye(t, eyeDelta);

    // Tirada de Marcha: la Compañía avanza hasta el próximo suceso o llega (p. 110-111).
    let march: z.input<typeof TorMarch> | null = null;
    if (journey) {
      const { halfDay, ...step } = engine.marchStep(journey, v);
      journey.progress = step.to;
      t.company.region = regionAt(journey) ?? t.company.region;
      journey.days = Math.min(365, journey.days + step.days);
      journey.halfDay = halfDay;
      journey.pending = null;
      t.dirtyCompany = true;
      march = {
        ...step,
        hexes: journey.hexes,
        totalDays: journey.days,
        mounted: journey.mounted && !journey.forced,
        forced: journey.forced,
        reliefs: fatigueReliefs(t, step.fatigue, 'march'),
      };
    }

    // Suceso de viaje: el Percance suma un día y el Atajo lo quita (p. 112).
    let journeyEvent: z.input<typeof TorJourneyEventOutcome> | null = null;
    if (resolving) {
      const { pending, journey: trip } = resolving;
      const resolution = engine.resolveJourneyEvent(pending.event, v.success, d.mode);
      const days = Math.min(365, Math.max(0, trip.days + resolution.days));
      journeyEvent = {
        eventId: pending.eventId,
        event: pending.event,
        ...resolution,
        days: days - trip.days,
        totalDays: days,
        everyone:
          d.mode !== 'solo' && (pending.event === 'despair' || pending.event === 'joyful-sight'),
      };
      trip.days = days;
      trip.pending = null;
      t.dirtyCompany = true;
    }

    // Consejo: la Presentación fija el tiempo; la Interacción suma éxitos (pp. 106-107).
    const welcome = t.heroes.filter((h) => virtuesOf(h).includes('friendly-and-familiar')).length;
    const counsel = council
      ? engine.councilRoll(council, v, hero.row.id, { extraTime: welcome, friendly })
      : null;
    if (counsel && council) {
      const interaction = engine.councilStage(council) === 'interaction';
      if (interaction ? familiar && council.attitude !== 'friendly' : welcome > 0) {
        virtues.push('friendly-and-familiar');
      }
      t.company.council = counsel.value.council;
      t.dirtyCompany = true;
    }

    pushValue(
      t,
      { action: 'roll', ...body },
      {
        rolls: outcome.rolls,
        trace: [
          ...help.trace,
          ...(support?.outcome.trace ?? []),
          ...outcome.trace,
          ...(eye?.trace ?? []),
          ...(counsel?.trace ?? []),
        ],
      },
      {
        action: 'roll',
        heroId: hero.row.id,
        heroName: hero.build.name,
        kind: body.kind,
        feat: v.feat,
        dice: v.dice,
        successDice: v.successDice,
        counted: v.counted,
        icons: v.icons,
        total: v.total,
        tn: v.tn,
        success: v.success,
        automatic: v.automatic,
        degree: v.degree,
        hopeSpent: spent,
        favoured: v.feat?.mode ?? 'normal',
        weary: conditions.weary,
        miserable: conditions.miserable,
        shadowGained,
        eye: eye?.value ?? null,
        march,
        journeyEvent,
        council: counsel?.value.progress ?? null,
        support: support
          ? {
              heroId: support.helper.row.id,
              heroName: support.helper.build.name,
              dice: support.outcome.value.dice,
              focus: support.outcome.value.focus,
            }
          : null,
        virtues,
        virtueShadow,
      },
      dice.source,
    );
    if (help.value.effect?.rumour && v.success) {
      // «Extraño como noticias de Bree»: el éxito trae un rumor, con la inspiración de las tablas.
      const columns: engine.LoreColumn[] = ['action', 'aspect', 'focus'];
      const context = `Rumor que oye ${hero.build.name}`;
      const rumour = engine.loreTable(deps.rng(), columns);
      pushValue(t, { action: 'lore', context, columns }, rumour, {
        action: 'lore',
        entries: rumour.value,
      });
    }
    revelationIfHunted(t, eye?.value ?? null);
    // Éxito o desastre: el consejo acaba solo. Si se agotó el tiempo, la mesa elige.
    const result = counsel?.value.progress.result;
    if (result === 'success' || result === 'disaster') finishCouncil(t, null, deps, true);

    // Fortuna y Mala Fortuna (Strider Mode p. 8), si la mesa las usa.
    if (t.company.useFortuneTables && v.feat && v.automatic !== 'magical') {
      const table =
        v.success && v.feat.kept === 'rune'
          ? 'fortune'
          : !v.success && v.feat.kept === 'eye'
            ? 'illFortune'
            : null;
      if (table) {
        rollFortune(
          t,
          table,
          hero.row.id,
          deps.rng(),
          { action: 'fortune', table, heroId: hero.row.id, automatic: true },
          'server',
        );
      }
    }
  });
}

/**
 * Las Virtudes del héroe en la tirada (docs/07 §7): las que valen siempre y la que haya elegido el
 * jugador, que queda gastada. La Sombra que cueste se gana antes de tirar.
 */
function rollHelp(
  t: TorContext,
  body: Body<typeof TorRollRequest>,
  hero: LoadedHero,
  sheet: engine.TorSheet,
  council: engine.TorCouncilState | null,
  inspired: boolean,
): engine.Outcome<engine.TorRollVirtueValue> {
  const { combat, journey } = t.company;
  const travelling =
    journey !== null &&
    (journey.hexes === 0 || journey.progress < journey.hexes || journey.pending !== null);
  const scene = council
    ? 'council'
    : combat && body.inCombat
      ? 'combat'
      : travelling
        ? 'journey'
        : null;
  const conditions = engine.torConditions(sheet, hero.state);
  const outcome = engine.rollVirtues({
    hero: {
      virtues: virtuesOf(hero),
      wisdom: hero.state.wisdom,
      uses: hero.state.virtueUses,
      brokenSpells: hero.state.brokenSpells,
    },
    roll: {
      kind: body.kind,
      shadowSource: body.shadowSource,
      spirit: body.spirit,
      dark: body.dark,
      weary: conditions.weary,
      miserable: conditions.miserable,
      wounded: hero.state.wounded,
    },
    chosen: body.virtue && {
      virtue: body.virtue,
      moment: {
        attack: false,
        skill: body.kind === 'skill' ? (body.skill ?? null) : null,
        scene,
        phase: t.company.phase,
        cramped: scene === 'combat' && combat !== null && combat.cramped,
        interaction: council !== null && engine.councilStage(council) === 'interaction',
      },
    },
    hope: engine.hopeUse(body.spendHope, inspired),
  });
  if (body.virtue) {
    hero.state = engine.clampTorState(sheet, {
      ...hero.state,
      virtueUses: outcome.value.uses,
      brokenSpells: outcome.value.brokenSpells,
      shadow: hero.state.shadow + (outcome.value.effect?.shadow ?? 0),
    });
    t.dirtyHeroes.add(hero);
  }
  return outcome;
}

/** Quién gana menos Fatiga que los demás en el viaje, y por qué Virtud. */
function fatigueReliefs(t: TorContext, fatigue: number, source: 'event' | 'march') {
  return t.heroes.flatMap((h) => {
    const relief = engine.journeyFatigue(
      { virtues: virtuesOf(h), armour: h.build.armour, shield: h.build.shield },
      fatigue,
      source,
    );
    return relief.virtue === null
      ? []
      : [
          {
            heroId: h.row.id,
            heroName: h.build.name,
            fatigue: relief.fatigue,
            virtue: relief.virtue,
          },
        ];
  });
}

/** El viaje que avanza una Tirada de Marcha: tiene que haberlo y la tirada ser de VIAJAR. */
function marchingJourney(t: TorContext, body: Body<typeof TorRollRequest>) {
  if (body.kind !== 'skill' || body.skill !== 'travel') {
    throw ruleViolation('La Tirada de Marcha es una tirada de VIAJAR.');
  }
  const journey = t.company.journey;
  if (!journey || journey.hexes === 0) {
    throw ruleViolation('Primero prepara el viaje: de dónde a dónde y cuántos hexágonos.');
  }
  if (journey.progress >= journey.hexes) throw ruleViolation('Este viaje ya terminó.');
  const area = engine.holdingPeril(journey.perils, journey.progress);
  if (area) {
    const left = area.left === 1 ? 'falta 1 suceso' : `faltan ${String(area.left)} sucesos`;
    throw ruleViolation(
      `La Compañía no puede salir de la Zona Peligrosa${area.name ? ` «${area.name}»` : ''}: ${left}.`,
    );
  }
  return journey;
}

/** El suceso de viaje que resuelve esta tirada: su habilidad y el héroe al que le toca. */
function pendingEvent(t: TorContext, body: Body<typeof TorRollRequest>, hero: LoadedHero) {
  const journey = t.company.journey;
  const pending = journey?.pending;
  if (!journey || !pending) throw ruleViolation('No hay ningún suceso de viaje por resolver.');
  if (body.kind !== 'skill' || body.skill !== pending.skill) {
    throw ruleViolation('El suceso de viaje se resuelve con la habilidad que pide su tarjeta.', {
      skill: pending.skill,
    });
  }
  const who = pending.targets.length > 0 ? pending.targets : pending.heroId ? [pending.heroId] : [];
  if (who.length > 0 && !who.includes(hero.row.id)) {
    const names = t.heroes.filter((h) => who.includes(h.row.id)).map((h) => h.build.name);
    throw ruleViolation(`Este suceso le toca a ${names.join(' o ')}.`);
  }
  return { journey, pending };
}

export function torTelling(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorTellingRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.tellingTable(dice.rng, body.chance);
    dice.finish();
    pushValue(
      t,
      { action: 'telling', ...body },
      outcome,
      { action: 'telling', ...outcome.value },
      dice.source,
    );
  });
}

export function torLore(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorLoreRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.loreTable(dice.rng, body.columns);
    dice.finish();
    pushValue(
      t,
      { action: 'lore', ...body },
      outcome,
      { action: 'lore', entries: outcome.value },
      dice.source,
    );
  });
}

export function torFortune(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorFortuneRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (body.heroId) heroOf(t, body.heroId);
    const dice = diceFor(deps, body.manualRolls);
    rollFortune(
      t,
      body.table,
      body.heroId ?? null,
      dice.rng,
      { action: 'fortune', ...body, automatic: false },
      dice.source,
    );
    dice.finish();
  });
}

const remembers = (hero: LoadedHero) => virtuesOf(hero).includes('memory-of-ancient-days');

export function torJourneyEvent(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorJourneyEventRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const { mode } = derived(t.company, t.heroes);
    // Con 3-4 héroes, el dado elige el papel y le toca a quien lo ocupa (p. 112).
    const roles = mode === 'company' ? journeyRolesOf(t) : null;
    let heroId: string | null = null;
    if (body.heroId) {
      heroId = heroOf(t, body.heroId).row.id;
    } else if (!roles && t.heroes.length > 0) {
      // En pareja (y en general), el objetivo del suceso alterna (Strider Mode p. 19).
      const index = (t.company.journey?.nextTargetIndex ?? 0) % t.heroes.length;
      heroId = t.heroes[index]?.row.id ?? null;
      if (t.company.journey) {
        t.company.journey = {
          ...t.company.journey,
          nextTargetIndex: (index + 1) % t.heroes.length,
        };
        t.dirtyCompany = true;
      }
    }
    // En un viaje contado, el suceso ocurre donde va la Compañía y con el terreno de ese hexágono.
    const journey = t.company.journey?.hexes ? t.company.journey : null;
    const hex = journey ? journey.progress : null;
    const here = journey
      ? engine.terrainAt(journey.terrain, journey.progress, journey.perils)
      : 'open';
    const terrain = body.terrain !== undefined ? body.terrain : here === 'open' ? null : here;
    const dice = diceFor(deps, body.manualRolls);
    // «Estudiar mapas»: +1 al dado de Proeza hasta la próxima Fase de Comunidad.
    const outcome = engine.journeyEvent(
      dice.rng,
      body.region ?? t.company.region,
      terrain,
      t.company.ponderedMaps ? 1 : 0,
      mode,
      // «Memoria de los días antiguos»: si el suceso le toca a ese Elfo, como en Tierras Fronterizas.
      roles
        ? engine.TOR_JOURNEY_ROLES.filter((role) => {
            const who = heroId && roles[role].includes(heroId) ? heroId : roles[role][0];
            return who !== undefined && remembers(heroOf(t, who));
          })
        : heroId !== null && remembers(heroOf(t, heroId)),
    );
    dice.finish();
    const role = outcome.value.role;
    const targets = roles && role ? roles[role] : [];
    if (roles) heroId = heroId && targets.includes(heroId) ? heroId : (targets[0] ?? null);
    const eventId = pushValue(
      t,
      { action: 'journeyEvent', ...body },
      outcome,
      {
        action: 'journeyEvent',
        ...outcome.value,
        heroId,
        hex,
        targets,
        reliefs: fatigueReliefs(t, outcome.value.fatigue, 'event'),
      },
      dice.source,
    );
    if (journey && hex !== null) {
      const { skill, event, skillDiceModifier } = outcome.value;
      journey.perils = engine.countPerilEvent(journey.perils, hex);
      journey.pending = skill
        ? { eventId, event, skill, dice: skillDiceModifier, heroId, targets }
        : null;
      journey.stops = [...journey.stops, { hex, event: outcome.value.event, eventId }].slice(-60);
      t.dirtyCompany = true;
    }
  });
}

export function torEye(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorEyeRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const d = derived(t.company, t.heroes);
    const delta = body.reset ? d.startingEye - d.eye : body.delta;
    const outcome = engine.changeEyeAwareness(d.eye, delta, d.threshold);
    t.company.eyeAwareness = body.reset ? null : outcome.value.to;
    t.dirtyCompany = true;
    pushValue(t, { action: 'eye', ...body }, outcome, {
      action: 'eye',
      eye: outcome.value,
      reset: body.reset,
    });
    if (!body.reset) revelationIfHunted(t, outcome.value);
  });
}

export function torRevelation(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorRevelationRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.revelationEpisode(dice.rng);
    dice.finish();
    const starting = derived({ ...t.company, eyeAwareness: null }, t.heroes).startingEye;
    t.company.eyeAwareness = null;
    t.dirtyCompany = true;
    pushValue(
      t,
      { action: 'revelation', ...body },
      outcome,
      {
        action: 'revelation',
        face: outcome.value.face,
        entry: engine.featIndex(outcome.value.face),
        eyeAfter: starting,
      },
      dice.source,
    );
  });
}

// ── Descansos y daño fuera de combate (docs/07-the-one-ring.md §5) ─────────

export function torRest(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorRestRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (t.company.combat) throw conflict('Terminen el combate antes de descansar.');
    if (t.company.fellowshipPhase) {
      throw conflict(
        'En la Fase de Comunidad los héroes ya descansan: no hace falta otro descanso.',
      );
    }
    if (t.heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    for (const heroId of Object.keys(body.fellowship)) heroOf(t, heroId);
    const d = derived(t.company, t.heroes);
    const outcome = engine.takeRest({
      kind: body.kind,
      refuge: body.refuge,
      fellowship: body.fellowship,
      heroes: t.heroes.map((h) => {
        const sheet = sheetOf(h, d.mode);
        return {
          id: h.row.id,
          name: h.build.name,
          strength: sheet.attributes.strength,
          wisdom: h.state.wisdom,
          virtues: virtuesOf(h),
          endurance: h.state.endurance,
          maxEndurance: sheet.maxEndurance,
          hope: h.state.hope,
          maxHope: sheet.maxHope,
          fatigue: h.state.fatigue,
          wounded: h.state.wounded,
        };
      }),
    });
    const spent = outcome.value.fellowship;
    if (spent > d.fellowship) {
      throw ruleViolation(
        d.fellowship === 1
          ? 'Solo queda 1 punto de Comunidad.'
          : `Solo quedan ${d.fellowship} puntos de Comunidad.`,
      );
    }
    if (spent > 0) {
      t.company.fellowship = d.fellowship - spent;
      t.dirtyCompany = true;
    }
    for (const line of outcome.value.heroes) {
      const hero = heroOf(t, line.heroId);
      hero.state = {
        ...hero.state,
        endurance: line.endurance.to,
        hope: line.hope.to,
        fatigue: line.fatigue.to,
      };
      t.dirtyHeroes.add(hero);
    }
    pushValue(t, { action: 'rest', ...body }, outcome, {
      action: 'rest',
      ...outcome.value,
      fellowshipLeft: d.fellowship - spent,
    });
  });
}

export function torHarm(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorHarmRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const hero = heroOf(t, body.heroId);
    const { mode } = derived(t.company, t.heroes);
    const virtues = virtuesOf(hero);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.sourceOfInjury(
      dice.rng,
      {
        id: hero.row.id,
        name: hero.build.name,
        virtues,
        endurance: hero.state.endurance,
        maxHope: sheetOf(hero, mode).maxHope,
        wounded: hero.state.wounded,
        injuryDays: hero.state.injuryDays,
        highDestiny: virtues.includes('high-destiny') && !hero.advancement.highDestiny,
      },
      body.source,
      body.level,
    );
    dice.finish();
    const v = outcome.value;
    if (v.virtues.includes('high-destiny')) {
      hero.advancement = { ...hero.advancement, highDestiny: true };
    }
    hero.state = engine.clampTorState(sheetOf(hero, mode), {
      ...hero.state,
      endurance: v.endurance.to,
      wounded: v.wounded,
      injuryDays: v.injuryDays,
    });
    t.dirtyHeroes.add(hero);
    pushValue(t, { action: 'harm', ...body }, outcome, { action: 'harm', ...v }, dice.source);
  });
}

// ── Combate (docs/07-the-one-ring.md §Combate) ─────────────────────────────
//
// El combate en curso vive en `system_state.combat`; el motor recibe a los héroes ya calculados y
// devuelve el combate nuevo, los cambios de Aguante/Esperanza/Sombra/Heridas y un resultado por
// tirada. Cada resultado es un evento `systemRoll` firmado.

function combatHeroes(t: TorContext): engine.TorCombatHero[] {
  const { mode } = derived(t.company, t.heroes);
  return t.heroes.map((h) =>
    engine.torCombatHero(h.row.id, h.build, sheetOf(h, mode), h.state, h.advancement),
  );
}

function combatOf(t: TorContext): engine.TorCombatState {
  if (!t.company.combat) throw conflict('No hay ningún combate en curso: empieza uno primero.');
  return t.company.combat;
}

/** Guarda el combate y lo que les ha pasado a los héroes. */
function applyCombat(
  t: TorContext,
  combat: engine.TorCombatState | null,
  vitals: Record<string, engine.TorVitalsPatch>,
): void {
  t.company.combat = combat;
  t.dirtyCompany = true;
  const { mode } = derived(t.company, t.heroes);
  for (const [heroId, patch] of Object.entries(vitals)) {
    const hero = heroOf(t, heroId);
    const { highDestiny, ...vital } = patch;
    if (highDestiny) hero.advancement = { ...hero.advancement, highDestiny };
    hero.state = engine.clampTorState(sheetOf(hero, mode), { ...hero.state, ...vital });
    t.dirtyHeroes.add(hero);
  }
}

const FOE_TURN_ACTION = {
  attack: 'combatFoeAttack',
  fell: 'combatFell',
  round: 'combatRound',
} as const;

/** Turno de los adversarios: cada resultado del motor, a su acción del registro. */
function foeTurnValue(value: engine.TorFoeTurnValue): z.input<typeof SystemRollValue> {
  const { type, ...rest } = value;
  return { action: FOE_TURN_ACTION[type], ...rest } as z.input<typeof SystemRollValue>;
}

function pushFoeTurn(
  t: TorContext,
  input: Record<string, unknown>,
  results: readonly engine.Outcome<engine.TorFoeTurnValue>[],
): void {
  for (const outcome of results) {
    const value = foeTurnValue(outcome.value);
    pushValue(t, { ...input, action: value.action }, outcome, value);
  }
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** Pone las estadísticas de los adversarios propios guardados y guarda los que se quieran repetir. */
function ownFoes(
  t: TorContext,
  foes: Body<typeof TorCombatStartRequest>['foes'],
): engine.TorFoeSpec[] {
  return foes.map(({ saved, keep, ...foe }) => {
    if (saved !== undefined) {
      const found = t.company.ownFoes.find((o) => sameName(o.name, saved));
      if (!found)
        throw ruleViolation(`No hay ningún adversario guardado con el nombre «${saved}».`);
      return { ...foe, adversary: undefined, stats: found.stats, name: foe.name || found.name };
    }
    if (keep && foe.stats) {
      const name = foe.name?.trim();
      if (!name) throw ruleViolation('Ponle nombre al adversario para guardarlo.');
      const others = t.company.ownFoes.filter((o) => !sameName(o.name, name));
      if (others.length >= TOR_MAX_OWN_FOES) {
        throw ruleViolation(
          `Ya hay ${TOR_MAX_OWN_FOES} adversarios guardados: borren alguno antes de guardar otro.`,
        );
      }
      t.company.ownFoes = [...others, { name, stats: foe.stats }];
      t.dirtyCompany = true;
    }
    return foe;
  });
}

/** De un combate del libro reducido a una mesa pequeña (D35): lo que se quitó y los jefes enteros. */
export interface BookedCombat {
  adjusted: Omit<engine.TorCombatAdjustment, 'weakened'>;
  /** Estadísticas del libro de cada grupo debilitado, por su posición en `foes`. */
  booked: (engine.TorFoeStats | undefined)[];
}

export function torCombatStart(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatStartRequest>,
  book?: BookedCombat,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const fight = t.company.combat;
    if (fight && !body.join) {
      throw conflict('Ya hay un combate en curso: termínalo antes de empezar otro.');
    }
    if (t.company.council) throw conflict('Terminen el consejo antes del combate.');
    if (t.heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    for (const heroId of Object.keys(body.stances)) heroOf(t, heroId);
    const input = {
      ...body,
      foes: ownFoes(t, body.foes).map((foe, i) => ({ ...foe, booked: book?.booked[i] })),
      adjusted: book?.adjusted,
    };
    const result = fight
      ? engine.joinCombat(fight, combatHeroes(t), input)
      : engine.startCombat(combatHeroes(t), input);
    applyCombat(t, result.combat, result.vitals);
    for (const outcome of result.results) {
      pushValue(t, { action: 'combatStart', ...body }, outcome, {
        action: 'combatStart',
        description: fight ? (body.description ?? '') : result.combat.description,
        ...outcome.value,
        ...(book && {
          adjusted: {
            heroes: book.adjusted.heroes,
            table: book.adjusted.table,
            missing: countFoes(book.adjusted.missing),
          },
        }),
      });
    }
  });
}

/** Quita el ajuste a una mesa pequeña (D35), aunque el combate ya haya empezado. */
export function torCombatUnadjust(deps: PlayDeps, actor: Actor, adventureId: string) {
  return torPlay(deps, actor, adventureId, (t) => {
    const combat = combatOf(t);
    const result = engine.undoAdjustment(combat, combatHeroes(t));
    // Para el registro: quienes llegan o, si solo se había debilitado al jefe, el jefe entero.
    const { missing = [], weakened = [] } = combat.adjusted ?? {};
    const foes =
      missing.length > 0
        ? missing
        : weakened.map(({ foeId, stats }) => ({
            name: combat.foes.find((f) => f.id === foeId)?.name ?? '',
            stats,
            count: 1,
          }));
    applyCombat(t, result.combat, result.vitals);
    for (const outcome of result.results) {
      const input = TorCombatStartRequest.omit({ foes: true }).parse({ join: true });
      pushValue(t, { action: 'combatStart', ...input, foes }, outcome, {
        action: 'combatStart',
        description: '',
        ...outcome.value,
      });
    }
  });
}

/** Cuántos héroes hay para un combate del libro: al menos uno. */
export async function torHeroCount(db: Executor, campaignId: string): Promise<number> {
  return Math.max(1, (await loadHeroes(db, campaignId)).length);
}

export function torCombatStance(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatStanceRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const combat = combatOf(t);
    const heroes = combatHeroes(t);
    for (const heroId of Object.keys(body.stances)) heroOf(t, heroId);
    const { mode } = derived(t.company, t.heroes);
    const before = new Map(combat.heroes.map((s) => [s.heroId, s.stance]));
    const next = engine.setStances(combat, heroes, body.stances, {
      strider: mode !== 'company',
      force: body.force,
    });
    const changes = next.heroes.flatMap((s) => {
      const from = before.get(s.heroId) ?? 'open';
      return from === s.stance
        ? []
        : [{ heroId: s.heroId, heroName: heroOf(t, s.heroId).build.name, from, to: s.stance }];
    });
    applyCombat(t, next, {});
    pushValue(
      t,
      { action: 'combatStance', ...body },
      { rolls: [], trace: [] },
      { action: 'combatStance', round: next.round, changes },
    );
  });
}

export function torCombatAttack(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatAttackRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const combat = combatOf(t);
    heroOf(t, body.heroId);
    const dice = diceFor(deps, body.manualRolls);
    const result = engine.heroAttack(dice.rng, combat, combatHeroes(t), {
      heroId: body.heroId,
      foeId: body.foeId,
      weapon: body.weapon,
      twoHanded: body.twoHanded,
      hope: engine.hopeUse(body.spendHope, body.inspired),
      modifierDice: body.modifierDice,
      favoured: body.favoured,
      illFavoured: body.illFavoured,
      virtue: body.virtue,
      specials: body.specials,
      escape: body.escape,
      volley: body.volley,
    });
    dice.finish();
    applyCombat(t, result.combat, result.vitals);
    for (const outcome of result.results) {
      pushValue(
        t,
        { action: 'combatAttack', ...body },
        outcome,
        { action: 'combatAttack', ...outcome.value },
        dice.source,
      );
    }
  });
}

export function torCombatFoes(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatFoesRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const combat = combatOf(t);
    const heroes = combatHeroes(t);
    if (body.heroId) heroOf(t, body.heroId);
    const single =
      body.foeId !== undefined &&
      (body.heroId !== undefined ||
        body.attack !== undefined ||
        body.volley ||
        body.modifierDice !== 0);
    if (single) {
      const foeId = body.foeId ?? '';
      const target = body.heroId ?? combat.foes.find((f) => f.id === foeId)?.engagedWith ?? null;
      const result = engine.foeAttack(deps.rng(), combat, heroes, {
        foeId,
        heroId: body.heroId,
        attack: body.attack,
        modifierDice: body.modifierDice,
        volley: body.volley,
        knockback: target !== null && body.knockback.includes(target),
        protectionHope: target !== null && body.protectionHope.includes(target),
      });
      applyCombat(t, result.combat, result.vitals);
      for (const outcome of result.results) {
        pushValue(t, { action: 'combatFoeAttack', ...body }, outcome, {
          action: 'combatFoeAttack',
          ...outcome.value,
        });
      }
      if (body.advance === true) {
        const round = engine.nextRound(deps.rng(), result.combat, heroes);
        applyCombat(t, round.combat, round.vitals);
        pushFoeTurn(t, body, round.results);
      }
      return;
    }
    const result = engine.foesAct(deps.rng(), combat, heroes, {
      foeId: body.foeId,
      knockback: body.knockback,
      protectionHope: body.protectionHope,
      advance: body.advance,
    });
    applyCombat(t, result.combat, result.vitals);
    pushFoeTurn(t, body, result.results);
  });
}

export function torCombatTask(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatTaskRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const combat = combatOf(t);
    heroOf(t, body.heroId);
    if (body.targetHeroId) heroOf(t, body.targetHeroId);
    const dice = diceFor(deps, body.manualRolls);
    const result = engine.combatTask(dice.rng, combat, combatHeroes(t), {
      heroId: body.heroId,
      task: body.task,
      skill: body.skill,
      targetHeroId: body.targetHeroId,
      foeId: body.foeId,
      hope: engine.hopeUse(body.spendHope, body.inspired),
      modifierDice: body.modifierDice,
      favoured: body.favoured,
      illFavoured: body.illFavoured,
      virtue: body.virtue,
      secondary: body.secondary,
    });
    dice.finish();
    applyCombat(t, result.combat, result.vitals);
    for (const outcome of result.results) {
      pushValue(
        t,
        { action: 'combatTask', ...body },
        outcome,
        { action: 'combatTask', ...outcome.value },
        dice.source,
      );
    }
  });
}

export function torCombatRound(deps: PlayDeps, actor: Actor, adventureId: string) {
  return torPlay(deps, actor, adventureId, (t) => {
    const result = engine.nextRound(deps.rng(), combatOf(t), combatHeroes(t));
    applyCombat(t, result.combat, result.vitals);
    // El registro guarda la entrada tal como la lee el contrato (con sus valores por defecto).
    pushFoeTurn(t, TorCombatFoesRequest.parse({}), result.results);
  });
}

export function torCombatEnd(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatEndRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const result = engine.endCombat(combatOf(t), combatHeroes(t), body.outcome);
    applyCombat(t, null, result.vitals);
    for (const outcome of result.results) {
      pushValue(t, { action: 'combatEnd', ...body }, outcome, {
        action: 'combatEnd',
        ...outcome.value,
      });
    }
  });
}

// ── Experiencia y Fase de Comunidad (docs/07-the-one-ring.md §Experiencia) ─
//
// Los hitos dan puntos durante la aventura; la Fase de Comunidad (en `system_state.fellowshipPhase`)
// recupera a los héroes, quita Sombra, gasta los puntos y hace las empresas. Cada paso es un evento
// `systemRoll` sin dados.

export function torMilestone(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorMilestoneRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const heroes = body.heroIds ? [...new Set(body.heroIds)].map((id) => heroOf(t, id)) : t.heroes;
    if (heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    const outcome = engine.awardMilestone(
      body.milestone,
      heroes.map((h) => ({
        id: h.row.id,
        name: h.build.name,
        skillPoints: h.state.skillPoints,
        adventurePoints: h.state.adventurePoints,
      })),
    );
    for (const line of outcome.value.heroes) {
      const hero = heroOf(t, line.heroId);
      hero.state = {
        ...hero.state,
        skillPoints: line.skillPoints.to,
        adventurePoints: line.adventurePoints.to,
      };
      t.dirtyHeroes.add(hero);
    }
    pushValue(t, { action: 'milestone', ...body }, outcome, {
      action: 'milestone',
      ...outcome.value,
      sourceEventId: body.sourceEventId ?? null,
    });
  });
}

function phaseOf(t: TorContext) {
  const phase = t.company.fellowshipPhase;
  if (!phase) throw conflict('No hay ninguna Fase de Comunidad en curso: empieza una primero.');
  return phase;
}

export function torFellowshipStart(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorFellowshipStartRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (t.company.combat) throw conflict('Terminen el combate antes de la Fase de Comunidad.');
    if (t.company.council) throw conflict('Terminen el consejo antes de la Fase de Comunidad.');
    if (t.company.fellowshipPhase) throw conflict('Ya hay una Fase de Comunidad en curso.');
    if (t.heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    const { mode } = derived(t.company, t.heroes);
    const outcome = engine.startFellowshipPhase({
      yule: body.yule,
      days: body.days,
      heroes: t.heroes.map((h) => {
        const sheet = sheetOf(h, mode);
        return {
          id: h.row.id,
          name: h.build.name,
          culture: h.build.culture,
          strength: sheet.attributes.strength,
          heart: sheet.attributes.heart,
          wits: sheet.attributes.wits,
          virtues: engine.virtueIds(h.build, h.advancement),
          endurance: h.state.endurance,
          maxEndurance: sheet.maxEndurance,
          hope: h.state.hope,
          maxHope: sheet.maxHope,
          fatigue: h.state.fatigue,
          wounded: h.state.wounded,
          injuryDays: h.state.injuryDays,
          skillPoints: h.state.skillPoints,
          age: h.build.age ?? null,
        };
      }),
    });
    for (const line of outcome.value.heroes) {
      const hero = heroOf(t, line.heroId);
      hero.state = {
        ...hero.state,
        hope: line.hope.to,
        endurance: line.endurance.to,
        fatigue: line.fatigue.to,
        wounded: line.wounded,
        injuryDays: line.injuryDays === null ? null : Math.min(30, line.injuryDays),
        skillPoints: line.skillPoints.to,
      };
      refreshUses(hero, 'fellowship');
      if (line.age) hero.build = { ...hero.build, age: Math.min(500, line.age.to) };
      t.dirtyHeroes.add(hero);
    }
    const haven = body.haven?.trim() || t.company.safeHaven;
    t.company = {
      ...t.company,
      phase: 'fellowship',
      safeHaven: haven,
      // La Comunidad se recupera entera; lo que daban las empresas de la Fase anterior se acaba.
      fellowship: null,
      strengthened: false,
      ponderedMaps: false,
      fellowshipPhase: {
        yule: outcome.value.yule,
        days: outcome.value.days,
        shadowDone: false,
        raised: {},
        undertakings: [],
      },
    };
    t.dirtyCompany = true;
    pushValue(t, { action: 'fellowshipStart', ...body }, outcome, {
      action: 'fellowshipStart',
      ...outcome.value,
      haven,
      fellowship: derived(t.company, t.heroes).fellowshipMax,
    });
  });
}

export function torFellowshipShadow(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorFellowshipShadowRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const phase = phaseOf(t);
    if (phase.shadowDone) throw conflict('La recuperación espiritual ya se hizo en esta Fase.');
    const outcome = engine.spiritualRecovery(
      body.amount,
      t.heroes.map((h) => ({
        id: h.row.id,
        name: h.build.name,
        culture: h.build.culture,
        shadow: h.state.shadow,
      })),
    );
    for (const line of outcome.value.heroes) {
      const hero = heroOf(t, line.heroId);
      hero.state = { ...hero.state, shadow: line.shadow.to };
      t.dirtyHeroes.add(hero);
    }
    phase.shadowDone = true;
    t.dirtyCompany = true;
    pushValue(t, { action: 'fellowshipShadow', ...body }, outcome, {
      action: 'fellowshipShadow',
      ...outcome.value,
    });
  });
}

export function torAdvance(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorAdvanceRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const phase = phaseOf(t);
    const hero = heroOf(t, body.heroId);
    const { mode } = derived(t.company, t.heroes);
    const before = sheetOf(hero, mode);
    const outcome = engine.advanceHero(
      {
        id: hero.row.id,
        build: hero.build,
        sheet: before,
        state: hero.state,
        advancement: hero.advancement,
        raised: phase.raised[hero.row.id] ?? engine.NOTHING_RAISED,
      },
      body,
    );
    const result = outcome.value;
    hero.advancement = TorAdvancement.parse(result.advancement);
    const after = sheetOf(hero, mode);
    // Lo que estaba lleno sigue lleno si una Virtud sube el máximo (Aguante, Esperanza).
    const state = { ...result.state };
    if (hero.state.endurance >= before.maxEndurance) state.endurance = after.maxEndurance;
    if (hero.state.hope >= before.maxHope) state.hope = after.maxHope;
    hero.state = engine.clampTorState(after, state);
    t.dirtyHeroes.add(hero);
    phase.raised = {
      ...phase.raised,
      [hero.row.id]: {
        skills: [...result.raised.skills],
        proficiencies: [...result.raised.proficiencies],
        trait: result.raised.trait,
      },
    };
    t.dirtyCompany = true;
    const { wisdom } = result.value;
    pushValue(t, { action: 'advance', ...body }, outcome, {
      action: 'advance',
      ...result.value,
      wisdom: wisdom && {
        ...wisdom,
        virtue: { ...wisdom.virtue, mastery: wisdom.virtue.mastery && [...wisdom.virtue.mastery] },
      },
    });
  });
}

export function torUndertaking(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorUndertakingRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const phase = phaseOf(t);
    const hero = body.heroId ? heroOf(t, body.heroId) : null;
    const { mode } = derived(t.company, t.heroes);
    const pick = { undertaking: body.undertaking, heroId: hero?.row.id ?? null, free: body.free };
    const outcome = engine.undertake(
      {
        yule: phase.yule,
        picks: phase.undertakings,
        callings: t.heroes.map((h) => h.build.calling),
      },
      pick,
      hero
        ? {
            id: hero.row.id,
            build: hero.build,
            sheet: sheetOf(hero, mode),
            state: hero.state,
            advancement: hero.advancement,
          }
        : null,
      body,
    );
    const result = outcome.value;
    if (hero && (result.state || result.advancement)) {
      if (result.advancement) hero.advancement = TorAdvancement.parse(result.advancement);
      hero.state = engine.clampTorState(sheetOf(hero, mode), result.state ?? hero.state);
      t.dirtyHeroes.add(hero);
    }
    // Lo que cambia en la Compañía.
    const v = result.value;
    if (v.patron) t.company.patron = v.patron;
    if (v.song) {
      if (t.company.songs.length >= 30) throw conflict('La Compañía ya tiene 30 canciones.');
      t.company.songs = [...t.company.songs, { ...v.song, used: false }];
    }
    if (v.undertaking === 'strengthen-fellowship') {
      t.company.strengthened = true;
      t.company.fellowship = null;
    }
    if (v.undertaking === 'ponder-maps') t.company.ponderedMaps = true;
    phase.undertakings = [...phase.undertakings, pick];
    t.dirtyCompany = true;
    pushValue(t, { action: 'undertaking', ...body }, outcome, { action: 'undertaking', ...v });
    if (v.undertaking === 'gather-rumours') {
      // Reunir rumores: la Tabla del Saber da una pista sobre lo que se avecina.
      const lore = engine.loreTable(deps.rng(), [...engine.LORE_COLUMNS]);
      pushValue(t, { action: 'lore', columns: [...engine.LORE_COLUMNS], automatic: true }, lore, {
        action: 'lore',
        entries: lore.value,
      });
    }
  });
}

export function torFellowshipEnd(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorFellowshipEndRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (!t.company.fellowshipPhase && t.company.phase !== 'fellowship') {
      throw conflict('No hay ninguna Fase de Comunidad en curso.');
    }
    const starting = derived({ ...t.company, eyeAwareness: null }, t.heroes).startingEye;
    const outcome = engine.endFellowshipPhase(starting);
    t.company = {
      ...t.company,
      phase: 'adventuring',
      eyeAwareness: null,
      fellowshipPhase: null,
      songs: t.company.songs.map((song) => ({ ...song, used: false })),
    };
    t.dirtyCompany = true;
    pushValue(t, { action: 'fellowshipEnd', ...body }, outcome, {
      action: 'fellowshipEnd',
      eyeAfter: outcome.value.eyeAfter,
      songs: t.company.songs.length,
    });
  });
}

// ── Consejos (docs/07-the-one-ring.md §Consejos) ───────────────────────────
//
// El consejo en curso vive en `system_state.council`. Cada tirada es una tirada de habilidad normal
// (`torRoll` con `council: true`); aquí se empieza y se termina.

/** El consejo de una tirada `council: true`: tiene que haberlo y la tirada ser de habilidad. */
function councilOf(t: TorContext, body: Body<typeof TorRollRequest>) {
  const council = t.company.council;
  if (!council) throw conflict('No hay ningún consejo en curso: empiecen uno primero.');
  if (body.kind !== 'skill' || body.inCombat || body.march) {
    throw ruleViolation('Las tiradas del consejo son tiradas de habilidad fuera de combate.');
  }
  if (engine.councilTimeUp(council)) {
    throw conflict('Se acabó el tiempo del consejo: elijan cómo termina.');
  }
  return council;
}

/** Cierra el consejo; con pesar, la Tabla del Saber inspira el precio. */
function finishCouncil(
  t: TorContext,
  choice: 'failure' | 'woe' | null,
  deps: PlayDeps,
  automatic = false,
): void {
  const council = t.company.council;
  if (!council) throw conflict('No hay ningún consejo en curso.');
  const outcome = engine.endCouncil(council, choice);
  t.company.council = null;
  t.dirtyCompany = true;
  pushValue(t, { action: 'councilEnd', ...(choice ? { choice } : {}), automatic }, outcome, {
    action: 'councilEnd',
    ...outcome.value,
  });
  if (outcome.value.outcome === 'woe') {
    const lore = engine.loreTable(deps.rng(), [...engine.LORE_COLUMNS]);
    pushValue(t, { action: 'lore', columns: [...engine.LORE_COLUMNS], automatic: true }, lore, {
      action: 'lore',
      entries: lore.value,
    });
  }
}

export function torCouncilStart(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCouncilStartRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (t.company.combat) throw conflict('Terminen el combate antes del consejo.');
    if (t.company.council) throw conflict('Ya hay un consejo en curso.');
    if (t.company.fellowshipPhase || t.company.phase === 'fellowship') {
      throw conflict('Los consejos se celebran en la Fase de Aventuras.');
    }
    if (t.heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.startCouncil(dice.rng, {
      goal: body.goal,
      audience: body.audience,
      resistance: body.resistance,
      attitude: body.attitude,
    });
    dice.finish();
    const v = outcome.value;
    for (const hero of t.heroes) if (refreshUses(hero, 'council')) t.dirtyHeroes.add(hero);
    t.company.council = v.council;
    t.dirtyCompany = true;
    const telling = (r: engine.TellingResult | null) =>
      r && { face: r.face, answer: r.answer, extreme: r.extreme };
    pushValue(
      t,
      { action: 'councilStart', ...body },
      outcome,
      {
        action: 'councilStart',
        goal: v.council.goal,
        audience: v.council.audience,
        resistance: v.council.resistance,
        attitude: v.council.attitude,
        resistanceTelling: telling(v.resistanceTelling),
        attitudeTelling: telling(v.attitudeTelling),
      },
      dice.source,
    );
  });
}

export function torCouncilEnd(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCouncilEndRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    finishCouncil(t, body.choice ?? null, deps);
  });
}

// ── Sombra y locura (docs/07-the-one-ring.md §Locura) ──────────────────────

function shadowHero(t: TorContext, hero: LoadedHero): engine.TorShadowHero {
  const { mode } = derived(t.company, t.heroes);
  return {
    name: hero.build.name,
    calling: hero.build.calling,
    flaws: hero.state.flaws,
    shadow: hero.state.shadow,
    shadowScars: hero.state.shadowScars,
    maxHope: sheetOf(hero, mode).maxHope,
  };
}

/** Ataque de locura: quita la Sombra y añade el siguiente Defecto del Sendero. */
export function torMadness(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorMadnessRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    // El ataque se juega en la Fase de Aventuras; quien la termina al borde deja la Compañía (p. 139).
    if (t.company.fellowshipPhase)
      throw conflict(
        `En la Fase de Comunidad ya no hay ataque de locura: ${heroOf(t, body.heroId).build.name} terminó la Fase de Aventuras al borde y deja la Compañía.`,
      );
    const hero = heroOf(t, body.heroId);
    const outcome = engine.boutOfMadness(shadowHero(t, hero), body.source ?? null);
    const v = outcome.value;
    if (hero.state.flaws.length >= 8) throw conflict(`${hero.build.name} ya tiene 8 Defectos.`);
    hero.state = { ...hero.state, shadow: 0, flaws: [...hero.state.flaws, v.flaw] };
    t.dirtyHeroes.add(hero);
    pushValue(t, { action: 'madness', ...body }, outcome, {
      action: 'madness',
      heroId: hero.row.id,
      heroName: hero.build.name,
      ...v,
    });
    focusShadowFor(t, hero, 'madness', { automatic: true });
  });
}

/** Otro daño serio a un héroe (p. 55): quienes lo tienen como Foco ganan 1 de Sombra. */
export function torFocusHarm(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorFocusHarmRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const hero = heroOf(t, body.heroId);
    const { mode } = derived(t.company, t.heroes);
    if (!engine.TOR_MODE_RULES[mode].fellowshipFocus) {
      throw conflict('Un héroe en solitario no tiene Foco de Comunidad.');
    }
    if (!focusShadowFor(t, hero, 'harm', { automatic: false, note: body.note })) {
      throw conflict(`Nadie tiene a ${hero.build.name} como Foco de Comunidad.`);
    }
  });
}

/** Endurecer la voluntad: toda la Sombra se cambia por una cicatriz. */
export function torHardenWill(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorHardenWillRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const hero = heroOf(t, body.heroId);
    const outcome = engine.hardenWill(shadowHero(t, hero));
    hero.state = { ...hero.state, shadow: 0, shadowScars: outcome.value.scars };
    t.dirtyHeroes.add(hero);
    pushValue(t, { action: 'hardenWill', ...body }, outcome, {
      action: 'hardenWill',
      heroId: hero.row.id,
      heroName: hero.build.name,
      ...outcome.value,
    });
  });
}

// ── Misiones de Mecenas (docs/07-the-one-ring.md §Misiones) ───────────────

/** El Mecenas da una misión: la elegida, la del dado o la siguiente que no cumplieron. */
export function torQuestStart(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorQuestStartRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (t.company.combat) throw conflict('Terminen el combate antes de pedir una misión.');
    if (t.company.quest) {
      throw conflict('Ya hay una misión en curso: cúmplanla o abandónenla antes de pedir otra.');
    }
    const patron = body.patron ?? t.company.patron;
    if (!patron) throw ruleViolation('La Compañía aún no tiene Mecenas: elijan uno.');
    const done = t.company.questsDone.filter((q) => q.patron === patron).map((q) => q.number);
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.patronQuest(dice.rng, patron, body.how, { number: body.number, done });
    dice.finish();
    // Sin Mecenas, el que da la misión pasa a serlo (y suma su bono de Comunidad).
    const adopted = t.company.patron === null;
    if (adopted) t.company.patron = patron;
    t.company.quest = { patron, number: outcome.value.number, notes: '' };
    t.dirtyCompany = true;
    pushValue(
      t,
      { action: 'questStart', ...body },
      outcome,
      { action: 'questStart', ...outcome.value, adopted },
      dice.source,
    );
  });
}

/** Termina la misión en curso: cumplida (queda apuntada) o abandonada. */
export function torQuestEnd(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorQuestEndRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    const quest = t.company.quest;
    if (!quest) throw conflict('No hay ninguna misión en curso.');
    const outcome = engine.endQuest(quest, body.outcome);
    t.company.quest = null;
    if (body.outcome === 'completed') {
      t.company.questsDone = [
        ...t.company.questsDone.filter(
          (q) => q.patron !== quest.patron || q.number !== quest.number,
        ),
        { patron: quest.patron, number: quest.number },
      ].slice(-60);
    }
    t.dirtyCompany = true;
    pushValue(t, { action: 'questEnd', ...body }, outcome, {
      action: 'questEnd',
      ...outcome.value,
    });
  });
}
