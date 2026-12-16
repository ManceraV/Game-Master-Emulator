/**
 * Sombra y locura de The One Ring en la Mesa (docs/07 §Locura): el aviso de quien está al borde de
 * la locura y el panel «Sombra» de cada héroe. Muestra su Sombra frente a la Esperanza máxima, su
 * Senda y sus Defectos; permite endurecer la voluntad y jugar el ataque de locura (la mesa lo narra y
 * lo confirma con un botón). Si el héroe cae ante la Sombra, o termina la Fase de Aventuras al borde,
 * ofrece retirarlo o crear a su heredero: la app nunca borra a nadie por su cuenta.
 */
import {
  atMadness,
  BOUT_FOR_SOURCE,
  shadowPathComplete,
  TOR_CALLING_DATA,
  TOR_HEIR_READY,
  TOR_MADNESS_SOURCES,
  TOR_SHADOW_PATH_STEPS,
  type TorMadnessSource,
} from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, cx, Dialog, TextArea } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { api } from '../../lib/api.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import { keys } from '../../lib/queries.ts';
import type { OracleEvent, TorCompany, TorHero } from '../../lib/types.ts';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';
import { HeroPicker, type TorRun } from './tor-tools.tsx';

const ignore = () => undefined;

interface PlayProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

/**
 * Cómo está el héroe frente a la Sombra: sin Sombra, con algo de Sombra, al borde de la locura,
 * caído (cuatro Defectos y al límite) o fuera de la Compañía (terminó la Fase de Aventuras al borde).
 */
export type ShadowState = 'clear' | 'shadowed' | 'edge' | 'fallen' | 'leaves';

export function shadowState(hero: TorHero, fellowship: boolean): ShadowState {
  const edge = atMadness({
    shadow: hero.state.shadow,
    shadowScars: hero.state.shadowScars,
    maxHope: hero.sheet.maxHope,
  });
  if (!edge) return hero.state.shadow > 0 ? 'shadowed' : 'clear';
  if (shadowPathComplete(hero.build.calling, hero.state.flaws)) return 'fallen';
  return fellowship ? 'leaves' : 'edge';
}

const ALARM: ReadonlySet<ShadowState> = new Set(['edge', 'fallen', 'leaves']);

// ── Aviso en la Mesa ───────────────────────────────────────────────────────

export function MadnessBanner({
  company,
  onOpen,
}: {
  company: TorCompany;
  onOpen: (heroId: string) => void;
}) {
  const { t } = useTranslation();
  const fellowship = company.fellowshipPhase !== null;
  const heroes = company.heroes
    .map((hero) => ({ hero, state: shadowState(hero, fellowship) }))
    .filter((h) => ALARM.has(h.state));
  if (heroes.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {heroes.map(({ hero, state }) => (
        <div
          key={hero.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-no/60 bg-no/5 px-3 py-2"
        >
          <p className="text-sm font-semibold">
            <span aria-hidden="true" className="mr-1.5 text-no">
              ☾
            </span>
            {t(`tor.shadow.banner.${state as 'edge' | 'fallen' | 'leaves'}`, { name: hero.name })}
          </p>
          <Button
            size="sm"
            variant="primary"
            aria-haspopup="dialog"
            onClick={() => {
              onOpen(hero.id);
            }}
          >
            {state === 'edge' ? t('tor.shadow.openBout') : t('tor.shadow.openFate')}
          </Button>
        </div>
      ))}
    </div>
  );
}

// ── Diálogo ────────────────────────────────────────────────────────────────

/** De dónde vino la última Sombra del héroe, si una tirada de Sombra lo dejó anotado. */
export function lastShadowSource(
  events: readonly OracleEvent[],
  heroId: string,
): TorMadnessSource | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event?.kind !== 'systemRoll' || event.retconnedBy) continue;
    const input = event.input;
    if (input.action === 'roll' && input.heroId === heroId && input.shadowSource) {
      return input.shadowSource;
    }
  }
  return null;
}

