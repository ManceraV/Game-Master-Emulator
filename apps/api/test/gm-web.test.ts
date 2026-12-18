/**
 * GM en la web (D37): el bucle con Claude, el puente a las tools del MCP, el tope de gasto, los
 * rechazos, los errores de la API, la cola por aventura y quién puede qué. Claude es de mentira.
 */
import { RateLimitError } from '@anthropic-ai/sdk';
import type { GmWebChat, GmWebStatus } from '@gme/contracts';
import { gmWebMessages, gmWebTurns, gmWebUsage, oracleEvents } from '@gme/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { echoContent } from '../src/modules/gm-web/service.ts';
import { spendOf } from '../src/modules/gm-web/model.ts';
import {
  message,
  refusal,
  reply,
  ScriptedModel,
  text,
  thinking,
  toolUse,
  useTools,
} from './gm-web-fakes.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp } from './mcp-helpers.ts';

const KEY = { ANTHROPIC_API_KEY: 'de-mentira' };

interface Table {
  t: TestApp;
  model: ScriptedModel;
  ana: Client;
  beto: Client;
  campaignId: string;
  adventureId: string;
}

/** Ana crea la campaña y Beto entra como jugador. */
async function table(env: Record<string, string> = KEY): Promise<Table> {
  const model = new ScriptedModel();
  const t = await createTestApp(env, { gmModel: model });
  const ana = new Client(t.app);
  const beto = new Client(t.app);
  await ana.devLogin('Ana');
  await beto.devLogin('Beto');
  const created = await ana.json<{ campaign: { id: string }; adventureId: string }>(
    ana.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'Mothership',
      firstAdventure: { threads: ['Encontrar la salida'] },
    }),
  );
  const invite = await ana.json<{ token: string }>(
    ana.post(api(`/campaigns/${created.campaign.id}/invites`)),
  );
  await beto.post(api('/invites/accept'), { token: invite.token });
  return {
    t,
    model,
    ana,
    beto,
    campaignId: created.campaign.id,
    adventureId: created.adventureId,
  };
}

const chatOf = (client: Client, adventureId: string) =>
  client.json<GmWebChat>(client.get(api(`/adventures/${adventureId}/gm-web`)));

