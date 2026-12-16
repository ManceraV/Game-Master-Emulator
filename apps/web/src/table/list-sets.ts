/**
 * Listas múltiples (docs/02 §2.6, p. 169): qué listas hay de cada tipo, cuál está en uso y cuáles
 * cambian juntas.
 */
import type { TFunction } from 'i18next';
import type { AdventureState, ListKind } from '../lib/types.ts';

export type NamedList = AdventureState['allLists'][number];

export const LIST_KINDS = ['threads', 'characters', 'features'] as const;

export const listsOfKind = (state: AdventureState, kind: ListKind): NamedList[] =>
  state.allLists.filter((l) => l.kind === kind);

/** Tipos con más de una lista: los únicos en los que hay algo que elegir. */
export const kindsWithSeveral = (state: AdventureState): ListKind[] =>
  LIST_KINDS.filter((kind) => listsOfKind(state, kind).length > 1);

export const listTitle = (list: Pick<NamedList, 'label'>, t: TFunction): string =>
  list.label ?? t('listSets.main');

const sameName = (a: string | null, b: string | null): boolean =>
  a === null || b === null ? a === b : a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;

/** Las listas de otros tipos que se llaman igual: «Mazmorra» de Hilos y «Mazmorra» de Personajes. */
export const namesakes = (state: AdventureState, list: NamedList): NamedList[] =>
  state.allLists.filter((l) => l.kind !== list.kind && sameName(l.label, list.label));

/** Ids que hay que poner en uso al elegir una lista: ella y las que se llaman igual. */
export const idsToUse = (state: AdventureState, list: NamedList): string[] =>
  [list, ...namesakes(state, list)].filter((l) => !l.inUse).map((l) => l.id);

/** ¿Está el elemento en otra lista de su tipo, además de la que está en uso? */
export const isOnOtherLists = (state: AdventureState, kind: ListKind, elementId: string): boolean =>
  listsOfKind(state, kind).some(
    (l) => !l.inUse && l.slots.some((s) => s.elementId === elementId && !s.crossedOut),
  );