export function ShadowDialog({
  open,
  onClose,
  heroId,
  onHero,
  events,
  ...props
}: PlayProps & {
  open: boolean;
  onClose: () => void;
  heroId: string;
  onHero: (heroId: string) => void;
  events: readonly OracleEvent[];
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { run, company } = props;
  const [last, setLast] = useState<readonly string[]>([]);
  /** Cada paso deja su resultado a la vista dentro del panel. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast(response.events.map((e) => safeExplain(e, locale)));
      return response;
    },
    [run, locale],
  );
  const hero = company.heroes.find((h) => h.id === heroId) ?? company.heroes[0];
  return (
    <Dialog
      open={open}
      onClose={() => {
        setLast([]);
        onClose();
      }}
      placement="side"
      title={t('tor.shadow.title')}
    >
      <div className="flex flex-col gap-4">
        {last.length > 0 ? (
          <div aria-live="polite" className="rounded-lg border border-line bg-raised px-3 py-2">
            {last.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
        ) : null}
        <p className="text-sm text-muted">{t('tor.shadow.explain')}</p>
        {hero ? (
          <>
            <HeroPicker
              company={company}
              value={hero.id}
              onChange={(id) => {
                setLast([]);
                onHero(id);
              }}
            />
            <HeroShadow
              key={hero.id}
              {...props}
              run={act}
              hero={hero}
              source={lastShadowSource(events, hero.id)}
            />
          </>
        ) : (
          <p className="text-sm text-muted">{t('tor.roll.noHeroes')}</p>
        )}
      </div>
    </Dialog>
  );
}

function HeroShadow({
  hero,
  source,
  ...props
}: PlayProps & { hero: TorHero; source: TorMadnessSource | null }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const state = shadowState(hero, props.company.fellowshipPhase !== null);
  const path = TOR_CALLING_DATA[hero.build.calling];
  const pathFlaws = path.flaws;
  const otherFlaws = hero.state.flaws.filter((f) => !pathFlaws.includes(f));
  const total = hero.state.shadow + hero.state.shadowScars;
  const max = hero.sheet.maxHope;
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{t('tor.shadow.score')}</h3>
          <span className="font-mono text-sm">
            {total}/{max}
          </span>
        </div>
        <div
          role="meter"
          aria-label={t('tor.shadow.score')}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={Math.min(total, max)}
          aria-valuetext={t('tor.shadow.meter', {
            shadow: hero.state.shadow,
            scars: hero.state.shadowScars,
            max,
          })}
          className="flex h-2 overflow-hidden rounded-full bg-raised"
        >
          <span
            className="bg-no/60"
            style={{ width: `${String((Math.min(hero.state.shadowScars, max) / max) * 100)}%` }}
          />
          <span
            className="bg-no"
            style={{
              width: `${String((Math.min(hero.state.shadow, Math.max(0, max - hero.state.shadowScars)) / max) * 100)}%`,
            }}
          />
        </div>
        <p className="text-xs text-muted">
          {t('tor.shadow.meter', { shadow: hero.state.shadow, scars: hero.state.shadowScars, max })}
        </p>
      </section>

      <section className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">
          {t('tor.shadow.path', { path: name('shadowPaths', path.shadowPath) })}
        </h3>
        <ol className="flex flex-col gap-1">
          {pathFlaws.map((flaw, i) => {
            const has = hero.state.flaws.includes(flaw);
            return (
              <li
                key={flaw}
                className={cx(
                  'rounded-lg border px-3 py-1.5 text-sm',
                  has ? 'border-no/60 bg-no/5' : 'border-line text-muted',
                )}
              >
                <span className="font-medium">
                  {t('tor.shadow.step', { n: i + 1, flaw: name('flaws', flaw) })}
                </span>
                {has ? ` · ${t('tor.shadow.has')}` : ''}
                <span className="block text-xs">{description('flaws', flaw)}</span>
              </li>
            );
          })}
        </ol>
        {otherFlaws.length > 0 ? (
          <p className="text-xs text-muted">
            {t('tor.shadow.otherFlaws', {
              list: otherFlaws.map((f) => name('flaws', f)).join(', '),
            })}
          </p>
        ) : null}
        {hero.state.flaws.length > 0 ? (
          <p className="text-xs text-muted">{t('tor.shadow.flawRolls')}</p>
        ) : null}
      </section>

      {state === 'clear' ? <p className="text-sm text-muted">{t('tor.shadow.clear')}</p> : null}
      {state === 'shadowed' ? <HardenWill {...props} hero={hero} /> : null}
      {state === 'edge' ? <BoutForm {...props} hero={hero} preset={source} /> : null}
      {state === 'fallen' || state === 'leaves' ? (
        <Fate {...props} hero={hero} state={state} />
      ) : null}
      <FocusHarm {...props} hero={hero} />
    </div>
  );
}

// ── Daño serio al Foco (p. 55) ─────────────────────────────────────────────

/**
 * Quienes tienen a este héroe como Foco ganan 1 de Sombra si queda Herido en combate o sufre un
 * ataque de locura (la app lo aplica sola). Para otro daño serio, este botón.
 */
function FocusHarm({ hero, company, adventureId, run, pending }: PlayProps & { hero: TorHero }) {
  const { t } = useTranslation();
  const watchers = company.heroes.filter(
    (h) => h.id !== hero.id && h.state.fellowshipFocus === hero.id,
  );
  if (company.mode === 'solo' || watchers.length === 0) return null;
  const list = watchers.map((h) => h.name).join(', ');
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
      <h3 className="text-sm font-semibold">{t('tor.shadow.focusTitle')}</h3>
      <p className="text-sm">{t('tor.shadow.focusExplain', { name: hero.name, list })}</p>
      <Button
        size="sm"
        variant="secondary"
        className="self-start"
        disabled={pending}
        onClick={() => {
          void run('torFocusHarm', {
            params: { adventureId },
            body: { heroId: hero.id },
          }).then(ignore, ignore);
        }}
      >
        {t('tor.shadow.focusHarm', { name: hero.name })}
      </Button>
    </section>
  );
}

// ── Endurecer la voluntad ──────────────────────────────────────────────────

function HardenWill({ hero, adventureId, run, pending }: PlayProps & { hero: TorHero }) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
      <h3 className="text-sm font-semibold">{t('tor.shadow.harden')}</h3>
      <p className="text-sm">
        {t('tor.shadow.hardenExplain', { count: hero.state.shadow, name: hero.name })}
      </p>
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={pending}
            onClick={() => {
              void run('torHardenWill', {
                params: { adventureId },
                body: { heroId: hero.id },
              }).then(ignore, ignore);
            }}
          >
            {t('tor.shadow.hardenConfirm', { count: hero.state.shadow })}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setConfirming(false);
            }}
          >
            {t('app.cancel')}
          </Button>
        </div>
      ) : (
        <Button
          size="sm"
          className="self-start"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t('tor.shadow.harden')}
        </Button>
      )}
    </section>
  );
}

