/**
 * Listas múltiples en la Mesa (docs/02 §2.6, p. 169): elegir la que está en uso, gestionarlas en un
 * diálogo y escoger las de la escena siguiente.
 */
import type { ListSetBody } from '@gme/contracts';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  ActionsMenu,
  Badge,
  Button,
  Checkbox,
  cx,
  Dialog,
  type MenuAction,
  SelectField,
  TextField,
  WeightDots,
} from '../components/ui.tsx';
import type { AdventureState, ListKind } from '../lib/types.ts';
import { type ElementName, entryCount, liveElements } from './event-helpers.ts';
import {
  idsToUse,
  kindsWithSeveral,
  LIST_KINDS,
  listsOfKind,
  listTitle,
  type NamedList,
  namesakes,
} from './list-sets.ts';

export type ListSetRequest = z.input<typeof ListSetBody>;
export type ListSetRunner = (body: ListSetRequest) => Promise<unknown>;

/** Botones para poner en uso una de las listas del tipo; no se muestra si solo hay una. */
export function ListPicker({
  state,
  kind,
  onUse,
  disabled = false,
}: {
  state: AdventureState;
  kind: ListKind;
  onUse: (listIds: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const all = listsOfKind(state, kind);
  if (all.length < 2) return null;
  return (
    <div
      role="group"
      aria-label={t('listSets.inUseOf', { list: t(`table.lists.${kind}`) })}
      className="flex flex-wrap gap-1"
    >
      {all.map((list) => (
        <button
          key={list.id}
          type="button"
          aria-pressed={list.inUse}
          disabled={disabled}
          onClick={() => {
            if (!list.inUse) onUse(idsToUse(state, list));
          }}
          className={cx(
            'max-w-full truncate rounded-md border px-2 py-0.5 text-xs',
            list.inUse
              ? 'border-accent bg-raised font-medium text-ink'
              : 'border-line text-muted hover:text-ink',
          )}
        >
          {listTitle(list, t)}
        </button>
      ))}
    </div>
  );
}

type Chosen = Partial<Record<ListKind, string>>;

/** Las listas de la escena siguiente: solo aparece si hay algo que elegir. */
export function useSceneLists(state: AdventureState | undefined) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<Chosen>({});
  const kinds = state ? kindsWithSeveral(state) : [];
  const valueOf = (kind: ListKind): string => {
    const all = state ? listsOfKind(state, kind) : [];
    return (all.find((l) => l.id === chosen[kind]) ?? all.find((l) => l.inUse))?.id ?? '';
  };
  const choose = (kind: ListKind, listId: string) => {
    if (!state) return;
    const list = state.allLists.find((l) => l.id === listId);
    if (!list) return;
    // Las que se llaman igual acompañan, salvo las que ya se eligieron a mano.
    const follow = namesakes(state, list).filter((l) => chosen[l.kind] === undefined);
    setChosen({
      ...chosen,
      ...Object.fromEntries(follow.map((l) => [l.kind, l.id])),
      [kind]: listId,
    });
  };
  const inUse = new Set(state?.allLists.filter((l) => l.inUse).map((l) => l.id) ?? []);
  const changed = kinds.map(valueOf).filter((id) => id !== '' && !inUse.has(id));

  const field =
    state && kinds.length > 0 ? (
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{t('listSets.sceneTitle')}</legend>
        <p className="text-xs text-muted">{t('listSets.sceneHint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {kinds.map((kind) => (
            <SelectField
              key={kind}
              label={t(`table.lists.${kind}`)}
              value={valueOf(kind)}
              onChange={(e) => {
                choose(kind, e.target.value);
              }}
            >
              {listsOfKind(state, kind).map((list) => (
                <option key={list.id} value={list.id}>
                  {listTitle(list, t)}
                </option>
              ))}
            </SelectField>
          ))}
        </div>
      </fieldset>
    ) : null;

  return {
    field,
    useLists: changed,
    reset: () => {
      setChosen({});
    },
  };
}

function NewLists({
  state,
  run,
  pending,
}: {
  state: AdventureState;
  run: ListSetRunner;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const showFeatures =
    state.ruleSettings.preparedAdventure.enabled ||
    listsOfKind(state, 'features').some((l) => liveElements(l).length > 0);
  const offered = LIST_KINDS.filter((kind) => kind !== 'features' || showFeatures);
  const [label, setLabel] = useState('');
  const [kinds, setKinds] = useState<readonly ListKind[]>(['threads', 'characters']);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!label.trim() || kinds.length === 0) return;
    void run({ op: 'create', kinds: [...kinds], label: label.trim() }).then(
      () => {
        setLabel('');
      },
      () => undefined,
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border border-line p-3">
      <TextField
        label={t('listSets.newName')}
        placeholder={t('listSets.newPlaceholder')}
        value={label}
        maxLength={40}
        required
        onChange={(e) => {
          setLabel(e.target.value);
        }}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {offered.map((kind) => (
          <Checkbox
            key={kind}
            label={t(`table.lists.${kind}`)}
            checked={kinds.includes(kind)}
            onChange={(e) => {
              setKinds(e.target.checked ? [...kinds, kind] : kinds.filter((k) => k !== kind));
            }}
          />
        ))}
        <Button
          type="submit"
          size="sm"
          variant="primary"
          className="ml-auto"
          disabled={pending || !label.trim() || kinds.length === 0}
        >
          {t('listSets.create')}
        </Button>
      </div>
    </form>
  );
}

