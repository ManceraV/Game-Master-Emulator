/**
 * Panel «Viaje» de The One Ring en la Mesa (docs/09 §6). Arriba, la maqueta 3D de Eriador (si los
 * efectos 3D están encendidos) y la tira de la ruta; debajo, lo que toca: preparar el viaje, la
 * Tirada de Marcha, el suceso de cada parada y la Fatiga de la llegada.
 *
 * Sin viaje, el formulario para prepararlo: entre dos lugares del mapa la ruta se traza sola; si
 * no, se cuentan los hexágonos a mano. También se puede tirar un suceso suelto, como antes.
 *
 * Cada tirada pasa por `runTor`, como el resto: el registro y la Compañía se actualizan igual.
 * Mientras ruedan sus dados, el panel enseña el viaje como estaba (journey-state.ts).
 */
import {
  findRoute,
  type Locale,
  MAP_DESTINATIONS,
  mapPlaceName,
  type MapRoute,
  resolveMapPlace,
} from '@gme/content';
import {
  holdingPeril,
  journeyDays,
  skillRoll,
  TOR_REGIONS,
  terrainAt,
  type TorHexTerrain,
} from '@gme/engine';
import { type SubmitEvent, useCallback, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cx, Dialog, SelectField, TextField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import type { OracleEvent, TorCompany } from '../../lib/types.ts';
import { JourneyMapView } from '../../three/map/journey-map.tsx';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';
import {
  GOOD_EVENTS,
  type Journey,
  journeyLeg,
  journeyStep,
  namedWaypoints,
  shownJourney,
} from './journey-state.ts';
import { PerilsSection } from './journey-perils.tsx';
import { ResolveSection } from './journey-resolve.tsx';
import { type PlayProps, Section, useUpdateJourney } from './journey-ui.tsx';
import { guideOf, JourneyRolesSection, validRoles } from './roles-panel.tsx';
import { RollHelp, useRollHelp } from './roll-help.tsx';
import { HeroPicker, type TorRun } from './tor-tools.tsx';

const ignore = () => undefined;
const NOTHING_VEILED: ReadonlySet<string> = new Set();

// ── Diálogo y aviso en la Mesa ─────────────────────────────────────────────

export function JourneyDialog({
  open,
  onClose,
  company,
  events,
  veiled = NOTHING_VEILED,
  adventureId,
  run,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  company: TorCompany;
  events: readonly OracleEvent[];
  /** Eventos cuyos dados 3D aún ruedan: su resultado no se adelanta. */
  veiled?: ReadonlySet<string>;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [last, setLast] = useState<{ ids: readonly string[]; lines: readonly string[] }>({
    ids: [],
    lines: [],
  });
  /** Cada jugada deja, además, su resultado a la vista dentro del panel. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast({
        ids: response.events.map((e) => e.id),
        lines: response.events.map((e) => safeExplain(e, locale)),
      });
      return response;
    },
    [run, locale],
  );
  const journey = company.journey ? shownJourney(company.journey, events, veiled) : null;
  const counted = journey !== null && journey.hexes > 0;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      placement="side"
      title={
        counted && journey.from && journey.to
          ? t('tor.journey.titleRoute', { from: journey.from, to: journey.to })
          : t('tor.journey.title')
      }
    >
      {counted ? (
        <JourneyPanel
          company={company}
          journey={journey}
          adventureId={adventureId}
          run={act}
          pending={pending}
          last={last.lines}
          rolling={last.ids.some((id) => veiled.has(id))}
        />
      ) : (
        <JourneySetup
          company={company}
          initial={journey}
          adventureId={adventureId}
          run={act}
          pending={pending}
          onDone={onClose}
        />
      )}
    </Dialog>
  );
}

/** Aviso en la Mesa mientras hay un viaje en curso. */
export function JourneyBanner({
  company,
  events,
  veiled,
  onOpen,
}: {
  company: TorCompany;
  events: readonly OracleEvent[];
  veiled: ReadonlySet<string>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  if (!company.journey || company.journey.hexes === 0) return null;
  const journey = shownJourney(company.journey, events, veiled);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/60 bg-accent/5 px-3 py-2">
      <p className="text-sm font-semibold">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ⛰
        </span>
        {t('tor.journey.banner', {
          from: journey.from,
          to: journey.to,
          progress: journey.progress,
          hexes: journey.hexes,
        })}
      </p>
      <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={onOpen}>
        {t('tor.journey.open')}
      </Button>
    </div>
  );
}

// ── Preparar el viaje ──────────────────────────────────────────────────────

/** Lista de lugares del mapa para el autocompletado de «Desde» y «Hasta». */
function placeOptions(locale: Locale): string[] {
  return MAP_DESTINATIONS.flatMap((id) => {
    const name = mapPlaceName(id, locale);
    return name ? [name] : [];
  }).sort((a, b) => a.localeCompare(b, locale));
}

function PlaceField({
  label,
  value,
  onChange,
  listId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  listId: string;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const place = value.trim() ? resolveMapPlace(value) : null;
  const name = place ? mapPlaceName(place, locale) : null;
  return (
    <TextField
      label={label}
      value={value}
      list={listId}
      maxLength={120}
      autoComplete="off"
      placeholder={t('tor.journey.setup.placeholder')}
      hint={
        value.trim()
          ? name
            ? t('tor.journey.setup.onMap', { place: name })
            : t('tor.journey.setup.offMap')
          : undefined
      }
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

/** Cómo viajan: a pie, a caballo o a marcha forzada (a pie y sin descanso). */
const PACES = ['foot', 'mounted', 'forced'] as const;
type Pace = (typeof PACES)[number];

const paceOf = (journey: Pick<Journey, 'mounted' | 'forced'> | null): Pace =>
  journey?.forced ? 'forced' : journey?.mounted ? 'mounted' : 'foot';
const paceFlags = (pace: Pace) => ({ mounted: pace === 'mounted', forced: pace === 'forced' });

function RouteSummary({ route, pace }: { route: MapRoute; pace: Pace }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const via = namedWaypoints(route, locale)
    .slice(1, -1)
    .map((w) => w.name);
  const days = Math.ceil(journeyDays(route.terrain, 0, route.hexes, paceFlags(pace)));
  return (
    <div className="rounded-lg border border-accent/50 bg-accent/5 px-3 py-2 text-sm">
      <p className="font-semibold">
        {t('tor.journey.setup.route', {
          hexes: route.hexes,
          days,
        })}
      </p>
      {pace === 'forced' ? <p>{t('tor.journey.setup.forcedCost', { count: days })}</p> : null}
      <p className="text-xs text-muted">
        {t('tor.journey.setup.legs', { count: route.legs.length })}
        {via.length > 0 ? ` ${t('tor.journey.setup.via', { places: via.join(', ') })}` : ''}
      </p>
    </div>
  );
}

function SeasonPicker({
  value,
  onChange,
}: {
  value: Journey['season'];
  onChange: (season: Journey['season']) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t('tor.journey.setup.season')}</legend>
      <div
        role="radiogroup"
        aria-label={t('tor.journey.setup.season')}
        className="grid grid-cols-2 gap-2"
      >
        {(['summer', 'winter'] as const).map((s) => (
          <OptionCard
            key={s}
            selected={value === s}
            onSelect={() => {
              onChange(s);
            }}
            title={t(`tor.journey.setup.${s}`)}
          />
        ))}
      </div>
      <p className="text-xs text-muted">{t('tor.journey.setup.seasonHint')}</p>
    </fieldset>
  );
}

function PacePicker({ value, onChange }: { value: Pace; onChange: (pace: Pace) => void }) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t('tor.journey.pace.label')}</legend>
      <div
        role="radiogroup"
        aria-label={t('tor.journey.pace.label')}
        className="grid grid-cols-3 gap-2"
      >
        {PACES.map((pace) => (
          <OptionCard
            key={pace}
            selected={value === pace}
            onSelect={() => {
              onChange(pace);
            }}
            title={t(`tor.journey.pace.${pace}`)}
          />
        ))}
      </div>
      <p className="text-xs text-muted">{t(`tor.journey.pace.${value}Hint`)}</p>
    </fieldset>
  );
}

function JourneySetup({
  company,
  initial,
  adventureId,
  run,
  pending,
  onDone,
}: {
  company: TorCompany;
  initial: Journey | null;
  adventureId: string;
  run: TorRun;
  pending: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const listId = useId();
  const update = useUpdateJourney(company);
  const [from, setFrom] = useState(initial?.from ?? '');
  const [to, setTo] = useState(initial?.to ?? '');
  const [season, setSeason] = useState<Journey['season']>(initial?.season ?? 'summer');
  const [hexes, setHexes] = useState(initial?.hexes ? String(initial.hexes) : '');
  const [hardHexes, setHardHexes] = useState('0');
  const [pace, setPace] = useState<Pace>(paceOf(initial));
  const options = useMemo(() => placeOptions(locale), [locale]);

  const a = from.trim() ? resolveMapPlace(from) : null;
  const b = to.trim() ? resolveMapPlace(to) : null;
  const route = useMemo(() => (a && b ? findRoute(a, b) : null), [a, b]);
  const both = from.trim() !== '' && to.trim() !== '';
  const manual = both && (a === null || b === null);
  const count = Math.min(200, Math.max(0, Math.round(Number(hexes) || 0)));
  const hard = Math.min(count, Math.max(0, Math.round(Number(hardHexes) || 0)));
  const ready = both && (route !== null || (manual && count > 0));

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!ready) return;
    update.mutate({
      from: from.trim(),
      to: to.trim(),
      season,
      ...paceFlags(pace),
      ...(manual ? { hexes: count, hardHexes: hard } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <JourneyMapView
        waypoints={route?.waypoints ?? []}
        hexes={route?.hexes ?? 0}
        progress={0}
        stops={[]}
      />
      {company.mode === 'company' ? <JourneyRolesSection company={company} /> : null}
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-sm text-muted">{t('tor.journey.setup.intro')}</p>
        <datalist id={listId}>
          {options.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div className="grid gap-3 sm:grid-cols-2">
          <PlaceField
            label={t('tor.journey.setup.from')}
            value={from}
            onChange={setFrom}
            listId={listId}
          />
          <PlaceField
            label={t('tor.journey.setup.to')}
            value={to}
            onChange={setTo}
            listId={listId}
          />
        </div>
        {route ? <RouteSummary route={route} pace={pace} /> : null}
        {a && b && !route && a !== b ? (
          <p className="text-sm text-no">{t('tor.journey.setup.noRoute')}</p>
        ) : null}
        {manual ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={t('tor.journey.setup.hexes')}
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              value={hexes}
              onChange={(e) => {
                setHexes(e.target.value);
              }}
            />
            <TextField
              label={t('tor.journey.setup.hardHexes')}
              hint={t('tor.journey.setup.hardHint')}
              type="number"
              inputMode="numeric"
              min={0}
              max={200}
              value={hardHexes}
              onChange={(e) => {
                setHardHexes(e.target.value);
              }}
            />
          </div>
        ) : null}
        <SeasonPicker value={season} onChange={setSeason} />
        <PacePicker value={pace} onChange={setPace} />
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={!ready || update.isPending}
        >
          {t('tor.journey.setup.start')}
        </Button>
      </form>
      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">
          {t('tor.journey.setup.loose')}
        </summary>
        <div className="mt-3">
          <LooseEventForm
            company={company}
            adventureId={adventureId}
            run={run}
            pending={pending}
            onDone={onDone}
          />
        </div>
      </details>
    </div>
  );
}

// ── Viaje en curso ─────────────────────────────────────────────────────────

/** La ruta como una tira: lo andado, la Compañía, las paradas y los lugares con su hexágono. */
export function RouteStrip({ journey }: { journey: Journey }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { name } = useTorNames();
  const pct = (hex: number) =>
    `${String(journey.hexes > 0 ? Math.min(100, (hex / journey.hexes) * 100) : 0)}%`;
  const named = journey.waypoints.length
    ? namedWaypoints(journey, locale)
    : [
        { place: 'from', name: journey.from, hex: 0 },
        { place: 'to', name: journey.to, hex: journey.hexes },
      ];
  // Tramos seguidos del mismo terreno, para pintarlos de una vez.
  const runs: { terrain: TorHexTerrain; from: number; to: number }[] = [];
  journey.terrain.forEach((terrain, i) => {
    const run = runs.at(-1);
    if (run?.terrain === terrain) run.to = i + 1;
    else runs.push({ terrain, from: i, to: i + 1 });
  });
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden="true" className="relative mx-2 h-7">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-raised">
          {runs.map((r) => (
            <span
              key={r.from}
              className={cx(
                'absolute inset-y-0',
                r.terrain === 'road'
                  ? 'bg-line'
                  : r.terrain === 'hard'
                    ? 'bg-no/25'
                    : 'bg-transparent',
              )}
              style={{ left: pct(r.from), width: `calc(${pct(r.to)} - ${pct(r.from)})` }}
            />
          ))}
          <span
            className="absolute inset-y-0 left-0 bg-accent"
            style={{ width: pct(journey.progress) }}
          />
        </div>
        {journey.perils.map((p) => (
          <span
            key={p.from}
            className={cx(
              'absolute inset-y-0.5 rounded-sm border-2 border-dashed',
              p.left > 0 ? 'border-no/70 bg-no/15' : 'border-line',
            )}
            style={{ left: pct(p.from - 1), width: `calc(${pct(p.to)} - ${pct(p.from - 1)})` }}
          />
        ))}
        {journey.legs.slice(0, -1).map((end) => (
          <span
            key={end}
            className="absolute top-0.5 bottom-0.5 w-px bg-muted"
            style={{ left: pct(end) }}
          />
        ))}
        {named.map((w) => (
          <span
            key={`${w.place}-${String(w.hex)}`}
            className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-surface bg-ink"
            style={{ left: pct(w.hex) }}
          />
        ))}
        {journey.stops.map((s) => (
          <span
            key={s.eventId}
            className={cx(
              'absolute top-0 size-2 -translate-x-1/2 rotate-45',
              GOOD_EVENTS.has(s.event) ? 'bg-yes' : 'bg-no',
            )}
            style={{ left: pct(s.hex) }}
          />
        ))}
        <span
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow"
          style={{ left: pct(journey.progress) }}
        />
      </div>
      <ol
        aria-label={t('tor.journey.strip.label')}
        className="flex flex-wrap gap-x-1.5 gap-y-0.5 text-xs"
      >
        {named.map((w, i) => (
          <li
            key={`${w.place}-${String(w.hex)}`}
            className={cx(w.hex < journey.progress && 'text-muted')}
          >
            <span className={cx(w.hex === journey.progress && 'font-semibold text-accent')}>
              {w.name}
            </span>{' '}
            <span className="font-mono text-muted">{w.hex}</span>
            {w.hex === journey.progress ? (
              <span className="sr-only"> · {t('tor.journey.strip.company')}</span>
            ) : null}
            {i < named.length - 1 ? (
              <span aria-hidden="true" className="ml-1.5 text-muted">
                →
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {journey.perils.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs">
          {journey.perils.map((p) => (
            <li key={p.from} className={cx(p.left > 0 ? 'text-no' : 'text-muted')}>
              <span aria-hidden="true">⚠ </span>
              {p.name || t('tor.journey.perils.unnamed')}{' '}
              {t('tor.journey.perils.line', { from: p.from, to: p.to, rating: p.rating })}
              {p.left === 0 ? ` · ${t('tor.journey.perils.done')}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      {journey.stops.length > 0 ? (
        <ul className="sr-only">
          {journey.stops.map((s) => (
            <li key={s.eventId}>
              {t('tor.journey.strip.stop', { event: name('journeyEvents', s.event), hex: s.hex })}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function JourneyPanel({
  company,
  journey,
  adventureId,
  run,
  pending,
  last,
  rolling,
}: {
  company: TorCompany;
  journey: Journey;
  adventureId: string;
  run: TorRun;
  pending: boolean;
  last: readonly string[];
  rolling: boolean;
}) {
  const { t } = useTranslation();
  const step = journeyStep(journey);
  const { leg, legs } = journeyLeg(journey);
  const area = holdingPeril(journey.perils, journey.progress);
  const atLegEnd = journey.progress > 0 && journey.legs.includes(journey.progress);
  const guidance =
    step === 'resolve'
      ? t('tor.journey.status.resolve')
      : area
        ? t('tor.journey.status.peril', {
            name: area.name || t('tor.journey.perils.unnamed'),
            count: area.left,
          })
        : step === 'arrived'
          ? t('tor.journey.status.arrived', { to: journey.to })
          : step === 'legEnd'
            ? t('tor.journey.status.legEnd')
            : step === 'event'
              ? t('tor.journey.status.event', { hex: journey.progress })
              : step === 'start'
                ? t('tor.journey.status.start')
                : t('tor.journey.status.road');
  return (
    <div className="flex flex-col gap-4">
      <JourneyMapView
        waypoints={journey.waypoints}
        hexes={journey.hexes}
        progress={journey.progress}
        stops={journey.stops}
        perils={journey.perils}
      />
      <RouteStrip journey={journey} />
      <div className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-3 py-2 text-sm">
        <p className="flex flex-wrap gap-x-3 font-semibold">
          <span>
            {t('tor.journey.status.where', { progress: journey.progress, hexes: journey.hexes })}
          </span>
          <span>{t('tor.journey.status.days', { count: journey.days })}</span>
          {legs > 1 ? <span>{t('tor.journey.status.leg', { leg, legs })}</span> : null}
          {journey.mounted ? <span>{t('tor.journey.status.mounted')}</span> : null}
          {journey.forced ? <span>{t('tor.journey.status.forced')}</span> : null}
        </p>
        <p>{guidance}</p>
      </div>
      {last.length > 0 ? (
        <div role="status" className="rounded-lg border border-line px-3 py-2 text-sm">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">
            {t('tor.journey.last')}
          </p>
          {rolling ? (
            <p className="text-muted">{t('tor.journey.rolling')}</p>
          ) : (
            last.map((line) => <p key={line}>{line}</p>)
          )}
        </div>
      ) : null}
      {company.mode === 'company' ? (
        <JourneyRolesSection company={company} current={validRoles(company) === null} />
      ) : null}
      {journey.pending ? (
        <ResolveSection
          key={journey.pending.eventId}
          company={company}
          event={journey.pending}
          adventureId={adventureId}
          run={run}
          pending={pending}
        />
      ) : null}
      {atLegEnd ? (
        <ArrivalSection company={company} adventureId={adventureId} run={run} pending={pending} />
      ) : null}
      {journey.progress < journey.hexes && !area ? (
        <MarchSection
          company={company}
          adventureId={adventureId}
          run={run}
          pending={pending}
          current={step === 'start' || step === 'road' || step === 'legEnd'}
        />
      ) : null}
      {journey.progress < journey.hexes ? (
        <EventSection
          company={company}
          journey={journey}
          adventureId={adventureId}
          run={run}
          pending={pending}
          current={step === 'event'}
        />
      ) : null}
      <PerilsSection company={company} journey={journey} />
      <FixSection company={company} journey={journey} />
    </div>
  );
}

function MarchSection({
  company,
  adventureId,
  run,
  pending,
  current,
}: PlayProps & { current: boolean }) {
  const { t } = useTranslation();
  const [heroId, setHeroId] = useState(company.heroes[0]?.id ?? '');
  // Con papeles de viaje, la Marcha la tira el Guía (p. 110).
  const withRoles = company.mode === 'company';
  const guide = withRoles ? guideOf(company) : null;
  const hero = withRoles
    ? guide
    : (company.heroes.find((h) => h.id === heroId) ?? company.heroes[0]);
  const help = useRollHelp({
    hero,
    moment: { attack: false, skill: 'travel', scene: 'journey', phase: company.phase },
    inspired: hero?.sheet.strider ? t('tor.journey.march.inspired') : null,
  });
  if (withRoles && !hero) {
    return (
      <Section
        title={t('tor.journey.march.title')}
        explain={t('tor.journey.march.explain')}
        current={false}
      >
        <p className="text-sm text-muted">{t('tor.roles.needed')}</p>
      </Section>
    );
  }
  if (!hero) return <p className="text-sm text-muted">{t('tor.roll.noHeroes')}</p>;
  const roll = skillRoll(hero.sheet, 'travel');
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void run('torRoll', {
      params: { adventureId },
      body: { heroId: hero.id, kind: 'skill', skill: 'travel', march: true, ...help.body },
    }).then(help.reset, ignore);
  };
  return (
    <Section
      title={t('tor.journey.march.title')}
      explain={t('tor.journey.march.explain')}
      current={current}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {withRoles ? (
          <p className="text-sm font-medium">{t('tor.roles.guideRolls', { name: hero.name })}</p>
        ) : company.heroes.length > 1 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t('tor.journey.march.who')}</p>
            <HeroPicker company={company} value={hero.id} onChange={setHeroId} />
          </div>
        ) : null}
        <p className="text-sm">
          {t('tor.journey.march.summary', { tn: roll.tn, count: roll.dice })}
        </p>
        <RollHelp fields={help.fields} />
        <Button
          type="submit"
          variant={current ? 'primary' : 'secondary'}
          className="self-end"
          disabled={pending}
        >
          {t('tor.journey.march.submit')}
        </Button>
      </form>
    </Section>
  );
}

type TerrainChoice = 'auto' | 'normal' | 'hard' | 'road';

function EventSection({
  company,
  journey,
  adventureId,
  run,
  pending,
  current,
}: PlayProps & { journey: Journey; current: boolean }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [region, setRegion] = useState(company.region);
  const [terrain, setTerrain] = useState<TerrainChoice>('auto');
  const [heroId, setHeroId] = useState('');
  const here = terrainAt(journey.terrain, journey.progress, journey.perils);
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void run('torJourneyEvent', {
      params: { adventureId },
      body: {
        region,
        ...(terrain === 'auto' ? {} : { terrain: terrain === 'normal' ? null : terrain }),
        ...(heroId ? { heroId } : {}),
      },
    }).then(ignore, ignore);
  };
  return (
    <Section
      title={t('tor.journey.event.title')}
      explain={t('tor.journey.event.explain')}
      current={current}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label={t('tor.journey.region')}
            value={region}
            onChange={(e) => {
              const next = TOR_REGIONS.find((r) => r === e.target.value);
              if (next) setRegion(next);
            }}
          >
            {TOR_REGIONS.map((r) => (
              <option key={r} value={r}>
                {name('regions', r)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('tor.journey.terrain')}
            value={terrain}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'auto' || value === 'normal' || value === 'hard' || value === 'road') {
                setTerrain(value);
              }
            }}
          >
            <option value="auto">
              {t('tor.journey.event.terrainAuto', { terrain: t(`tor.journey.terrains.${here}`) })}
            </option>
            <option value="normal">{t('tor.journey.normal')}</option>
            <option value="hard">{t('tor.journey.hard')}</option>
            <option value="road">{t('tor.journey.road')}</option>
          </SelectField>
        </div>
        <EventTarget company={company} heroId={heroId} onHero={setHeroId} />
        <Button
          type="submit"
          variant={current ? 'primary' : 'secondary'}
          className="self-end"
          disabled={pending || (company.mode === 'company' && validRoles(company) === null)}
        >
          {t('tor.journey.event.submit')}
        </Button>
      </form>
    </Section>
  );
}

/**
 * A quién le toca el suceso: en pareja se elige o alterna; con papeles, lo decide el dado (p. 112).
 */
function EventTarget({
  company,
  heroId,
  onHero,
}: {
  company: TorCompany;
  heroId: string;
  onHero: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (company.mode === 'company') {
    return (
      <p className="text-sm text-muted">
        {validRoles(company) ? t('tor.roles.eventTarget') : t('tor.roles.needed')}
      </p>
    );
  }
  if (company.heroes.length < 2) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t('tor.journey.hero')}</p>
      <HeroPicker company={company} value={heroId} onChange={onHero} optional />
    </div>
  );
}

function ArrivalSection({ company, adventureId, run, pending }: PlayProps) {
  const { t } = useTranslation();
  return (
    <Section title={t('tor.journey.arrival.title')} current>
      <ul className="flex flex-col gap-2">
        {company.heroes.map((hero) => (
          <li key={hero.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              {hero.name}{' '}
              <span className="text-xs text-muted">
                {t('tor.journey.arrival.fatigue', { count: hero.state.fatigue })}
              </span>
            </span>
            <Button
              size="sm"
              disabled={pending}
              onClick={() => {
                void run('torRoll', {
                  params: { adventureId },
                  body: {
                    heroId: hero.id,
                    kind: 'skill',
                    skill: 'travel',
                    journey: true,
                    intent: t('tor.journey.arrival.intent'),
                  },
                }).then(ignore, ignore);
              }}
            >
              {t('tor.journey.arrival.roll', { hero: hero.name })}
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function FixSection({ company, journey }: { company: TorCompany; journey: Journey }) {
  const { t } = useTranslation();
  const update = useUpdateJourney(company);
  const [days, setDays] = useState(String(journey.days));
  const [progress, setProgress] = useState(String(journey.progress));
  const [season, setSeason] = useState(journey.season);
  const [pace, setPace] = useState<Pace>(paceOf(journey));
  const [confirming, setConfirming] = useState(false);
  // Si el viaje avanza mientras el formulario está cerrado, se rellena con lo nuevo.
  const [seen, setSeen] = useState({ days: journey.days, progress: journey.progress });
  if (seen.days !== journey.days || seen.progress !== journey.progress) {
    setSeen({ days: journey.days, progress: journey.progress });
    setDays(String(journey.days));
    setProgress(String(journey.progress));
  }
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const total = Math.min(365, Math.max(0, Math.round(Number(days) || 0)));
    update.mutate({
      // Solo si cambian: guardar los mismos días perdería el medio día de ir a caballo.
      ...(total === journey.days ? {} : { days: total }),
      progress: Math.min(journey.hexes, Math.max(0, Math.round(Number(progress) || 0))),
      season,
      ...paceFlags(pace),
    });
  };
  return (
    <details className="rounded-lg border border-line px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">{t('tor.journey.fix.title')}</summary>
      <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={t('tor.journey.fix.days')}
            type="number"
            inputMode="numeric"
            min={0}
            max={365}
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
            }}
          />
          <TextField
            label={t('tor.journey.fix.progress')}
            type="number"
            inputMode="numeric"
            min={0}
            max={journey.hexes}
            value={progress}
            onChange={(e) => {
              setProgress(e.target.value);
            }}
          />
        </div>
        <SeasonPicker value={season} onChange={setSeason} />
        <PacePicker value={pace} onChange={setPace} />
        <Button type="submit" className="self-end" disabled={update.isPending}>
          {t('tor.journey.fix.save')}
        </Button>
      </form>
      <div className="mt-3 border-t border-line pt-3">
        {confirming ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm">{t('tor.journey.fix.confirmEnd')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={update.isPending}
                onClick={() => {
                  update.mutate(null);
                }}
              >
                {t('tor.journey.fix.confirm')}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                {t('tor.journey.fix.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t('tor.journey.fix.end')}
          </Button>
        )}
      </div>
    </details>
  );
}

// ── Suceso suelto ──────────────────────────────────────────────────────────

function LooseEventForm({
  company,
  adventureId,
  run,
  pending,
  onDone,
}: PlayProps & { onDone: () => void }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [region, setRegion] = useState(company.region);
  const [terrain, setTerrain] = useState<'normal' | 'hard' | 'road'>('normal');
  const [heroId, setHeroId] = useState('');
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torJourneyEvent', {
          params: { adventureId },
          body: {
            region,
            terrain: terrain === 'normal' ? null : terrain,
            ...(heroId ? { heroId } : {}),
          },
        }).then(onDone, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.journey.explain')}</p>
      <SelectField
        label={t('tor.journey.region')}
        value={region}
        onChange={(e) => {
          const next = TOR_REGIONS.find((r) => r === e.target.value);
          if (next) setRegion(next);
        }}
      >
        {TOR_REGIONS.map((r) => (
          <option key={r} value={r}>
            {name('regions', r)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('tor.journey.terrain')}
        value={terrain}
        onChange={(e) => {
          const value = e.target.value;
          if (value === 'normal' || value === 'hard' || value === 'road') setTerrain(value);
        }}
      >
        <option value="normal">{t('tor.journey.normal')}</option>
        <option value="hard">{t('tor.journey.hard')}</option>
        <option value="road">{t('tor.journey.road')}</option>
      </SelectField>
      <EventTarget company={company} heroId={heroId} onHero={setHeroId} />
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || (company.mode === 'company' && validRoles(company) === null)}
      >
        {t('tor.journey.submit')}
      </Button>
    </form>
  );
}