// ── Ataque de locura ───────────────────────────────────────────────────────

function BoutForm({
  hero,
  preset,
  adventureId,
  run,
  pending,
}: PlayProps & { hero: TorHero; preset: TorMadnessSource | null }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const [source, setSource] = useState<TorMadnessSource | null>(preset);
  const [what, setWhat] = useState('');
  const path = TOR_CALLING_DATA[hero.build.calling].flaws;
  const next = path.find((f) => !hero.state.flaws.includes(f));
  const step = path.filter((f) => hero.state.flaws.includes(f)).length + 1;
  const bout = source ? BOUT_FOR_SOURCE[source] : 'aggression';
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-no/60 px-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torMadness', {
          params: { adventureId },
          body: {
            heroId: hero.id,
            ...(source ? { source } : {}),
            ...(what.trim() ? { description: what.trim() } : {}),
          },
        }).then(ignore, ignore);
      }}
    >
      <h3 className="text-sm font-semibold">{t('tor.shadow.bout')}</h3>
      <p className="text-sm">{t('tor.shadow.boutExplain', { name: hero.name })}</p>
      <div role="radiogroup" aria-label={t('tor.shadow.source')} className="grid grid-cols-2 gap-2">
        {TOR_MADNESS_SOURCES.map((s) => (
          <OptionCard
            key={s}
            selected={source === s}
            onSelect={() => {
              setSource(s);
            }}
            title={name('shadowSources', s)}
          />
        ))}
        <OptionCard
          selected={source === null}
          onSelect={() => {
            setSource(null);
          }}
          title={t('tor.shadow.sourceUnknown')}
        />
      </div>
      {preset ? (
        <p className="text-xs text-muted">
          {t('tor.shadow.sourcePreset', { source: name('shadowSources', preset) })}
        </p>
      ) : null}
      <div className="rounded-lg border border-accent/50 bg-accent/5 px-3 py-2 text-sm">
        <p>
          <span className="font-semibold">
            {t('tor.shadow.idea', { bout: name('bouts', bout) })}
          </span>{' '}
          {description('bouts', bout)}
        </p>
        {next ? (
          <p className="mt-1">
            <span className="font-semibold">
              {t('tor.shadow.newFlaw', {
                flaw: name('flaws', next),
                step,
                steps: TOR_SHADOW_PATH_STEPS,
              })}
            </span>{' '}
            {description('flaws', next)}
          </p>
        ) : null}
        {step >= TOR_SHADOW_PATH_STEPS ? (
          <p className="mt-1 text-no">{t('tor.shadow.lastStep')}</p>
        ) : null}
      </div>
      <TextArea
        label={t('tor.shadow.what')}
        placeholder={t('tor.shadow.whatPlaceholder')}
        value={what}
        maxLength={500}
        rows={2}
        onChange={(e) => {
          setWhat(e.target.value);
        }}
      />
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.shadow.boutConfirm')}
      </Button>
    </form>
  );
}

