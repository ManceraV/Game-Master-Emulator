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
  type SystemRollValue,
  type TorCombatAttackRequest,
  type TorCombatEndRequest,
  TorCombatFoesRequest,
  type TorCombatStanceRequest,
  type TorCombatStartRequest,
  type TorCombatTaskRequest,
  type TorCompany,
  TorCompanyState,
  type TorEyeRequest,
  type TorFortuneRequest,
  type TorHero,
  TorHeroBuild,
  TorHeroState,
  type TorJourneyEventRequest,
  type TorLoreRequest,
  type TorMarch,
  type TorPlayResponse,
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
import { updateJourney } from './journey.ts';

type Body<T extends z.ZodType> = z.output<T>;
type HeroRow = typeof playerCharacters.$inferSelect;
type CompanyState = z.output<typeof TorCompanyState>;
type Build = z.output<typeof TorHeroBuild>;
type State = engine.TorHeroState;

interface LoadedHero {
  row: HeroRow;
  build: Build;
  state: State;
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
  const sheet = row.sheet as { build?: unknown; state?: unknown };
  const build = TorHeroBuild.parse(sheet.build);
  const fresh = engine.initialTorState(engine.computeTorSheet(build));
  const stored = TorHeroState.partial().safeParse(sheet.state ?? {});
  const state = { ...fresh, ...(stored.success ? stripUndefined(stored.data) : {}) };
  return { row, build, state };
}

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
  const fellowshipMax = engine.fellowshipScore(
    heroes.length > 0 ? heroes.map((h) => h.build.culture) : [],
    state.patron,
  );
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
  const sheet = engine.computeTorSheet(hero.build, mode);
  return {
    id: hero.row.id,
    campaignId: hero.row.campaignId,
    name: hero.row.name,
    playerName: hero.row.playerName,
    sortOrder: hero.row.sortOrder,
    build: hero.build,
    sheet,
    state: hero.state,
    conditions: engine.torConditions(sheet, hero.state),
    problems: engine.validateTorBuild(hero.build, mode),
  };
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
    combat: state.combat,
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
      concept: `${hero.build.culture} · ${hero.build.calling}`,
      sheet: { build: hero.build, state: hero.state },
    })
    .where(eq(playerCharacters.id, hero.row.id));
}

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
    const { journey, ...rest } = body;
    const next: CompanyState = { ...state, ...stripUndefined(rest) };
    if (journey !== undefined) {
      next.journey = journey === null ? null : updateJourney(state.journey, journey);
    }
    if (body.phase === 'fellowship' && state.phase !== 'fellowship') {
      // Fase de Comunidad: la Comunidad se recupera entera.
      next.fellowship = null;
    }
    if (body.phase === 'adventuring' && state.phase === 'fellowship') {
      // Nueva Fase de Aventuras: el Ojo vuelve a su valor inicial (Strider Mode p. 13).
      next.eyeAwareness = null;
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
    if (heroes.length >= engine.MAX_COMPANY_HEROES) {
      throw conflict(`La Compañía ya tiene ${engine.MAX_COMPANY_HEROES} héroes.`);
    }
    const mode = engine.torModeFor(heroes.length + 1);
    const problems = engine.validateTorBuild(body.build, mode);
    if (problems.length > 0) failBuild(problems);
    const sheet = engine.computeTorSheet(body.build, mode);
    await tx.insert(playerCharacters).values({
      campaignId: campaign.id,
      name: body.build.name,
      concept: `${body.build.culture} · ${body.build.calling}`,
      playerName: body.playerName,
      sortOrder: heroes.length,
      sheet: { build: body.build, state: engine.initialTorState(sheet) },
    });
    return companyDto(campaign, companyState(campaign), await loadHeroes(tx, campaign.id));
  });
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
      const problems = engine.validateTorBuild(body.build, mode);
      if (problems.length > 0) failBuild(problems);
      hero.build = body.build;
    }
    if (body.state) {
      const focus = body.state.fellowshipFocus;
      if (focus && (focus === hero.row.id || !heroes.some((h) => h.row.id === focus))) {
        throw ruleViolation('El Foco de Comunidad debe ser otro héroe de la Compañía.');
      }
      hero.state = { ...hero.state, ...stripUndefined(body.state) };
    }
    hero.state = engine.clampTorState(engine.computeTorSheet(hero.build, mode), hero.state);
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
    return companyDto(campaign, companyState(campaign), await loadHeroes(tx, campaign.id));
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
    run(t);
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
  state: State,
  build: Build,
): RollPlan {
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
      const closeFitting =
        build.reward === 'close-fitting' &&
        ((build.rewardTarget === 'armour' && build.armour !== null) ||
          (build.rewardTarget === 'helm' && build.helm));
      return {
        baseDice: sheet.protection,
        tn: body.injury - (closeFitting ? 2 : 0),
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
    const sheet = engine.computeTorSheet(hero.build, d.mode);
    const conditions = engine.torConditions(sheet, hero.state);
    const plan = planRoll(body, sheet, hero.state, hero.build);
    const journey = body.march ? marchingJourney(t, body) : null;
    const inspired =
      body.inspired || ((body.journey || body.march) && sheet.strider && body.kind === 'skill');
    if (body.spendHope) {
      if (hero.state.hope < 1)
        throw ruleViolation(`${hero.build.name} no tiene Esperanza que gastar.`);
      hero.state.hope -= 1;
      t.dirtyHeroes.add(hero);
    }
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.rollTor(dice.rng, {
      baseDice: plan.baseDice,
      modifierDice: body.modifierDice,
      hope: body.spendHope ? (inspired ? 'inspired' : 'hope') : 'none',
      tn: body.tn ?? plan.tn,
      favoured: body.favoured || plan.favoured,
      illFavoured: body.illFavoured || conditions.illFavouredAll,
      weary: conditions.weary,
      miserable: conditions.miserable,
      magical: body.magical,
    });
    dice.finish();
    const v = outcome.value;

    let shadowGained: number | null = null;
    if (body.kind === 'shadow' && body.shadowPoints !== undefined) {
      shadowGained = v.success ? Math.max(0, body.shadowPoints - (1 + v.icons)) : body.shadowPoints;
      hero.state.shadow += shadowGained;
      hero.state = engine.clampTorState(sheet, hero.state);
      t.dirtyHeroes.add(hero);
    }
    // El Ojo vigila (Strider Mode p. 13): +1 por un Ojo fuera de combate, + la Sombra ganada.
    const counts = !body.inCombat && t.company.phase === 'adventuring';
    const eyeDelta = counts ? (v.feat?.kept === 'eye' ? 1 : 0) + (shadowGained ?? 0) : 0;
    const eye = moveEye(t, eyeDelta);

    // Tirada de Marcha: la Compañía avanza hasta el próximo suceso o llega (p. 110-111).
    let march: z.input<typeof TorMarch> | null = null;
    if (journey) {
      const step = engine.marchStep(journey, v);
      journey.progress = step.to;
      journey.days = Math.min(365, journey.days + step.days);
      t.dirtyCompany = true;
      march = { ...step, hexes: journey.hexes, totalDays: journey.days };
    }

    pushValue(
      t,
      { action: 'roll', ...body },
      { rolls: outcome.rolls, trace: [...outcome.trace, ...(eye?.trace ?? [])] },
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
        hopeSpent: body.spendHope ? 1 : 0,
        favoured: v.feat?.mode ?? 'normal',
        weary: conditions.weary,
        miserable: conditions.miserable,
        shadowGained,
        eye: eye?.value ?? null,
        march,
      },
      dice.source,
    );
    revelationIfHunted(t, eye?.value ?? null);

    // Fortuna y Mala Fortuna (Strider Mode p. 8), si la mesa las usa.
    if (t.company.useFortuneTables && v.feat && !body.magical) {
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
  return journey;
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

export function torJourneyEvent(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorJourneyEventRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    let heroId: string | null = null;
    if (body.heroId) {
      heroId = heroOf(t, body.heroId).row.id;
    } else if (t.heroes.length > 0) {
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
    const here = journey ? engine.terrainAt(journey.terrain, journey.progress) : 'open';
    const terrain = body.terrain !== undefined ? body.terrain : here === 'open' ? null : here;
    const dice = diceFor(deps, body.manualRolls);
    const outcome = engine.journeyEvent(dice.rng, body.region ?? t.company.region, terrain);
    dice.finish();
    const eventId = pushValue(
      t,
      { action: 'journeyEvent', ...body },
      outcome,
      { action: 'journeyEvent', ...outcome.value, heroId, hex },
      dice.source,
    );
    if (journey && hex !== null) {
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

// ── Combate (docs/07-the-one-ring.md §Combate) ─────────────────────────────
//
// El combate en curso vive en `system_state.combat`; el motor recibe a los héroes ya calculados y
// devuelve el combate nuevo, los cambios de Aguante/Esperanza/Sombra/Heridas y un resultado por
// tirada. Cada resultado es un evento `systemRoll` firmado.

function combatHeroes(t: TorContext): engine.TorCombatHero[] {
  const { mode } = derived(t.company, t.heroes);
  return t.heroes.map((h) =>
    engine.torCombatHero(h.row.id, h.build, engine.computeTorSheet(h.build, mode), h.state),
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
    const sheet = engine.computeTorSheet(hero.build, mode);
    hero.state = engine.clampTorState(sheet, { ...hero.state, ...patch });
    t.dirtyHeroes.add(hero);
  }
}

const hopeOf = (spendHope: boolean, inspired: boolean) =>
  spendHope ? (inspired ? 'inspired' : 'hope') : 'none';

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

export function torCombatStart(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof TorCombatStartRequest>,
) {
  return torPlay(deps, actor, adventureId, (t) => {
    if (t.company.combat) {
      throw conflict('Ya hay un combate en curso: termínalo antes de empezar otro.');
    }
    if (t.heroes.length === 0) throw conflict('La Compañía necesita al menos un héroe.');
    for (const heroId of Object.keys(body.stances)) heroOf(t, heroId);
    const result = engine.startCombat(combatHeroes(t), body);
    applyCombat(t, result.combat, result.vitals);
    for (const outcome of result.results) {
      pushValue(t, { action: 'combatStart', ...body }, outcome, {
        action: 'combatStart',
        description: result.combat.description,
        ...outcome.value,
      });
    }
  });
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
      hope: hopeOf(body.spendHope, body.inspired),
      modifierDice: body.modifierDice,
      favoured: body.favoured,
      illFavoured: body.illFavoured,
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
      hope: hopeOf(body.spendHope, body.inspired),
      modifierDice: body.modifierDice,
      favoured: body.favoured,
      illFavoured: body.illFavoured,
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
