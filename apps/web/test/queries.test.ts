import type { OracleEvent } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import { applyPlayResponse, eventsQuery, flattenEvents, keys } from '../src/lib/queries.ts';
import { createQueryClient } from '../src/lib/query-client.ts';
import { ADVENTURE_ID, backtrackEvent, fateEvent, makeState } from './fixtures.ts';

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

  it('volver atrás marca lo deshecho al momento y vuelve a pedir el registro y el diario', () => {
    const client = createQueryClient();
    const at = (seq: number) => fateEvent({ id: `e${seq}`, seq });
    client.setQueryData(keys.journal(ADVENTURE_ID), { entries: [] });
    client.setQueryData(keys.events(ADVENTURE_ID), {
      pages: [{ events: [at(3), at(4), at(5)], nextCursor: null }],
      pageParams: [undefined],
    });
    const back = backtrackEvent({ seq: 6, fromSeq: 4, reason: 'No entré solo' });
    applyPlayResponse(client, ADVENTURE_ID, { events: [back], state: makeState() });
    const events = flattenEvents(client.getQueryData(eventsQuery(ADVENTURE_ID).queryKey));
    expect(events.map((e) => [e.seq, e.retconnedBy?.reason ?? null])).toEqual([
      [3, null],
      [4, 'No entré solo'],
      [5, 'No entré solo'],
      [6, null],
    ]);
    expect(isStale(client)).toBe(true);
    expect(client.getQueryState(keys.events(ADVENTURE_ID))?.isInvalidated).toBe(true);
  });
});