function ListCard({
  list,
  others,
  state,
  elementName,
  run,
  pending,
}: {
  list: NamedList;
  others: readonly NamedList[];
  state: AdventureState;
  elementName: ElementName;
  run: ListSetRunner;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'view' | 'rename' | 'remove'>('view');
  const [label, setLabel] = useState(list.label ?? '');
  const title = listTitle(list, t);
  const ids = liveElements(list);
  const send = (body: ListSetRequest) => {
    void run(body).then(
      () => {
        setMode('view');
      },
      () => undefined,
    );
  };
  const listActions: MenuAction[] = [
    {
      label: t('listSets.rename'),
      run: () => {
        setLabel(list.label ?? '');
        setMode('rename');
      },
    },
    ...(list.main
      ? []
      : [
          {
            label: t('listSets.remove'),
            danger: true,
            run: () => {
              setMode('remove');
            },
          },
        ]),
  ];
  const elementActions = (elementId: string): MenuAction[] => [
    ...others.map((to) => ({
      label: t('listSets.moveTo', { list: listTitle(to, t) }),
      run: () => {
        send({ op: 'move', elementId, fromListId: list.id, toListId: to.id });
      },
    })),
    ...others
      .filter((to) => entryCount(to, elementId) === 0)
      .map((to) => ({
        label: t('listSets.copyTo', { list: listTitle(to, t) }),
        run: () => {
          send({ op: 'copy', elementId, fromListId: list.id, toListId: to.id });
        },
      })),
  ];

  return (
    <li
      aria-label={title}
      className={cx(
        'flex flex-col gap-2 rounded-lg border p-3',
        list.inUse ? 'border-accent' : 'border-line',
      )}
    >
      {mode === 'rename' ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event: SubmitEvent) => {
            event.preventDefault();
            if (label.trim()) send({ op: 'rename', listId: list.id, label: label.trim() });
          }}
        >
          <TextField
            className="flex-1"
            label={t('listSets.name')}
            value={label}
            maxLength={40}
            required
            autoFocus
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
          <Button type="submit" size="sm" variant="primary" disabled={pending || !label.trim()}>
            {t('app.save')}
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <h4 className="min-w-0 flex-1 truncate font-medium">{title}</h4>
          {list.inUse ? (
            <Badge>{t('listSets.inUse')}</Badge>
          ) : (
            <Button
              size="sm"
              disabled={pending}
              aria-label={t('listSets.useNamed', { list: title })}
              onClick={() => {
                send({ op: 'use', listIds: idsToUse(state, list) });
              }}
            >
              {t('listSets.use')}
            </Button>
          )}
          <ActionsMenu label={t('listSets.actions', { list: title })} actions={listActions} />
        </div>
      )}
      {mode === 'remove' ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p className="w-full text-muted">
            {ids.length > 0
              ? t('listSets.removeWarning', { count: ids.length })
              : t('listSets.removeEmpty')}
          </p>
          <Button
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() => {
              send({ op: 'remove', listId: list.id });
            }}
          >
            {t('listSets.removeConfirm', { list: title })}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setMode('view');
            }}
          >
            {t('app.cancel')}
          </Button>
        </div>
      ) : null}
      {ids.length === 0 ? (
        <p className="text-sm text-muted">{t('listSets.empty')}</p>
      ) : (
        <ul className="flex flex-col">
          {ids.map((id) => {
            const name = elementName(id) ?? t('table.cards.unknownElement');
            const count = entryCount(list, id);
            return (
              <li key={id} className="flex items-center gap-2 py-0.5">
                <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                <WeightDots count={count} label={t('table.entries', { count })} />
                <ActionsMenu
                  label={t('listSets.elementActions', { name })}
                  actions={elementActions(id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** Crear, nombrar, quitar y llenar las listas de la aventura. */
export function ListSetsDialog({
  open,
  onClose,
  state,
  elementName,
  run,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  state: AdventureState;
  elementName: ElementName;
  run: ListSetRunner;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const kinds = kindsWithSeveral(state);
  return (
    <Dialog open={open} onClose={onClose} title={t('listSets.title')}>
      <div className="flex flex-col gap-5">
        <p className="text-sm leading-relaxed text-muted">{t('listSets.intro')}</p>
        <NewLists state={state} run={run} pending={pending} />
        {kinds.length > 0 ? <p className="text-xs text-muted">{t('listSets.linkedHint')}</p> : null}
        {kinds.map((kind) => {
          const all = listsOfKind(state, kind);
          return (
            <section
              key={kind}
              aria-label={t(`table.lists.${kind}`)}
              className="flex flex-col gap-2"
            >
              <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
                {t(`table.lists.${kind}`)}
              </h3>
              <ul className="flex flex-col gap-2">
                {all.map((list) => (
                  <ListCard
                    key={list.id}
                    list={list}
                    others={all.filter((l) => l.id !== list.id)}
                    state={state}
                    elementName={elementName}
                    run={run}
                    pending={pending}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}
