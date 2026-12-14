import type { OracleEvent } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import { applyPlayResponse, keys } from '../src/lib/queries.ts';
import { createQueryClient } from '../src/lib/query-client.ts';
import { ADVENTURE_ID, fateEvent, makeState } from './fixtures.ts';

const isStale = (client: ReturnType<typeof createQueryClient>) =>
  client.getQueryState(keys.journal(ADVENTURE_ID))?.isInvalidated ?? false;

describe('applyPlayResponse', () => {
  it('cerrar una escena invalida el diario: el servidor guardó el resumen', () => {
    const client = createQueryClient();
    client.setQueryData(keys.journal(ADVENTURE_ID), { entries: [] });
    const sceneEnd = { ...fateEvent(), kind: 'sceneEnd' } as unknown as OracleEvent;
    applyPlayResponse(client, ADVENTURE_ID, { events: [sceneEnd], state: makeState() });
    expect(isStale(client)).toBe(true);
  });

  it('una pregunta no toca el diario', () => {
    const client = createQueryClient();
    client.setQueryData(keys.journal(ADVENTURE_ID), { entries: [] });
    applyPlayResponse(client, ADVENTURE_ID, { events: [fateEvent()], state: makeState() });
    expect(isStale(client)).toBe(false);
  });
});
