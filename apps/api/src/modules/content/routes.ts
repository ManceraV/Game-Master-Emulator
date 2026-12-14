import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import type { MeaningCatalog } from './catalog.ts';

export function registerContentRoutes(
  app: FastifyInstance,
  catalog: MeaningCatalog,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  on('meaningTables', ({ actor }) =>
    Promise.resolve({ tables: catalog.list(), defaults: catalog.defaults(actor.locale) }),
  );
}