/** Espera a que el GM termine: ningún turno en marcha y nada esperando. */
async function settle(
  client: Client,
  adventureId: string,
  done: (chat: GmWebChat) => boolean = (chat) =>
    chat.turn !== null &&
    chat.turn.status !== 'running' &&
    !chat.messages.some((m) => m.state === 'pending'),
): Promise<GmWebChat> {
  for (let i = 0; i < 300; i++) {
    const chat = await chatOf(client, adventureId);
    if (done(chat)) return chat;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('El GM no terminó.');
}

const say = (client: Client, adventureId: string, value: string) =>
  client.post(api(`/adventures/${adventureId}/gm-web/messages`), { text: value });

const enable = (s: Table, enabled = true) =>
  s.ana.patch(api(`/campaigns/${s.campaignId}/gm-web`), { enabled });

describe('Sin clave de Anthropic', () => {
  let s: Table;
  beforeAll(async () => {
    s = await table({});
  });
  afterAll(() => s.t.close());

  it('no aparece y no se puede encender', async () => {
    const status = await s.ana.json<GmWebStatus>(
      s.ana.get(api(`/campaigns/${s.campaignId}/gm-web`)),
    );
    expect(status).toMatchObject({ available: false, enabled: false, canManage: true });
    expect((await enable(s)).statusCode).toBe(409);
    expect((await chatOf(s.ana, s.adventureId)).enabled).toBe(false);
    expect((await say(s.ana, s.adventureId, 'Hola')).statusCode).toBe(409);
  });
});

describe('Un turno del GM', () => {
  let s: Table;
  beforeAll(async () => {
    s = await table();
  });
  afterAll(() => s.t.close());

  it('solo el dueño lo enciende', async () => {
    expect(
      (await s.beto.patch(api(`/campaigns/${s.campaignId}/gm-web`), { enabled: true })).statusCode,
    ).toBe(403);
    const response = await enable(s);
    expect(response.statusCode).toBe(200);
    expect(response.json<GmWebStatus>()).toMatchObject({
      available: true,
      enabled: true,
      spentUsd: 0,
      limitUsd: 15,
    });
  });

  it('lee el mensaje, consulta al oráculo con las tools del MCP y contesta', async () => {
    s.model.push(
      useTools(
        toolUse('toolu_1', 'mythic_ask_fate_question', {
          adventureId: s.adventureId,
          question: '¿Hay un guardia en la puerta?',
          odds: 'likely',
        }),
      ),
      reply('El oráculo habló. ¿Qué hacen?'),
    );
    const response = await say(s.beto, s.adventureId, 'Abro la puerta con cuidado.');
    expect(response.statusCode).toBe(202);
    expect(response.json<GmWebChat>().messages).toMatchObject([
      { kind: 'player', authorName: 'Beto', mine: true, state: 'pending' },
    ]);

    const chat = await settle(s.beto, s.adventureId);
    expect(chat.turn).toMatchObject({ status: 'done', error: null, activity: null });
    expect(chat.messages.map((m) => [m.kind, m.authorName, m.text, m.state])).toEqual([
      ['player', 'Beto', 'Abro la puerta con cuidado.', 'sent'],
      ['gm', null, 'El oráculo habló. ¿Qué hacen?', 'sent'],
    ]);

    // Lo que leyó Claude: las guías, las tools del MCP menos las de buscar campañas, y la mesa.
    const [first, second] = s.model.requests;
    expect(first?.model).toBe('claude-opus-5-5');
    expect(first?.thinking).toEqual({ type: 'adaptive' });
    expect(first?.output_config).toEqual({ effort: 'medium' });
    expect(first?.fallbacks).toBe('default');
    expect(first?.betas).toEqual(['server-side-fallback-2026-07-01', 'compact-2026-01-12']);
    expect(first?.tool_choice).toBeUndefined();
    const system = JSON.stringify(first?.system);
    expect(system).toContain('How to run a game with the Game Master Emulator');
    expect(system).toContain('Playing inside the app');
    expect(system).toContain('never «vosotros»');
    const names = (first?.tools ?? []).map((tool) => ('name' in tool ? tool.name : ''));
    expect(names).toContain('mythic_ask_fate_question');
    expect(names).toContain('gm_narrate');
    expect(names).not.toContain('list_campaigns');
    expect(names).not.toContain('create_campaign');
    // Caché de una hora en las tools, la guía y el final de la conversación; las tres iguales,
    // porque una de una hora no puede ir detrás de una de cinco minutos.
    const hour = { type: 'ephemeral', ttl: '1h' };
    expect(first?.tools?.at(-1)).toHaveProperty('cache_control', hour);
    expect(first?.system).toEqual([expect.objectContaining({ cache_control: hour })]);
    expect(first?.cache_control).toEqual(hour);
    expect(JSON.stringify(first?.messages)).toContain(`adventureId ${s.adventureId}`);
    expect(JSON.stringify(first?.messages)).toContain('Beto: Abro la puerta con cuidado.');

    // La conversación solo crece: la segunda llamada empieza con la primera entera, y le devuelve
    // a Claude su pensamiento y el resultado de la tool.
    expect(second?.messages.slice(0, first?.messages.length)).toEqual(first?.messages);
    expect(second?.messages).toHaveLength(3);
    expect(second?.messages[1]).toEqual({
      role: 'assistant',
      content: [
        thinking('sig-tools'),
        toolUse('toolu_1', 'mythic_ask_fate_question', {
          adventureId: s.adventureId,
          question: '¿Hay un guardia en la puerta?',
          odds: 'likely',
        }),
      ],
    });
    const result = JSON.stringify(second?.messages[2]);
    expect(result).toContain('"tool_use_id":"toolu_1"');
    expect(result).toContain('fateQuestion');
    expect(result).not.toContain('is_error');
  });

  it('el registro firmado dice que jugó Claude, y el turno guarda su tramo', async () => {
    const events = await s.t.handle.db
      .select()
      .from(oracleEvents)
      .where(eq(oracleEvents.adventureId, s.adventureId));
    const fate = events.find((e) => e.kind === 'fateQuestion');
    expect(fate?.actorType).toBe('mcpClient');
    const [turn] = await s.t.handle.db.select().from(gmWebTurns);
    expect(turn).toMatchObject({ status: 'done', apiCalls: 2, toolCalls: 1 });
    expect(turn?.firstSeq).toBe(fate?.seq);
    expect(turn?.costMicros).toBeGreaterThan(0);
    const [usage] = await s.t.handle.db.select().from(gmWebUsage);
    expect(usage).toMatchObject({ apiCalls: 2, costMicros: turn?.costMicros });
  });

  it('un error de una tool vuelve a Claude como error y el turno sigue', async () => {
    s.model.push(
      useTools(
        toolUse('toolu_2', 'mythic_ask_fate_question', { adventureId: s.adventureId }),
        toolUse('toolu_3', 'get_adventure_state', {
          adventureId: '00000000-0000-4000-8000-000000000009',
        }),
      ),
      reply('Perdón, me equivoqué. Sigamos.'),
    );
    await say(s.ana, s.adventureId, '¿Y ahora?');
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.turn?.status).toBe('done');
    const last = s.model.requests.at(-1)?.messages.at(-1);
    const results = JSON.stringify(last);
    expect(results).toContain('Input validation error');
    expect(results).toContain('This in-app session can only use adventureId');
    expect(results.match(/"is_error":true/g)).toHaveLength(2);
  });

  it('una persona que solo mira lee el chat pero no escribe', async () => {
    const { campaignMembers } = await import('@gme/db');
    await s.t.handle.db.update(campaignMembers).set({ role: 'viewer' });
    const chat = await chatOf(s.beto, s.adventureId);
    expect(chat.canWrite).toBe(false);
    expect(chat.messages.length).toBeGreaterThan(0);
    expect((await say(s.beto, s.adventureId, 'Hola')).statusCode).toBe(403);
    expect((await s.beto.post(api(`/adventures/${s.adventureId}/gm-web/retry`))).statusCode).toBe(
      403,
    );
    await s.t.handle.db
      .update(campaignMembers)
      .set({ role: 'owner' })
      .where(
        eq(
          campaignMembers.userId,
          (await s.ana.json<{ user: { id: string } }>(s.ana.get(api('/auth/session')))).user.id,
        ),
      );
  });
});

