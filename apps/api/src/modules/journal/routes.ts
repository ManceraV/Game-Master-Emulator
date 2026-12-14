import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import * as journal from './service.ts';

export function registerJournalRoutes(
  app: FastifyInstance,
  db: Database,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  on('listJournal', ({ actor, params }) => journal.listJournal(db, actor, params.adventureId));
  on('createJournalEntry', ({ actor, params, body }) =>
    journal.createJournalEntry(db, actor, params.adventureId, body),
  );
  on('updateJournalEntry', ({ actor, params, body }) =>
    journal.updateJournalEntry(db, actor, params.entryId, body),
  );
  on('deleteJournalEntry', ({ actor, params }) =>
    journal.deleteJournalEntry(db, actor, params.entryId),
  );
}
