/**
 * Listas múltiples (Multiple Lists, docs/02 §2.6, p. 169): una aventura complicada separa sus hilos
 * y personajes en varias listas con nombre («Ciudad», «Mazmorra»). Solo una por tipo está en uso:
 * de ella salen los eventos al azar y es la que se edita al cerrar la escena.
 */
import { randomUUID } from 'node:crypto';
import { type ListSetBody, type ListSetEvent, MAX_LISTS_PER_KIND } from '@gme/contracts';
import { lists } from '@gme/db';
import * as engine from '@gme/engine';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, notFound, ruleViolation } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { listsInUse, type StoredList } from './adventures.ts';
import {
  currentLists,
  type PlayContext,
  type PlayDeps,
  play,
  push,
  replaceList,
} from './service.ts';
import { protectedThreadIds } from './tracks.ts';

type Body<T extends z.ZodType> = z.output<T>;
type ListSetValue = z.input<typeof ListSetEvent>['value'];

const refOf = (list: StoredList): ListSetValue['lists'][number] => ({
  id: list.id,
  kind: list.kind,
  label: list.label,
  main: list.main,
});

const sameName = (a: string | null, b: string) =>
  a !== null && a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

function listOf(ctx: PlayContext, listId: string): StoredList {
  const found = ctx.storedLists.find((l) => l.id === listId);
  if (!found) throw notFound('La lista');
  return found;
}

function assertNameFree(ctx: PlayContext, kind: engine.ListKind, label: string, except?: string) {
  const taken = ctx.storedLists.some(
    (l) => l.kind === kind && l.id !== except && sameName(l.label, label),
  );
  if (taken) throw conflict(`Ya hay una lista de ese tipo que se llama «${label}».`);
}

/**
 * Pone en uso las listas indicadas y devuelve las que cambian. Va antes de cualquier edición de la
 * jugada: lo que se edite después cae en las nuevas.
 */
export function useLists(ctx: PlayContext, listIds: readonly string[]): StoredList[] {
  const chosen = [...new Set(listIds)].map((id) => listOf(ctx, id));
  if (new Set(chosen.map((l) => l.kind)).size < chosen.length) {
    throw ruleViolation('Solo una lista de cada tipo puede estar en uso.');
  }
  const before = listsInUse(ctx.storedLists, ctx.advanced);
  const switched = chosen.filter((l) => before[l.kind].id !== l.id);
  if (switched.length === 0) return [];
  const next = { ...ctx.advanced.listsInUse };
  for (const list of switched) {
    next[list.kind] = list.id;
    ctx.lists[list.kind] = { kind: list.kind, slots: list.slots };
  }
  ctx.advanced = { ...ctx.advanced, listsInUse: next };
  ctx.patch.advanced = ctx.advanced;
  return switched;
}

/** Deja en el registro el cambio de listas que trae el comienzo de una escena. */
export function pushListsInUse(ctx: PlayContext, switched: readonly StoredList[]): void {
  if (switched.length === 0) return;
  pushSet(
    ctx,
    { op: 'use', listIds: switched.map((l) => l.id) },
    { op: 'use', lists: switched.map(refOf) },
  );
}

function pushSet(
  ctx: PlayContext,
  input: Body<typeof ListSetBody>,
  value: ListSetValue,
  trace: engine.TraceStep[] = [],
): void {
  push(ctx, 'listSet', input, { value, rolls: [], trace });
}