describe('Lo que corta un turno', () => {
  let s: Table;
  beforeAll(async () => {
    s = await table();
    await enable(s);
  });
  afterAll(() => s.t.close());

  it('si Claude se niega, el mensaje no entra en la conversación', async () => {
    s.model.push(refusal('cyber'));
    await say(s.ana, s.adventureId, 'Algo que no quiere contestar.');
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.turn).toMatchObject({ status: 'failed', error: 'refusal' });
    expect(chat.messages).toMatchObject([{ state: 'refused' }]);
    const [turn] = await s.t.handle.db.select().from(gmWebTurns);
    expect(turn?.detail).toBe('cyber');

    // El siguiente mensaje no arrastra el rechazado.
    s.model.push(reply('Sigamos.'));
    await say(s.ana, s.adventureId, 'Bueno, otra cosa.');
    const after = await settle(s.ana, s.adventureId);
    expect(after.turn?.status).toBe('done');
    const sent = JSON.stringify(s.model.requests.at(-1)?.messages);
    expect(sent).toContain('Ana: Bueno, otra cosa.');
    expect(sent).not.toContain('Algo que no quiere contestar.');
  });

  it('con la API saturada el turno falla y «Reintentar» sigue donde quedó', async () => {
    s.model.push(new RateLimitError(429, undefined, 'rate limited', new Headers()));
    await say(s.ana, s.adventureId, '¿Seguimos?');
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.turn).toMatchObject({ status: 'failed', error: 'busy' });
    expect(chat.messages.at(-1)).toMatchObject({ text: '¿Seguimos?', state: 'sent' });

    s.model.push(reply('Sí, seguimos.'));
    const retry = await s.ana.post(api(`/adventures/${s.adventureId}/gm-web/retry`));
    expect(retry.statusCode).toBe(202);
    const after = await settle(s.ana, s.adventureId, (c) => c.turn?.status === 'done');
    expect(after.messages.at(-1)).toMatchObject({ kind: 'gm', text: 'Sí, seguimos.' });
    expect(JSON.stringify(s.model.requests.at(-1)?.messages.at(-1))).toContain('Ana: ¿Seguimos?');
  });

  it('demasiadas tools seguidas cortan el turno', async () => {
    const uses = Array.from({ length: 31 }, (_, i) =>
      toolUse(`toolu_many_${String(i)}`, 'how_to_gm', {}),
    );
    s.model.push(useTools(...uses));
    await say(s.ana, s.adventureId, 'Prepárate bien.');
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.turn).toMatchObject({ status: 'failed', error: 'limit' });
    const turns = await s.t.handle.db.select().from(gmWebTurns);
    expect(turns.at(-1)?.toolCalls).toBe(30);
    const rows = await s.t.handle.db
      .select()
      .from(gmWebMessages)
      .where(eq(gmWebMessages.kind, 'toolResults'));
    const results = JSON.stringify(rows.at(-1)?.content);
    expect(results.match(/reached its limit/g)).toHaveLength(1);
  });

  it('si lo apagan mientras piensa, se para antes de la siguiente llamada', async () => {
    s.model.push(async () => {
      await enable(s, false);
      return useTools(toolUse('toolu_off', 'how_to_gm', {}));
    });
    await enable(s, true);
    await say(s.ana, s.adventureId, 'Una más.');
    const chat = await settle(s.ana, s.adventureId, (c) => c.turn?.status === 'failed');
    expect(chat.turn?.error).toBe('disabled');
    expect(s.model.left).toBe(0);
  });
});

