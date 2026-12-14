import { label } from '@gme/content';
import { EVENT_FOCI, ODDS, type Odds } from '@gme/engine';
import { type SubmitEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, SelectField, Tabs, TextArea, TextField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import type { CallArgs } from '../lib/api.ts';
import type { PlayName } from '../lib/queries.ts';
import type { AdventureState, ListKind, MeaningTables, PlayResponse } from '../lib/types.ts';
import { type ElementName, liveElements } from './event-helpers.ts';

export type PlayRunner = <N extends PlayName>(name: N, args: CallArgs<N>) => Promise<PlayResponse>;

export type DialogKind = 'event' | 'meaning' | 'npc' | 'list' | 'dice' | 'element';

export interface ElementDraft {
  list: ListKind;
  name: string;
}

interface CommonProps {
  state: AdventureState;
  run: PlayRunner;
  pending: boolean;
  onDone: () => void;
}

function OddsSelect({ value, onChange }: { value: Odds; onChange: (odds: Odds) => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <SelectField
      label={t('table.question.odds')}
      value={value}
      onChange={(e) => {
        const odds = ODDS.find((o) => o === e.target.value);
        if (odds) onChange(odds);
      }}
    >
      {ODDS.map((o) => (
        <option key={o} value={o}>
          {label('odds', o, locale)}
        </option>
      ))}
    </SelectField>
  );
}

function TableOptions({ tables }: { tables: MeaningTables | undefined }) {
  const locale = useLocale();
  if (!tables) return null;
  return (
    <>
      {(['actions', 'descriptions', 'elements'] as const).map((family) => {
        const items = tables.tables.filter((t) => t.family === family);
        if (items.length === 0) return null;
        return (
          <optgroup key={family} label={label('meaningFamily', family, locale)}>
            {items.map((table) => (
              <option key={table.id} value={table.id}>
                {table.name}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

function Intro({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-muted">{children}</p>;
}

function SubmitRow({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="primary" className="self-end" disabled={pending}>
      {children}
    </Button>
  );
}

function EventForm({
  state,
  run,
  pending,
  onDone,
  tables,
}: CommonProps & { tables: MeaningTables | undefined }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [context, setContext] = useState('');
  const [focus, setFocus] = useState('');
  const [tableId, setTableId] = useState(tables?.defaults.actions ?? '');
  const foci = EVENT_FOCI.filter(
    (f) => f !== 'adventureFeature' || state.ruleSettings.preparedAdventure.enabled,
  );

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const chosen = foci.find((f) => f === focus);
    void run('generateRandomEvent', {
      params: { adventureId: state.adventure.id },
      body: {
        ...(context.trim() ? { context: context.trim() } : {}),
        ...(chosen && state.canChooseFocus ? { focus: chosen } : {}),
        ...(tableId ? { meaningTableId: tableId } : {}),
      },
    }).then(onDone, () => undefined);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Intro>{t('table.dialogs.event.intro')}</Intro>
      <TextArea
        data-autofocus
        label={t('table.dialogs.event.context')}
        placeholder={t('table.dialogs.event.contextPlaceholder')}
        value={context}
        maxLength={1000}
        onChange={(e) => {
          setContext(e.target.value);
        }}
      />
      {state.canChooseFocus ? (
        <SelectField
          label={t('table.dialogs.event.focus')}
          hint={t('table.dialogs.event.focusHint')}
          value={focus}
          onChange={(e) => {
            setFocus(e.target.value);
          }}
        >
          <option value="">{t('table.dialogs.event.focusRandom')}</option>
          {foci.map((f) => (
            <option key={f} value={f}>
              {label('focus', f, locale)}
            </option>
          ))}
        </SelectField>
      ) : null}
      {tables ? (
        <SelectField
          label={t('table.dialogs.event.table')}
          hint={t('table.dialogs.event.tableHint')}
          value={tableId}
          onChange={(e) => {
            setTableId(e.target.value);
          }}
        >
          <TableOptions tables={tables} />
        </SelectField>
      ) : null}
      <SubmitRow pending={pending}>{t('table.dialogs.event.submit')}</SubmitRow>
    </form>
  );
}

function MeaningForm({
  state,
  run,
  pending,
  onDone,
  tables,
  initialTableId,
}: CommonProps & { tables: MeaningTables | undefined; initialTableId?: string }) {
  const { t } = useTranslation();
  const [tableId, setTableId] = useState(initialTableId ?? tables?.defaults.actions ?? '');
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!tableId) return;
    void run('rollMeaning', {
      params: { adventureId: state.adventure.id },
      body: { tableId },
    }).then(onDone, () => undefined);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Intro>{t('table.dialogs.meaning.intro')}</Intro>
      <SelectField
        data-autofocus
        label={t('table.dialogs.meaning.table')}
        hint={t('table.dialogs.meaning.tableHint')}
        value={tableId}
        onChange={(e) => {
          setTableId(e.target.value);
        }}
      >
        <TableOptions tables={tables} />
      </SelectField>
      <SubmitRow pending={pending || !tableId}>{t('table.dialogs.meaning.submit')}</SubmitRow>
    </form>
  );
}

function NpcForm({
  state,
  run,
  pending,
  onDone,
  elementName,
}: CommonProps & { elementName: ElementName }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'behavior' | 'statistic'>('behavior');
  const [npc, setNpc] = useState('');
  const [action, setAction] = useState('');
  const [statistic, setStatistic] = useState('');
  const [expected, setExpected] = useState('10');
  const [odds, setOdds] = useState<Odds>('fiftyFifty');
  const npcs = liveElements(state.lists.characters);
  const params = { adventureId: state.adventure.id };
  const npcPart = npc ? { npcElementId: npc } : {};

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const request =
      tab === 'behavior'
        ? action.trim()
          ? run('npcBehavior', {
              params,
              body: { ...npcPart, expectedAction: action.trim(), odds },
            })
          : null
        : statistic.trim() && Number.isFinite(Number(expected))
          ? run('npcStatistic', {
              params,
              body: {
                ...npcPart,
                statistic: statistic.trim(),
                expectedValue: Number(expected),
                odds,
              },
            })
          : null;
    void request?.then(onDone, () => undefined);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Intro>{t('table.dialogs.npc.intro')}</Intro>
      <Tabs
        label={t('table.dialogs.npc.title')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'behavior', label: t('table.dialogs.npc.behavior') },
          { id: 'statistic', label: t('table.dialogs.npc.statistic') },
        ]}
      />
      <SelectField
        label={t('table.dialogs.npc.npc')}
        value={npc}
        onChange={(e) => {
          setNpc(e.target.value);
        }}
      >
        <option value="">{t('table.dialogs.npc.anyNpc')}</option>
        {npcs.map((id) => (
          <option key={id} value={id}>
            {elementName(id) ?? id}
          </option>
        ))}
      </SelectField>
      {tab === 'behavior' ? (
        <TextField
          label={t('table.dialogs.npc.expectedAction')}
          placeholder={t('table.dialogs.npc.expectedActionPlaceholder')}
          value={action}
          maxLength={500}
          required
          onChange={(e) => {
            setAction(e.target.value);
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('table.dialogs.npc.statistic_name')}
            placeholder={t('table.dialogs.npc.statisticPlaceholder')}
            value={statistic}
            maxLength={100}
            required
            onChange={(e) => {
              setStatistic(e.target.value);
            }}
          />
          <TextField
            label={t('table.dialogs.npc.expectedValue')}
            type="number"
            value={expected}
            required
            onChange={(e) => {
              setExpected(e.target.value);
            }}
          />
        </div>
      )}
      <OddsSelect value={odds} onChange={setOdds} />
      <SubmitRow pending={pending}>{t('table.dialogs.npc.submit')}</SubmitRow>
    </form>
  );
}

function ListForm({ state, run, pending, onDone }: CommonProps) {
  const { t } = useTranslation();
  const [list, setList] = useState<ListKind>('threads');
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    void run('rollOnList', { params: { adventureId: state.adventure.id }, body: { list } }).then(
      onDone,
      () => undefined,
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Intro>{t('table.dialogs.list.intro')}</Intro>
      <SelectField
        data-autofocus
        label={t('table.dialogs.list.which')}
        value={list}
        onChange={(e) => {
          setList(
            e.target.value === 'characters'
              ? 'characters'
              : e.target.value === 'features'
                ? 'features'
                : 'threads',
          );
        }}
      >
        <option value="threads">{t('table.lists.threads')}</option>
        <option value="characters">{t('table.lists.characters')}</option>
        {liveElements(state.lists.features).length > 0 ? (
          <option value="features">{t('table.lists.features')}</option>
        ) : null}
      </SelectField>
      <SubmitRow pending={pending}>{t('table.dialogs.list.submit')}</SubmitRow>
    </form>
  );
}

function DiceForm({ state, run, pending, onDone }: CommonProps) {
  const { t } = useTranslation();
  const [expression, setExpression] = useState('');
  const [what, setWhat] = useState('');
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!expression.trim()) return;
    void run('rollDice', {
      params: { adventureId: state.adventure.id },
      body: { expression: expression.trim(), ...(what.trim() ? { label: what.trim() } : {}) },
    }).then(onDone, () => undefined);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Intro>{t('table.dialogs.dice.intro')}</Intro>
      <TextField
        data-autofocus
        label={t('table.dialogs.dice.expression')}
        hint={t('table.dialogs.dice.expressionHint')}
        placeholder={t('table.dialogs.dice.expressionPlaceholder')}
        value={expression}
        maxLength={100}
        required
        className="font-mono"
        onChange={(e) => {
          setExpression(e.target.value);
        }}
      />
      <TextField
        label={t('table.dialogs.dice.label')}
        placeholder={t('table.dialogs.dice.labelPlaceholder')}
        value={what}
        maxLength={100}
        onChange={(e) => {
          setWhat(e.target.value);
        }}
      />
      <SubmitRow pending={pending}>{t('table.dialogs.dice.submit')}</SubmitRow>
    </form>
  );
}

function ElementForm({
  state,
  run,
  pending,
  onDone,
  draft,
}: CommonProps & { draft: ElementDraft }) {
  const { t } = useTranslation();
  const [list, setList] = useState<ListKind>(draft.list);
  const [name, setName] = useState(draft.name.slice(0, 200));
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    void run('updateList', {
      params: { adventureId: state.adventure.id },
      body: { op: 'create', list, name: name.trim() },
    }).then(onDone, () => undefined);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <SelectField
        label={t('table.dialogs.element.list')}
        value={list}
        onChange={(e) => {
          setList(
            e.target.value === 'characters'
              ? 'characters'
              : e.target.value === 'features'
                ? 'features'
                : 'threads',
          );
        }}
      >
        <option value="threads">{t('table.lists.threads')}</option>
        <option value="characters">{t('table.lists.characters')}</option>
        <option value="features">{t('table.lists.features')}</option>
      </SelectField>
      <TextField
        data-autofocus
        label={t('table.dialogs.element.name')}
        value={name}
        maxLength={200}
        required
        onChange={(e) => {
          setName(e.target.value);
        }}
      />
      <SubmitRow pending={pending}>{t('app.add')}</SubmitRow>
    </form>
  );
}

const TITLES = {
  event: 'table.dialogs.event.title',
  meaning: 'table.dialogs.meaning.title',
  npc: 'table.dialogs.npc.title',
  list: 'table.dialogs.list.title',
  dice: 'table.dialogs.dice.title',
  element: 'table.dialogs.element.title',
} as const satisfies Record<DialogKind, string>;

export function PlayDialogs({
  open,
  onClose,
  state,
  run,
  pending,
  tables,
  elementName,
  elementDraft,
  meaningTableId,
}: {
  open: DialogKind | null;
  onClose: () => void;
  state: AdventureState;
  run: PlayRunner;
  pending: boolean;
  tables: MeaningTables | undefined;
  elementName: ElementName;
  elementDraft: ElementDraft;
  meaningTableId?: string;
}) {
  const { t } = useTranslation();
  const common: CommonProps = { state, run, pending, onDone: onClose };
  return (
    <Dialog open={open !== null} onClose={onClose} title={open ? t(TITLES[open]) : ''}>
      {open === 'event' ? <EventForm {...common} tables={tables} /> : null}
      {open === 'meaning' ? (
        <MeaningForm
          {...common}
          tables={tables}
          {...(meaningTableId ? { initialTableId: meaningTableId } : {})}
        />
      ) : null}
      {open === 'npc' ? <NpcForm {...common} elementName={elementName} /> : null}
      {open === 'list' ? <ListForm {...common} /> : null}
      {open === 'dice' ? <DiceForm {...common} /> : null}
      {open === 'element' ? <ElementForm {...common} draft={elementDraft} /> : null}
    </Dialog>
  );
}
