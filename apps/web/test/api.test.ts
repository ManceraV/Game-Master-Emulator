import { IDEMPOTENCY_HEADER } from '@gme/contracts';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiClientError } from '../src/lib/api.ts';
import { sessionQuery } from '../src/lib/queries.ts';
import { ADVENTURE_ID, CAMPAIGN_ID, json, mockFetch, requestOf } from './fixtures.ts';

beforeEach(() => {
  // Las respuestas de prueba no siempre cumplen el contrato; el aviso de desarrollo no interesa aquí.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('sustituye los parámetros de ruta y pide JSON con la cookie de sesión', async () => {
    const fetch = mockFetch(() => json(200, { id: CAMPAIGN_ID }));
    const result = await api('getCampaign', { params: { campaignId: CAMPAIGN_ID } });

    const request = requestOf(fetch);
    expect(request.url).toBe(`/api/v1/campaigns/${CAMPAIGN_ID}`);
    expect(request.method).toBe('GET');
    expect(request.headers.get('accept')).toBe('application/json');
    expect(request.headers.get('content-type')).toBeNull();
    expect(request.init?.credentials).toBe('same-origin');
    expect(request.init?.body).toBeNull();
    expect(result).toEqual({ id: CAMPAIGN_ID });
  });

  it('añade la query y omite los valores vacíos', async () => {
    const fetch = mockFetch(() => json(200, { events: [], nextBefore: null }));
    await api('listEvents', {
      params: { adventureId: ADVENTURE_ID },
      query: { before: 40, limit: 20 },
    });
    expect(requestOf(fetch).url).toBe(
      `/api/v1/adventures/${ADVENTURE_ID}/events?before=40&limit=20`,
    );

    await api('listEvents', {
      params: { adventureId: ADVENTURE_ID },
      query: { before: undefined },
    });
    expect(requestOf(fetch, 1).url).toBe(`/api/v1/adventures/${ADVENTURE_ID}/events`);
  });

  it('envía el cuerpo como JSON', async () => {
    const fetch = mockFetch(() => json(201, { campaign: {}, adventureId: ADVENTURE_ID }));
    const body = { kind: 'oneShot', title: 'Una', rpgSystem: 'Fate' } as const;
    await api('createCampaign', { body });

    const request = requestOf(fetch);
    expect(request.method).toBe('POST');
    expect(request.headers.get('content-type')).toBe('application/json');
    expect(request.body).toEqual(body);
  });

  it('solo las jugadas llevan Idempotency-Key', async () => {
    const fetch = mockFetch(() => json(200, { events: [], state: {} }));
    await api('askFateQuestion', {
      params: { adventureId: ADVENTURE_ID },
      body: { question: '¿Llueve?', odds: 'likely' },
    });
    await api('askFateQuestion', {
      params: { adventureId: ADVENTURE_ID },
      body: { question: '¿Llueve?', odds: 'likely' },
      idempotencyKey: 'clave-fija',
    });
    await api('getAdventure', { params: { adventureId: ADVENTURE_ID } });
    await api('updateAdventure', {
      params: { adventureId: ADVENTURE_ID },
      body: { title: 'Otra' },
    });

    const generated = requestOf(fetch, 0).headers.get(IDEMPOTENCY_HEADER);
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestOf(fetch, 1).headers.get(IDEMPOTENCY_HEADER)).toBe('clave-fija');
    expect(requestOf(fetch, 2).headers.get(IDEMPOTENCY_HEADER)).toBeNull();
    expect(requestOf(fetch, 3).headers.get(IDEMPOTENCY_HEADER)).toBeNull();
  });

  it('convierte el ApiError del servidor en ApiClientError', async () => {
    mockFetch(() =>
      json(422, {
        error: {
          code: 'RULE_VIOLATION',
          message: 'La escena ya está cerrada.',
          details: { phase: 'betweenScenes' },
        },
      }),
    );
    const error = await api('getAdventure', { params: { adventureId: ADVENTURE_ID } }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 422,
      code: 'RULE_VIOLATION',
      message: 'La escena ya está cerrada.',
      details: { phase: 'betweenScenes' },
    });
  });

  it('sin cuerpo de error usa el estado HTTP', async () => {
    mockFetch(() => new Response('nope', { status: 404 }));
    await expect(
      api('getAdventure', { params: { adventureId: ADVENTURE_ID } }),
    ).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('un fallo de red es NETWORK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(api('listCampaigns')).rejects.toMatchObject({ status: 0, code: 'NETWORK' });
  });

  it('un 401 en la sesión significa "sin sesión"', async () => {
    mockFetch(() => json(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión.' } }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(client.query(sessionQuery)).resolves.toBeNull();
  });

  it('otros errores de la sesión se propagan', async () => {
    mockFetch(() => json(500, { error: { code: 'INTERNAL', message: 'Boom' } }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(client.query(sessionQuery)).rejects.toMatchObject({ status: 500 });
  });
});