describe('Un turno a la vez por aventura', () => {
  let s: Table;
  beforeAll(async () => {
    s = await table();
    await enable(s);
  });
  afterAll(() => s.t.close());

  it('lo que llega mientras piensa se contesta en el turno siguiente', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    s.model.push(async () => {
      await gate;
      return reply('Primera respuesta.');
    }, reply('Segunda respuesta.'));
    await say(s.ana, s.adventureId, 'Primero.');
    await settle(s.ana, s.adventureId, (c) => c.turn?.status === 'running');
    await say(s.beto, s.adventureId, 'Segundo.');
    await say(s.beto, s.adventureId, 'Tercero.');
    expect(s.model.requests).toHaveLength(1);
    release();

    // Como en un chat de grupo: en el orden en que se escribió cada cosa.
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.messages.map((m) => m.text)).toEqual([
      'Primero.',
      'Segundo.',
      'Tercero.',
      'Primera respuesta.',
      'Segunda respuesta.',
    ]);
    expect(s.model.requests).toHaveLength(2);
    const second = JSON.stringify(s.model.requests[1]?.messages.at(-1));
    expect(second).toContain('Beto: Segundo.');
    expect(second).toContain('Beto: Tercero.');
    const turns = await s.t.handle.db.select().from(gmWebTurns);
    expect(turns.map((turn) => turn.status)).toEqual(['done', 'done']);
  });

  it('Claude por el conector solo mira mientras el GM de la app está encendido', async () => {
    const { accessToken } = await connectMcp(s.t.app, s.ana);
    const call = (name: string, args: Record<string, unknown>) =>
      mcp(s.t.app, accessToken, 'tools/call', { name, arguments: args });
    const read = await call('get_adventure_state', { adventureId: s.adventureId });
    expect(read.json<{ result: { isError?: boolean } }>().result.isError).toBeFalsy();
    const write = await call('mythic_ask_fate_question', {
      adventureId: s.adventureId,
      question: '¿Llueve?',
      odds: 'likely',
    });
    const body = write.json<{ result: { isError?: boolean; content: { text: string }[] } }>();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]?.text).toContain('in-app Game Master');

    await enable(s, false);
    const again = await call('mythic_ask_fate_question', {
      adventureId: s.adventureId,
      question: '¿Llueve?',
      odds: 'likely',
    });
    expect(again.json<{ result: { isError?: boolean } }>().result.isError).toBeFalsy();
  });
});