/** Crea, nombra, quita o pone en uso listas, y pasa elementos de una a otra. */
export function updateListSet(
  deps: PlayDeps,
  actor: Actor,
  adventureId: string,
  body: Body<typeof ListSetBody>,
) {
  return play(deps, actor, adventureId, async (ctx) => {
    switch (body.op) {
      case 'create': {
        const created: StoredList[] = body.kinds.map((kind) => {
          assertNameFree(ctx, kind, body.label);
          if (ctx.storedLists.filter((l) => l.kind === kind).length >= MAX_LISTS_PER_KIND) {
            throw conflict(`No caben más de ${String(MAX_LISTS_PER_KIND)} listas de cada tipo.`);
          }
          return { ...engine.createList(kind), id: randomUUID(), label: body.label, main: false };
        });
        await ctx.tx.insert(lists).values(
          created.map((l) => ({
            id: l.id,
            adventureId,
            kind: l.kind,
            label: l.label,
            isDefault: false,
            slots: l.slots.map((s) => ({ ...s })),
          })),
        );
        ctx.storedLists = [...ctx.storedLists, ...created];
        pushSet(ctx, body, { op: 'create', lists: created.map(refOf) });
        return;
      }
      case 'rename': {
        const list = listOf(ctx, body.listId);
        assertNameFree(ctx, list.kind, body.label, list.id);
        await ctx.tx.update(lists).set({ label: body.label }).where(eq(lists.id, list.id));
        pushSet(ctx, body, {
          op: 'rename',
          lists: [refOf({ ...list, label: body.label })],
          previousLabel: list.label,
        });
        return;
      }
      case 'remove': {
        const list = listOf(ctx, body.listId);
        if (list.main) throw conflict('La lista principal no se puede quitar; cámbiale el nombre.');
        if (list.kind === 'threads') assertTracksKeepThread(ctx, list);
        if (listsInUse(ctx.storedLists, ctx.advanced)[list.kind].id === list.id) {
          const main = ctx.storedLists.find((l) => l.kind === list.kind && l.main);
          if (main) useLists(ctx, [main.id]);
        }
        ctx.storedLists = ctx.storedLists.filter((l) => l.id !== list.id);
        await ctx.tx.delete(lists).where(eq(lists.id, list.id));
        pushSet(ctx, body, { op: 'remove', lists: [refOf(list)] });
        return;
      }
      case 'use': {
        const switched = useLists(ctx, body.listIds);
        if (switched.length === 0) throw conflict('Esas listas ya están en uso.');
        pushSet(ctx, body, { op: 'use', lists: switched.map(refOf) });
        return;
      }
      case 'move':
      case 'copy': {
        const { kind } = listOf(ctx, body.fromListId);
        const ofKind = currentLists(ctx, kind);
        const from = ofKind.find((l) => l.id === body.fromListId);
        const to = ofKind.find((l) => l.id === body.toListId);
        if (!from || !to) throw ruleViolation('Las dos listas deben ser del mismo tipo.');
        if (from.id === to.id) throw ruleViolation('Elige otra lista como destino.');
        if (engine.entryCount(from, body.elementId) === 0) throw notFound('El elemento');
        const outcome = engine.transferElement(from, to, body.elementId, {
          copy: body.op === 'copy',
        });
        if (body.op === 'copy' && outcome.value.entries === 0) {
          throw conflict('El elemento ya está en esa lista.');
        }
        if (body.op === 'move') await replaceList(ctx, from.id, outcome.value.from);
        await replaceList(ctx, to.id, outcome.value.to);
        pushSet(
          ctx,
          body,
          { op: body.op, lists: [refOf(from), refOf(to)], entries: outcome.value.entries },
          outcome.trace,
        );
        return;
      }
    }
  });
}

/** Un hilo con marcador abierto no se queda sin lista (p. 138). */
function assertTracksKeepThread(ctx: PlayContext, removed: StoredList): void {
  const guarded = new Set(protectedThreadIds(ctx));
  const all = currentLists(ctx, 'threads');
  const slots = all.find((l) => l.id === removed.id)?.slots ?? [];
  const others = all.filter((l) => l.id !== removed.id);
  const orphan = slots.some(
    (s) =>
      s.elementId !== null &&
      !s.crossedOut &&
      guarded.has(s.elementId) &&
      others.every((l) => engine.entryCount(l, s.elementId ?? '') === 0),
  );
  if (orphan) {
    throw ruleViolation(
      'Esta lista tiene un hilo con un marcador de progreso abierto: pásalo antes a otra lista.',
    );
  }
}