// ── Caer ante la Sombra ────────────────────────────────────────────────────

function Fate({ hero, company, state }: PlayProps & { hero: TorHero; state: 'fallen' | 'leaves' }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const retire = useMutation({
    mutationFn: () =>
      api('deleteTorHero', { params: { campaignId: company.campaignId, heroId: hero.id } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
      toast.notify(t('tor.shadow.retired', { name: hero.name }));
    },
    onError: toast.fail,
  });
  const heirReady = (hero.advancement.heir?.reserve ?? 0) >= TOR_HEIR_READY;
  const elf = hero.build.culture.startsWith('elves');
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-no/60 px-3 py-3">
      <h3 className="text-sm font-semibold">
        {t(`tor.shadow.${state}Title`, { name: hero.name })}
      </h3>
      <p className="text-sm">{t(`tor.shadow.${state}Explain`, { name: hero.name })}</p>
      {state === 'fallen' ? (
        <p className="text-sm text-muted">{elf ? t('tor.shadow.fateElf') : t('tor.shadow.fate')}</p>
      ) : null}
      <p className="text-sm text-muted">{t('tor.shadow.fateTogether')}</p>
      <div className="flex flex-wrap items-center gap-3">
        {heirReady ? (
          <Link
            to="/campaigns/$campaignId/heroes/new"
            params={{ campaignId: company.campaignId }}
            search={{ heirOf: hero.id }}
            className="text-sm text-accent underline"
          >
            {t('tor.heir.create')}
          </Link>
        ) : null}
        {confirming ? (
          <>
            <Button
              size="sm"
              variant="danger"
              disabled={retire.isPending}
              onClick={() => {
                retire.mutate();
              }}
            >
              {t('tor.shadow.retireConfirm', { name: hero.name })}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setConfirming(false);
              }}
            >
              {t('app.cancel')}
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t('tor.shadow.retire', { name: hero.name })}
          </Button>
        )}
      </div>
      {heirReady ? null : <p className="text-xs text-muted">{t('tor.shadow.noHeir')}</p>}
    </section>
  );
}
