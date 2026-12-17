/**
 * Descansos y daño fuera de combate de The One Ring en la Mesa (docs/07 §5). «Descansar» enseña antes
 * de confirmar lo que recupera cada héroe y deja gastar Comunidad en Esperanza; «Daño» tira por el
 * frío, una caída, el fuego, la asfixia o el veneno. El resultado sale en su tarjeta.
 */
import { recoveredText } from '@gme/content';
import {
  heroVirtueIds,
  takeRest,
  TOR_HARM_LEVELS,
  TOR_HARM_SOURCES,
  TOR_RESTS,
  type TorHarmLevel,
  type TorHarmSource,
  type TorRest,
} from '@gme/engine';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Dialog, TextField } from '../../components/ui.tsx';
import type { TorCompany } from '../../lib/types.ts';
import { OptionCard, Stepper, useTorNames } from '../../tor/ui.tsx';
import { HeroPicker, type TorRun } from './tor-tools.tsx';

const ignore = () => undefined;

interface PanelProps {
  open: boolean;
  onClose: () => void;
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}
type FormProps = Omit<PanelProps, 'open' | 'onClose'> & { onDone: () => void };

function Panel({
  open,
  onClose,
  title,
  children,
}: Pick<PanelProps, 'open' | 'onClose'> & { title: string; children: ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose} placement="side" title={title}>
      {children}
    </Dialog>
  );
}

// ── Descansar ──────────────────────────────────────────────────────────────

export function RestDialog({ open, onClose, ...props }: PanelProps) {
  const { t } = useTranslation();
  const { company } = props;
  const blocked = company.combat
    ? t('tor.rest.inCombat')
    : company.fellowshipPhase
      ? t('tor.rest.inFellowship')
      : company.heroes.length === 0
        ? t('tor.roll.noHeroes')
        : null;
  return (
    <Panel open={open} onClose={onClose} title={t('tor.rest.title')}>
      {blocked ? (
        <p className="text-sm text-muted">{blocked}</p>
      ) : (
        <RestForm {...props} onDone={onClose} />
      )}
    </Panel>
  );
}

function RestForm({ company, adventureId, run, pending, onDone }: FormProps) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const [kind, setKind] = useState<TorRest>('short');
  const [sheltered, setSheltered] = useState(false);
  const [spend, setSpend] = useState<Readonly<Record<string, number>>>({});
  const refuge = kind === 'prolonged' && sheltered;
  // Lo elegido, recortado a lo que cabe: la Compañía puede cambiar con el panel abierto.
  let left = company.fellowship.current;
  const fellowship: Record<string, number> = {};
  for (const hero of company.heroes) {
    const room = Math.max(0, hero.sheet.maxHope - hero.state.hope);
    const points = Math.min(spend[hero.id] ?? 0, room, left);
    if (points > 0) fellowship[hero.id] = points;
    left -= points;
  }
  // Un descanso no tira dados: el motor dice ya lo que va a pasar.
  const preview = takeRest({
    kind,
    refuge,
    fellowship,
    heroes: company.heroes.map((h) => ({
      id: h.id,
      name: h.name,
      strength: h.sheet.attributes.strength,
      wisdom: h.state.wisdom,
      virtues: heroVirtueIds(h.build, h.advancement, h.state),
      endurance: h.state.endurance,
      maxEndurance: h.sheet.maxEndurance,
      hope: h.state.hope,
      maxHope: h.sheet.maxHope,
      fatigue: h.state.fatigue,
      wounded: h.state.wounded,
    })),
  }).value;
  const canSpend = company.heroes.some((h) => h.state.hope < h.sheet.maxHope);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torRest', {
          params: { adventureId },
          body: { kind, refuge, fellowship },
        }).then(onDone, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.rest.explain')}</p>
      <div role="radiogroup" aria-label={t('tor.rest.kind')} className="grid gap-2 sm:grid-cols-2">
        {TOR_RESTS.map((k) => (
          <OptionCard
            key={k}
            selected={kind === k}
            onSelect={() => {
              setKind(k);
            }}
            title={name('rests', k)}
          >
            {description('rests', k)}
          </OptionCard>
        ))}
      </div>
      {kind === 'prolonged' ? (
        <Checkbox
          label={t('tor.rest.refuge')}
          hint={t('tor.rest.refugeHint')}
          checked={sheltered}
          onChange={(e) => {
            setSheltered(e.target.checked);
          }}
        />
      ) : null}
      {canSpend && company.fellowship.current > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t('tor.rest.fellowship')}</legend>
          <p className="text-xs text-muted">{t('tor.rest.fellowshipHint', { count: left })}</p>
          {company.heroes
            .filter((h) => h.state.hope < h.sheet.maxHope)
            .map((h) => {
              const points = fellowship[h.id] ?? 0;
              return (
                <Stepper
                  key={h.id}
                  label={h.name}
                  value={points}
                  max={Math.min(h.sheet.maxHope - h.state.hope, points + left)}
                  onChange={(next) => {
                    setSpend({ ...fellowship, [h.id]: next });
                  }}
                />
              );
            })}
        </fieldset>
      ) : null}
      <div
        aria-live="polite"
        className="rounded-lg border border-accent/50 bg-accent/5 px-3 py-2 text-sm"
      >
        <p className="font-semibold">{t('tor.rest.preview')}</p>
        <ul className="flex flex-col gap-0.5">
          {preview.heroes.map((h) => (
            <li key={h.heroId}>
              {h.heroName}: {recoveredText(h, locale)}
            </li>
          ))}
        </ul>
      </div>
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.rest.submit')}
      </Button>
    </form>
  );
}