describe('Tope de gasto del mes', () => {
  let s: Table;
  beforeAll(async () => {
    // 0,005 USD: una sola llamada de las de mentira (1000 + 200 tokens) ya lo pasa.
    s = await table({ ...KEY, GM_MONTHLY_LIMIT_USD: '0.005' });
    await enable(s);
  });
  afterAll(() => s.t.close());

  it('para antes de la siguiente llamada y no acepta más mensajes', async () => {
    s.model.push(useTools(toolUse('toolu_b', 'how_to_gm', {})), reply('No debería llegar.'));
    await say(s.ana, s.adventureId, 'Hola.');
    const chat = await settle(s.ana, s.adventureId);
    expect(chat.turn).toMatchObject({ status: 'failed', error: 'budget' });
    expect(s.model.left).toBe(1);
    const response = await say(s.ana, s.adventureId, 'Otra vez.');
    expect(response.statusCode).toBe(409);
    const status = await s.ana.json<GmWebStatus>(
      s.ana.get(api(`/campaigns/${s.campaignId}/gm-web`)),
    );
    expect(status.spentUsd).toBeGreaterThanOrEqual(status.limitUsd);
  });
});

describe('Al arrancar el servidor', () => {
  it('un turno que quedó a medias pasa a interrumpido', async () => {
    const s = await table();
    await s.t.handle.db
      .insert(gmWebTurns)
      .values({ adventureId: s.adventureId, status: 'running', activity: 'how_to_gm' });
    const { createGmWebService } = await import('../src/modules/gm-web/service.ts');
    const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
    const service = createGmWebService({
      db: s.t.handle.db,
      config: null,
      model: null,
      mcp: undefined as never,
      live: undefined as never,
      now: () => new Date(),
      log: quiet,
    });
    await service.recover();
    const [turn] = await s.t.handle.db.select().from(gmWebTurns);
    expect(turn).toMatchObject({ status: 'interrupted', error: 'interrupted', activity: null });
    await s.t.close();
  });
});

describe('Respuestas por dentro', () => {
  it('tras un cambio de modelo a media respuesta no se devuelve lo de antes', () => {
    const content = [
      thinking('a'),
      text('Hola'),
      toolUse('toolu_x', 'how_to_gm', {}),
      { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-4-8' } },
      thinking('b'),
      text('Sigo'),
    ];
    const echoed = echoContent(content as never);
    expect(echoed.map((b) => b.type)).toEqual(['text', 'fallback', 'thinking', 'text']);
    expect(echoContent([text('x')] as never)).toHaveLength(1);
  });

  it('el gasto suma cada vuelta al precio de su modelo', () => {
    const usage = {
      input_tokens: 10,
      output_tokens: 10,
      iterations: [
        {
          type: 'message',
          model: null,
          input_tokens: 1000,
          output_tokens: 100,
          cache_read_input_tokens: 10_000,
          cache_creation_input_tokens: 0,
        },
        {
          type: 'fallback_message',
          model: 'claude-opus-4-8',
          input_tokens: 1000,
          output_tokens: 100,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      ],
    };
    const spend = spendOf(usage as never, 'claude-opus-5-5');
    // Opus 5.5: 1000×4 + 100×20 + 10 000×0,2 = 8000; Opus 4.8: 1000×5 + 100×25 = 7500.
    expect(spend.costMicros).toBe(15_500);
    expect(spend.inputTokens).toBe(2000);
    expect(spendOf({ input_tokens: 100, output_tokens: 10 } as never, 'otro').costMicros).toBe(
      1500,
    );
    // Escribir en la caché: 1,25 veces la entrada con cinco minutos y el doble con una hora.
    const written = {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 1000,
      cache_creation: { ephemeral_5m_input_tokens: 500, ephemeral_1h_input_tokens: 500 },
    };
    expect(spendOf(written as never, 'claude-opus-5-5').costMicros).toBe(500 * 5 + 500 * 8);
    expect(message([], 'end_turn').usage.input_tokens).toBe(1000);
  });
});
