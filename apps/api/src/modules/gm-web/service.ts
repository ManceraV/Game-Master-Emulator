/**
 * GM en la web (D37, docs/16): Claude dirige la partida desde la app con la API de Anthropic.
 *
 * Los jugadores escriben en el chat de la Mesa; cada mensaje queda esperando y el GM los lee en su
 * turno. Un turno es un bucle propio en el servidor: se le manda a Claude la conversación, Claude
 * pide tools (las mismas del conector MCP), se ejecutan y se le devuelven, hasta que contesta.
 *
 * - Un turno a la vez por aventura: una cola en memoria (la app corre en una sola instancia) y un
 *   índice único en la base de datos por si acaso.
 * - La conversación solo crece: se guardan los bloques tal cual vuelven, pensamiento incluido. Si
 *   se tocara algo de lo ya mandado, la caché y el pensamiento guardado dejarían de valer.
 * - Antes de cada llamada se mira el tope de gasto del mes y que siga encendido.
 * - Si el servidor se reinicia a medias, el turno queda «interrumpido» y se puede reintentar.
 */
import {
  APIConnectionError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  OverloadedError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  ServiceUnavailableError,
} from '@anthropic-ai/sdk';
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessageParam,
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { GmWebChat, GmWebError, GmWebMessage, GmWebStatus } from '@gme/contracts';
import {
  adventures,
  campaignMembers,
  campaigns,
  type Database,
  gmWebCampaigns,
  gmWebMessages,
  gmWebTurns,
  gmWebUsage,
  users,
} from '@gme/db';
import { and, asc, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import type { GmWebConfig } from '../../config.ts';
import { conflict } from '../../http/errors.ts';
import { campaignFor, OWNER_ONLY, PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';
import type { LiveHub } from '../live/hub.ts';
import type { McpDeps } from '../mcp/routes.ts';
import { adventureFor } from '../play/adventures.ts';
import { type BetaMessage, type GmModel, spendOf } from './model.ts';
import { systemPrompt, tableIntro } from './prompt.ts';
import { openToolbox, type Toolbox } from './toolbox.ts';

/** Herramientas por turno: de sobra para una jugada, y corta un bucle que no termina. */
export const MAX_TOOL_CALLS = 30;
/** Tope de cada respuesta (pensamiento incluido). Con `effort` medio rara vez pasa de unos miles. */
const MAX_TOKENS = 16_000;
/**
 * A partir de aquí la API resume lo antiguo de la conversación (compactación): cada llamada relee
 * todo, así que una partida larga se abarata. El mínimo que admite es 50 000.
 */
const COMPACT_AT = 100_000;
/** Mensajes del chat que ve la Mesa. */
const CHAT_LIMIT = 80;

const BETAS = ['server-side-fallback-2026-07-01', 'compact-2026-01-12'] as const;
/**
 * Caché de una hora y no de cinco minutos: en la mesa se tarda más de cinco minutos en contestar
 * muchas veces, y sin ella cada respuesta volvería a pagar entera la escritura de las tools, la guía
 * y la conversación. Escribir cuesta el doble que con cinco minutos; leer, lo mismo.
 */
const CACHE = { type: 'ephemeral', ttl: '1h' } as const;

type MessageRow = typeof gmWebMessages.$inferSelect;
type TurnRow = typeof gmWebTurns.$inferSelect;

export interface GmWebLog {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}

export interface GmWebDeps {
  db: Database;
  /** Sin configuración o sin modelo, el GM en la web no aparece. */
  config: GmWebConfig | null;
  model: GmModel | null;
  mcp: McpDeps;
  live: LiveHub;
  now: () => Date;
  log: GmWebLog;
}

export interface GmWebService {
  status(actor: Actor, campaignId: string): Promise<GmWebStatus>;
  setEnabled(actor: Actor, campaignId: string, enabled: boolean): Promise<GmWebStatus>;
  chat(actor: Actor, adventureId: string): Promise<GmWebChat>;
  send(actor: Actor, adventureId: string, text: string): Promise<GmWebChat>;
  retry(actor: Actor, adventureId: string): Promise<GmWebChat>;
  /** Al arrancar: los turnos que quedaron a medias pasan a «interrumpidos». */
  recover(): Promise<void>;
  /** Espera a que terminen los turnos en marcha (pruebas y cierre). */
  idle(): Promise<void>;
  close(): Promise<void>;
}

const monthOf = (d: Date) => d.toISOString().slice(0, 7);

type Outcome = { status: 'done' } | { status: 'failed'; error: GmWebError; detail?: string };
const failed = (error: GmWebError, detail?: string): Outcome => ({
  status: 'failed',
  error,
  ...(detail && { detail }),
});

/** Bloques que no se pueden devolver tras un cambio de modelo a mitad de respuesta (`fallbacks`). */
const DROPPED_BEFORE_FALLBACK = new Set([
  'thinking',
  'redacted_thinking',
  'tool_use',
  'server_tool_use',
]);

/**
 * Lo que se guarda de una respuesta, tal cual salvo una regla de la API: si otro modelo terminó la
 * respuesta (bloque `fallback`), lo que el primero pensó o pidió antes de ese punto no se devuelve.
 */
export function echoContent(content: BetaContentBlock[]): BetaContentBlock[] {
  const last = content.findLastIndex((b) => b.type === 'fallback');
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || !DROPPED_BEFORE_FALLBACK.has(b.type));
}

/** Filas de la conversación → mensajes de la API. Dos filas seguidas del mismo lado van juntas. */
function toMessages(rows: MessageRow[]): BetaMessageParam[] {
  const messages: BetaMessageParam[] = [];
  for (const row of rows) {
    const content = (row.content ?? []) as BetaContentBlockParam[];
    const previous = messages.at(-1);
    if (previous && previous.role === row.role && Array.isArray(previous.content)) {
      previous.content = [...previous.content, ...content];
    } else {
      messages.push({ role: row.role, content: [...content] });
    }
  }
  return messages;
}

const toolUsesOf = (content: unknown[] | null): BetaToolUseBlock[] =>
  ((content ?? []) as BetaContentBlock[]).filter(
    (b): b is BetaToolUseBlock => b.type === 'tool_use',
  );

const textOf = (content: unknown[] | null): string =>
  ((content ?? []) as BetaContentBlock[])
    .flatMap((b) => (b.type === 'text' ? [b.text.trim()] : []))
    .filter(Boolean)
    .join('\n\n');

/** Errores tipados del SDK → por qué se cortó el turno, en palabras de la Mesa. */
function classify(error: unknown, aborted: boolean): Outcome {
  if (aborted || error instanceof APIUserAbortError) return failed('interrupted');
  if (
    error instanceof AuthenticationError ||
    error instanceof PermissionDeniedError ||
    error instanceof PaymentRequiredError
  ) {
    return failed('auth', String(error.status));
  }
  if (
    error instanceof RateLimitError ||
    error instanceof OverloadedError ||
    error instanceof ServiceUnavailableError
  ) {
    return failed('busy', String(error.status));
  }
  // Sin saldo en la cuenta de la API la respuesta es un 400 que lo dice.
  if (error instanceof BadRequestError && /credit balance/i.test(error.message)) {
    return failed('auth', 'credit');
  }
  if (error instanceof APIConnectionError) return failed('api', 'connection');
  if (error instanceof APIError) return failed('api', String(error.status ?? ''));
  return failed('api');
}

export function createGmWebService(deps: GmWebDeps): GmWebService {
  const { db, config, model, live, now, log } = deps;
  const available = config !== null && model !== null;

  async function isEnabled(campaignId: string): Promise<boolean> {
    if (!available) return false;
    const [row] = await db
      .select({ id: gmWebCampaigns.campaignId })
      .from(gmWebCampaigns)
      .where(eq(gmWebCampaigns.campaignId, campaignId))
      .limit(1);
    return row !== undefined;
  }

  async function spentMicros(): Promise<number> {
    const [row] = await db
      .select({ cost: gmWebUsage.costMicros })
      .from(gmWebUsage)
      .where(eq(gmWebUsage.month, monthOf(now())));
    return row?.cost ?? 0;
  }

  const outOfBudget = async () =>
    config === null || (await spentMicros()) >= config.monthlyLimitMicros;

  async function statusOf(campaignId: string, ownerId: string, actor: Actor) {
    return {
      available,
      enabled: await isEnabled(campaignId),
      canManage: ownerId === actor.userId,
      spentUsd: (await spentMicros()) / 1_000_000,
      limitUsd: (config?.monthlyLimitMicros ?? 0) / 1_000_000,
    };
  }

  async function chatOf(actor: Actor, adventureId: string, campaignId: string): Promise<GmWebChat> {
    const [member] = await db
      .select({ role: campaignMembers.role })
      .from(campaignMembers)
      .where(
        and(eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.userId, actor.userId)),
      );
    const rows = await db
      .select({ message: gmWebMessages, authorName: users.displayName })
      .from(gmWebMessages)
      .leftJoin(users, eq(users.id, gmWebMessages.authorId))
      .where(
        and(
          eq(gmWebMessages.adventureId, adventureId),
          or(
            eq(gmWebMessages.kind, 'player'),
            and(
              eq(gmWebMessages.kind, 'gm'),
              sql`${gmWebMessages.content} @> '[{"type":"text"}]'::jsonb`,
            ),
          ),
        ),
      )
      .orderBy(desc(gmWebMessages.createdAt), desc(gmWebMessages.seq))
      .limit(CHAT_LIMIT);
    const messages: GmWebMessage[] = [];
    for (const { message, authorName } of rows.reverse()) {
      const text = message.kind === 'player' ? (message.text ?? '') : textOf(message.content);
      if (!text) continue;
      messages.push({
        id: message.id,
        kind: message.kind === 'player' ? 'player' : 'gm',
        authorName: message.kind === 'player' ? authorName : null,
        mine: message.kind === 'player' && message.authorId === actor.userId,
        text,
        state: message.state,
        createdAt: message.createdAt.toISOString(),
      });
    }
    const [turn] = await db
      .select()
      .from(gmWebTurns)
      .where(eq(gmWebTurns.adventureId, adventureId))
      .orderBy(desc(gmWebTurns.startedAt))
      .limit(1);
    return {
      enabled: await isEnabled(campaignId),
      canWrite: member !== undefined && PLAY_ROLES.includes(member.role),
      messages,
      turn: turn
        ? {
            id: turn.id,
            status: turn.status,
            activity: turn.activity,
            error: turn.error as GmWebError | null,
            startedAt: turn.startedAt.toISOString(),
            endedAt: turn.endedAt?.toISOString() ?? null,
          }
        : null,
    };
  }

  const history = (adventureId: string) =>
    db
      .select()
      .from(gmWebMessages)
      .where(and(eq(gmWebMessages.adventureId, adventureId), isNotNull(gmWebMessages.seq)))
      .orderBy(asc(gmWebMessages.seq));

  // ── La cola: un turno a la vez por aventura ────────────────────────────────

  interface Queue {
    again: boolean;
    controller: AbortController;
    done: Promise<void>;
  }
  const queues = new Map<string, Queue>();
  /** Alguien escribió mientras el GM pensaba (cambia durante el turno). */
  const wantsAgain = (queue: Queue) => queue.again && !queue.controller.signal.aborted;

  function kick(adventureId: string, requestedBy: string | null): void {
    const running = queues.get(adventureId);
    if (running) {
      running.again = true;
      return;
    }
    const queue: Queue = {
      again: false,
      controller: new AbortController(),
      done: Promise.resolve(),
    };
    queues.set(adventureId, queue);
    queue.done = (async () => {
      try {
        // Lo que se escribió mientras pensaba se contesta en otro turno. Si uno falla, se para: la
        // Mesa enseña el error y alguien decide reintentar.
        for (;;) {
          queue.again = false;
          const ok = await runTurn(adventureId, requestedBy, queue.controller.signal);
          if (!ok || !wantsAgain(queue)) break;
        }
      } catch (error) {
        log.error({ adventureId, err: error }, 'GM en la web: el turno falló');
      } finally {
        queues.delete(adventureId);
      }
    })();
  }

  // ── Un turno ────────────────────────────────────────────────────────────────

  async function append(
    adventureId: string,
    turnId: string,
    role: 'user' | 'assistant',
    kind: 'context' | 'toolResults' | 'gm',
    content: unknown[],
  ): Promise<void> {
    await db.insert(gmWebMessages).values({
      adventureId,
      turnId,
      role,
      kind,
      content,
      createdAt: now(),
      seq: sql`(select coalesce(max(${gmWebMessages.seq}), -1) + 1 from ${gmWebMessages} where ${gmWebMessages.adventureId} = ${adventureId})`,
    });
  }

  async function account(turnId: string, response: BetaMessage): Promise<void> {
    if (!config) return;
    const spend = spendOf(response.usage, config.model);
    await db
      .update(gmWebTurns)
      .set({
        apiCalls: sql`${gmWebTurns.apiCalls} + 1`,
        inputTokens: sql`${gmWebTurns.inputTokens} + ${spend.inputTokens}`,
        outputTokens: sql`${gmWebTurns.outputTokens} + ${spend.outputTokens}`,
        cacheReadTokens: sql`${gmWebTurns.cacheReadTokens} + ${spend.cacheReadTokens}`,
        cacheWriteTokens: sql`${gmWebTurns.cacheWriteTokens} + ${spend.cacheWriteTokens}`,
        costMicros: sql`${gmWebTurns.costMicros} + ${spend.costMicros}`,
      })
      .where(eq(gmWebTurns.id, turnId));
    await db
      .insert(gmWebUsage)
      .values({ month: monthOf(now()), costMicros: spend.costMicros, apiCalls: 1 })
      .onConflictDoUpdate({
        target: gmWebUsage.month,
        set: {
          costMicros: sql`${gmWebUsage.costMicros} + ${spend.costMicros}`,
          apiCalls: sql`${gmWebUsage.apiCalls} + 1`,
          updatedAt: now(),
        },
      });
    // Sin nada de la partida: solo cuánto y quién contestó.
    log.info(
      { turnId, model: response.model, stop: response.stop_reason, ...spend },
      'GM en la web: llamada a la API',
    );
  }

  /** Lo pendiente entra en la conversación como un mensaje de la mesa. */
  async function attach(
    turn: TurnRow,
    table: { campaign: typeof campaigns.$inferSelect; adventure: typeof adventures.$inferSelect },
    rows: MessageRow[],
    pending: (MessageRow & { authorName: string | null })[],
  ): Promise<string[]> {
    const adventureId = table.adventure.id;
    const attached: string[] = [];
    const last = rows.at(-1);
    // El servidor se paró entre pedir tools y ejecutarlas: se contesta que no se hicieron.
    if (last?.role === 'assistant') {
      const dangling = toolUsesOf(last.content);
      if (dangling.length > 0) {
        await append(
          adventureId,
          turn.id,
          'user',
          'toolResults',
          dangling.map((use): BetaToolResultBlockParam => ({
            type: 'tool_result',
            tool_use_id: use.id,
            is_error: true,
            content: 'Not run: the turn was interrupted. Check the state before trying again.',
          })),
        );
      }
    }
    if (rows.length === 0) {
      const players = await db
        .select({ name: users.displayName })
        .from(campaignMembers)
        .innerJoin(users, eq(users.id, campaignMembers.userId))
        .where(
          and(
            eq(campaignMembers.campaignId, table.campaign.id),
            inArray(campaignMembers.role, ['owner', 'player']),
          ),
        )
        .orderBy(asc(campaignMembers.createdAt));
      const intro = tableIntro({
        campaignId: table.campaign.id,
        campaignTitle: table.campaign.title,
        ruleset: table.campaign.ruleset,
        rpgSystem: table.campaign.rpgSystem,
        adventureId,
        adventureNumber: table.adventure.number,
        adventureTitle: table.adventure.title,
        players: players.map((p) => p.name),
      });
      await append(adventureId, turn.id, 'user', 'context', [{ type: 'text', text: intro }]);
    }
    for (const message of pending) {
      const [updated] = await db
        .update(gmWebMessages)
        .set({
          state: 'sent',
          turnId: turn.id,
          content: [
            { type: 'text', text: `${message.authorName ?? 'Someone'}: ${message.text ?? ''}` },
          ],
          seq: sql`(select coalesce(max(m.seq), -1) + 1 from gm_web_messages m where m.adventure_id = ${adventureId})`,
        })
        .where(and(eq(gmWebMessages.id, message.id), eq(gmWebMessages.state, 'pending')))
        .returning({ id: gmWebMessages.id });
      if (updated) attached.push(updated.id);
    }
    return attached;
  }

  async function runTurn(
    adventureId: string,
    requestedBy: string | null,
    signal: AbortSignal,
  ): Promise<boolean> {
    if (!config || !model) return false;
    // Cambia durante el turno: TypeScript no lo ve si se lee directo después de un `await`.
    const stopped = () => signal.aborted;
    const [table] = await db
      .select({ adventure: adventures, campaign: campaigns })
      .from(adventures)
      .innerJoin(campaigns, eq(campaigns.id, adventures.campaignId))
      .where(eq(adventures.id, adventureId))
      .limit(1);
    if (!table || !(await isEnabled(table.campaign.id))) return false;
    const campaignId = table.campaign.id;

    const rows = await history(adventureId);
    const pending = await db
      .select({ message: gmWebMessages, authorName: users.displayName })
      .from(gmWebMessages)
      .leftJoin(users, eq(users.id, gmWebMessages.authorId))
      .where(and(eq(gmWebMessages.adventureId, adventureId), eq(gmWebMessages.state, 'pending')))
      .orderBy(asc(gmWebMessages.createdAt));
    const last = rows.at(-1);
    const dangling = last?.role === 'assistant' && toolUsesOf(last.content).length > 0;
    // Nada que contestar: ni mensajes nuevos ni una conversación que quedó a medias.
    if (pending.length === 0 && last?.role !== 'user' && !dangling) return false;

    let turn: TurnRow;
    try {
      const [inserted] = await db
        .insert(gmWebTurns)
        .values({ adventureId, status: 'running', requestedBy, startedAt: now() })
        .returning();
      if (!inserted) return false;
      turn = inserted;
    } catch (error) {
      log.warn({ adventureId, err: error }, 'GM en la web: ya hay un turno en marcha');
      return false;
    }
    const announce = () => {
      live.publish(campaignId, { by: null });
    };
    announce();

    let outcome: Outcome = failed('api');
    let toolbox: Toolbox | null = null;
    let toolCalls = 0;
    try {
      outcome = await (async (): Promise<Outcome> => {
        if (await outOfBudget()) return failed('budget');
        const [owner] = await db.select().from(users).where(eq(users.id, table.campaign.ownerId));
        if (!owner) return failed('api', 'owner');
        const attached = await attach(
          turn,
          table,
          rows,
          pending.map((p) => ({ ...p.message, authorName: p.authorName })),
        );
        announce();

        // Juega con el nombre del dueño, como su conector; la sesión dice que es el GM de la app.
        const actor: Actor = {
          type: 'mcpClient',
          userId: owner.id,
          sessionId: `gm-web:${adventureId}`,
          locale: owner.locale,
        };
        toolbox = await openToolbox(
          deps.mcp,
          {
            userId: owner.id,
            grantId: 'gm-web',
            clientId: 'gm-web',
            locale: owner.locale,
            displayName: owner.displayName,
            expiresAt: new Date(8.64e15),
          },
          actor,
          { campaignId, adventureId },
        );
        const box: Toolbox = toolbox;
        const system = await systemPrompt(box, owner.locale, table.campaign.ruleset);
        // Lo estable primero (tools, luego sistema) y con marca de caché al final de cada parte.
        const tools = box.tools.map((tool, i) =>
          i === box.tools.length - 1 ? { ...tool, cache_control: CACHE } : tool,
        );

        for (let call = 1; ; call++) {
          if (stopped()) return failed('interrupted');
          if (!(await isEnabled(campaignId))) return failed('disabled');
          if (await outOfBudget()) return failed('budget');

          const response = await model.send(
            {
              model: config.model,
              max_tokens: MAX_TOKENS,
              thinking: { type: 'adaptive' },
              output_config: { effort: config.effort },
              betas: [...BETAS],
              fallbacks: 'default',
              context_management: {
                edits: [
                  {
                    type: 'compact_20260112',
                    trigger: { type: 'input_tokens', value: COMPACT_AT },
                  },
                ],
              },
              // Y una marca automática al final de la conversación, que avanza con ella.
              cache_control: CACHE,
              system: [{ type: 'text', text: system, cache_control: CACHE }],
              tools,
              messages: toMessages(await history(adventureId)),
            },
            signal,
          );
          await account(turn.id, response);

          if (response.stop_reason === 'refusal') {
            // Si se negó a lo que acaba de llegar, eso no se queda en la conversación: si no, cada
            // turno siguiente volvería a chocar con lo mismo.
            if (call === 1) {
              await db
                .update(gmWebMessages)
                .set({ seq: null, state: 'refused' })
                .where(
                  and(
                    eq(gmWebMessages.turnId, turn.id),
                    inArray(gmWebMessages.kind, ['player', 'context', 'toolResults']),
                  ),
                );
            }
            log.warn(
              { turnId: turn.id, category: response.stop_details?.category ?? null, attached },
              'GM en la web: Claude no quiso seguir',
            );
            return failed('refusal', response.stop_details?.category ?? undefined);
          }

          const content = echoContent(response.content);
          const uses = content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use');
          // Cortada a medias: una tool a medio pedir no se ejecuta ni se guarda.
          if (response.stop_reason === 'max_tokens' && uses.length > 0) return failed('length');
          await append(adventureId, turn.id, 'assistant', 'gm', content);
          announce();
          if (response.stop_reason === 'max_tokens') return failed('length');
          if (response.stop_reason === 'model_context_window_exceeded') {
            return failed('api', 'context');
          }
          if (response.stop_reason === 'pause_turn' || response.stop_reason === 'compaction') {
            continue;
          }
          if (response.stop_reason !== 'tool_use' || uses.length === 0) return { status: 'done' };

          const results: BetaToolResultBlockParam[] = [];
          let limited = false;
          for (const use of uses) {
            if (toolCalls >= MAX_TOOL_CALLS || stopped()) {
              limited = limited || !stopped();
              results.push({
                type: 'tool_result',
                tool_use_id: use.id,
                is_error: true,
                content:
                  'Not run: this turn reached its limit of tool calls. Continue from here on your next turn.',
              });
              continue;
            }
            toolCalls += 1;
            await db
              .update(gmWebTurns)
              .set({ activity: use.name, toolCalls })
              .where(eq(gmWebTurns.id, turn.id));
            announce();
            const result = await box.call(use.name, use.input);
            results.push({
              type: 'tool_result',
              tool_use_id: use.id,
              content: result.content,
              ...(result.isError && { is_error: true }),
            });
            announce();
          }
          await append(adventureId, turn.id, 'user', 'toolResults', results);
          if (stopped()) return failed('interrupted');
          if (limited) return failed('limit');
        }
      })();
    } catch (error: unknown) {
      outcome = classify(error, stopped());
      const apiError: APIError | null = error instanceof APIError ? error : null;
      log.warn(
        {
          turnId: turn.id,
          outcome,
          status: apiError?.status,
          requestId: apiError?.requestID,
          ...(!apiError && { err: error }),
        },
        'GM en la web: el turno se cortó',
      );
    } finally {
      // TypeScript no ve la asignación dentro de la función de arriba.
      await (toolbox as Toolbox | null)?.close().catch(() => undefined);
    }

    const [after] = await db
      .select({ nextSeq: adventures.nextSeq })
      .from(adventures)
      .where(eq(adventures.id, adventureId));
    const wrote = after && after.nextSeq > table.adventure.nextSeq;
    await db
      .update(gmWebTurns)
      .set({
        status:
          outcome.status === 'done'
            ? 'done'
            : outcome.error === 'interrupted'
              ? 'interrupted'
              : 'failed',
        error: outcome.status === 'done' ? null : outcome.error,
        detail: outcome.status === 'done' ? null : (outcome.detail ?? null),
        activity: null,
        toolCalls,
        ...(wrote && { firstSeq: table.adventure.nextSeq, lastSeq: after.nextSeq - 1 }),
        endedAt: now(),
      })
      .where(eq(gmWebTurns.id, turn.id));
    announce();
    return outcome.status === 'done';
  }

  return {
    async status(actor, campaignId) {
      const campaign = await campaignFor(db, actor, campaignId);
      return statusOf(campaignId, campaign.ownerId, actor);
    },

    async setEnabled(actor, campaignId, enabled) {
      const campaign = await campaignFor(db, actor, campaignId, OWNER_ONLY);
      if (enabled) {
        if (!available) throw conflict('El GM en la app no está configurado en este servidor.');
        await db
          .insert(gmWebCampaigns)
          .values({ campaignId, enabledBy: actor.userId, enabledAt: now() })
          .onConflictDoNothing();
      } else {
        await db.delete(gmWebCampaigns).where(eq(gmWebCampaigns.campaignId, campaignId));
      }
      return statusOf(campaignId, campaign.ownerId, actor);
    },

    async chat(actor, adventureId) {
      const { campaign } = await adventureFor(db, actor, adventureId);
      return chatOf(actor, adventureId, campaign.id);
    },

    async send(actor, adventureId, text) {
      const { campaign } = await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
      if (!(await isEnabled(campaign.id))) {
        throw conflict('El GM en la app está apagado en esta campaña.');
      }
      if (await outOfBudget()) {
        throw conflict('Se acabó el gasto del GM en la app de este mes.', {
          limitUsd: (config?.monthlyLimitMicros ?? 0) / 1_000_000,
        });
      }
      await db.insert(gmWebMessages).values({
        adventureId,
        role: 'user',
        kind: 'player',
        state: 'pending',
        authorId: actor.userId,
        text,
        createdAt: now(),
      });
      kick(adventureId, actor.userId);
      return chatOf(actor, adventureId, campaign.id);
    },

    async retry(actor, adventureId) {
      const { campaign } = await adventureFor(db, actor, adventureId, { roles: PLAY_ROLES });
      if (!(await isEnabled(campaign.id))) {
        throw conflict('El GM en la app está apagado en esta campaña.');
      }
      kick(adventureId, actor.userId);
      return chatOf(actor, adventureId, campaign.id);
    },

    async recover() {
      const stuck = await db
        .update(gmWebTurns)
        .set({ status: 'interrupted', error: 'interrupted', activity: null, endedAt: now() })
        .where(eq(gmWebTurns.status, 'running'))
        .returning({ id: gmWebTurns.id });
      if (stuck.length > 0) {
        log.warn({ turns: stuck.length }, 'GM en la web: turnos interrumpidos por un reinicio');
      }
    },

    async idle() {
      while (queues.size > 0) await Promise.all([...queues.values()].map((q) => q.done));
    },

    async close() {
      for (const queue of queues.values()) queue.controller.abort();
      await this.idle();
    },
  };
}