// ── Daño fuera de combate ──────────────────────────────────────────────────

export function HarmDialog({ open, onClose, ...props }: PanelProps) {
  const { t } = useTranslation();
  return (
    <Panel open={open} onClose={onClose} title={t('tor.harm.title')}>
      {props.company.heroes.length === 0 ? (
        <p className="text-sm text-muted">{t('tor.roll.noHeroes')}</p>
      ) : (
        <HarmForm {...props} onDone={onClose} />
      )}
    </Panel>
  );
}

function HarmForm({ company, adventureId, run, pending, onDone }: FormProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const [heroId, setHeroId] = useState(company.heroes[0]?.id ?? '');
  const [source, setSource] = useState<TorHarmSource>('falling');
  const [level, setLevel] = useState<TorHarmLevel>('moderate');
  const [note, setNote] = useState('');
  const hero = company.heroes.find((h) => h.id === heroId) ?? company.heroes[0];
  if (!hero) return null;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torHarm', {
          params: { adventureId },
          body: {
            heroId: hero.id,
            source,
            level,
            ...(note.trim() ? { note: note.trim() } : {}),
          },
        }).then(onDone, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.harm.explain')}</p>
      <HeroPicker company={company} value={hero.id} onChange={setHeroId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('tor.harm.source')}</legend>
        <div role="radiogroup" aria-label={t('tor.harm.source')} className="flex flex-wrap gap-2">
          {TOR_HARM_SOURCES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={source === s}
              onClick={() => {
                setSource(s);
              }}
              className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
            >
              {name('harmSources', s)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{description('harmSources', source)}</p>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('tor.harm.level')}</legend>
        <div role="radiogroup" aria-label={t('tor.harm.level')} className="flex flex-wrap gap-2">
          {TOR_HARM_LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={level === l}
              onClick={() => {
                setLevel(l);
              }}
              className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
            >
              {name('harmLevels', l)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{description('harmLevels', level)}</p>
      </fieldset>
      <TextField
        label={t('tor.harm.note')}
        placeholder={t('tor.harm.notePlaceholder')}
        value={note}
        maxLength={300}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      <p className="text-sm">
        {t('tor.harm.now', {
          name: hero.name,
          value: hero.state.endurance,
          max: hero.sheet.maxEndurance,
        })}
      </p>
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.harm.submit')}
      </Button>
    </form>
  );
}
