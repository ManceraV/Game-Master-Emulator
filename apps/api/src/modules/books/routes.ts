/** Rutas de las aventuras pre-hechas (D35): la biblioteca y la aventura en curso. */
import { API_PREFIX, BOOK_IMAGE_PATH, BookImageParams } from '@gme/contracts';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { unauthenticated } from '../../http/errors.ts';
import { deleteBook, listBooks, replaceBook, uploadBook } from './library.ts';
import * as books from './play.ts';

export function registerBookRoutes(
  app: FastifyInstance,
  deps: books.BookDeps,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  const { db } = deps.play;

  on('listBooks', ({ actor }) => listBooks(db, actor));
  on('uploadBook', ({ actor, body }) => uploadBook(db, actor, body.file));
  on('replaceBook', ({ actor, params, body }) => replaceBook(db, actor, params.bookId, body.file));
  on('deleteBook', ({ actor, params }) => deleteBook(db, actor, params.bookId));

  on('getBookPlay', ({ actor, params }) => books.bookPlay(db, actor, params.adventureId));
  on('getBookNotes', ({ actor, params }) => books.bookNotes(db, actor, params.adventureId));
  on('moveBook', async ({ actor, params: { adventureId }, body }) => {
    await books.moveBook(deps, actor, adventureId, body.to);
    return books.bookPlay(db, actor, adventureId);
  });
  on('openClue', async ({ actor, params: { adventureId, key }, body }) => {
    await books.openClue(deps, actor, adventureId, key, body.result);
    return books.bookPlay(db, actor, adventureId);
  });
  on('rollBookTable', async ({ actor, params: { adventureId, key } }) => {
    await books.rollBookTable(deps, actor, adventureId, key);
    return books.bookPlay(db, actor, adventureId);
  });
  on('startBookCombat', async ({ actor, params: { adventureId, key }, body }) => {
    await books.startBookCombat(deps, actor, adventureId, key, body);
    return books.bookPlay(db, actor, adventureId);
  });
  on('startBookJourney', ({ actor, params }) =>
    books.startBookJourney(deps, actor, params.adventureId, params.key),
  );
  on('startBookCouncil', async ({ actor, params: { adventureId, key } }) => {
    await books.startBookCouncil(deps, actor, adventureId, key);
    return books.bookPlay(db, actor, adventureId);
  });

  // Mapas del GM. No se guardan en el navegador: una versión nueva puede cambiarlos.
  app.get(
    API_PREFIX + BOOK_IMAGE_PATH,
    { schema: { hide: true, params: BookImageParams } },
    async (request, reply) => {
      const actor = await endpointDeps.authenticate(request);
      if (!actor) throw unauthenticated();
      const { adventureId, key } = BookImageParams.parse(request.params);
      const { image, mime } = await books.gmImage(db, actor, adventureId, key);
      return reply
        .header('content-type', mime)
        .header('cache-control', 'private, no-store')
        .send(Buffer.from(image.buffer, image.byteOffset, image.byteLength));
    },
  );
}
