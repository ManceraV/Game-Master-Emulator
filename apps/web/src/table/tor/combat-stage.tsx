/**
 * Escenario 2D del combate de The One Ring: dónde está cada héroe según su postura y con quién pelea
 * cada enemigo. Solo pinta: recibe la foto del combate (`CombatStageState`) y nada más, sin acciones
 * ni llamadas, para que una vista 3D pueda sustituirlo con la misma entrada.
 *
 * De arriba abajo: los enemigos que no pelean cuerpo a cuerpo con nadie (los arqueros, los que
 * esperan); después cada postura, de la más adelantada a la más atrasada, con los enemigos trabados
 * junto a su héroe; al final, quien ya está fuera de la pelea.
 */
import { TOR_STANCES, type TorStance } from '@gme/engine';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../components/ui.tsx';
import { useTorNames } from '../../tor/ui.tsx';
import type { CombatStageState, StageFoe, StageHero } from './combat-state.ts';

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?';

function Gauge({ value, max, tone }: { value: number; max: number; tone: 'yes' | 'no' }) {
  const percent = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <span aria-hidden="true" className="h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-bg">
      <span
        className={cx('block h-full rounded-full', tone === 'yes' ? 'bg-yes' : 'bg-no')}
        style={{ width: `${String(percent)}%` }}
      />
    </span>
  );
}

function Token({
  avatar,
  name,
  line,
  faded,
  className,
}: {
  avatar: ReactNode;
  name: string;
  line: ReactNode;
  faded: boolean;
  className: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex max-w-[12rem] min-w-0 items-center gap-1.5 rounded-lg border bg-surface py-1 pr-2 pl-1 text-xs',
        faded && 'opacity-60',
        className,
      )}
    >
      {avatar}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold">{name}</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">{line}</span>
      </span>
    </span>
  );
}

function HeroToken({ hero }: { hero: StageHero }) {
  const { t } = useTranslation();
  const fighting = hero.state === 'fighting';
  return (
    <Token
      faded={!fighting}
      className="border-accent/70"
      name={hero.name}
      avatar={
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent font-display text-[0.75rem] font-bold text-accent-ink"
        >
          {initial(hero.name)}
        </span>
      }
      line={
        <>
          <Gauge value={hero.endurance} max={hero.maxEndurance} tone="yes" />
          <span className="font-mono text-[0.7rem]">
            <span className="sr-only">
              {t('tor.combat.stage.endurance', { value: hero.endurance, max: hero.maxEndurance })}
            </span>
            <span aria-hidden="true">
              {hero.endurance}/{hero.maxEndurance}
            </span>
          </span>
          {fighting ? null : (
            <span className="text-no">{t(`tor.combat.hero.states.${hero.state}`)}</span>
          )}
          {hero.wounded && fighting ? (
            <span className="text-no">{t('tor.conditions.wounded')}</span>
          ) : null}
        </>
      }
    />
  );
}

function FoeToken({ foe }: { foe: StageFoe }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const active = foe.status === 'active';
  const pool = name('foePools', foe.poolKind);
  return (
    <Token
      faded={!active}
      className="border-no/70"
      name={foe.name}
      avatar={
        <span
          aria-hidden="true"
          className={cx(
            'flex shrink-0 items-center justify-center rounded-md border border-no bg-no/15 font-display font-bold text-no',
            foe.large ? 'size-7 text-sm' : 'size-6 text-[0.75rem]',
          )}
        >
          {initial(foe.name)}
        </span>
      }
      line={
        active ? (
          <>
            <Gauge value={foe.endurance} max={foe.maxEndurance} tone="no" />
            <span className="font-mono text-[0.7rem]">
              <span className="sr-only">
                {t('tor.combat.stage.endurance', { value: foe.endurance, max: foe.maxEndurance })}
              </span>
              <span aria-hidden="true">
                {foe.endurance}/{foe.maxEndurance}
              </span>
            </span>
            <span className="font-mono text-[0.7rem] text-event" title={pool}>
              <span className="sr-only">{`${pool} ${String(foe.pool)}/${String(foe.poolMax)}`}</span>
              <span aria-hidden="true">
                {'◆'.repeat(Math.min(foe.pool, foe.poolMax))}
                <span className="text-line">{'◇'.repeat(Math.max(0, foe.poolMax - foe.pool))}</span>
              </span>
            </span>
            {foe.ranged && foe.engagedWith === null ? (
              <span title={t('tor.combat.stage.ranged')}>
                <span aria-hidden="true">🏹</span>
                <span className="sr-only">{t('tor.combat.stage.ranged')}</span>
              </span>
            ) : null}
            {foe.large ? <span className="sr-only">{t('tor.combat.stage.large')}</span> : null}
          </>
        ) : (
          <span className="text-no">{t(`tor.combat.foes.status.${foe.status}`)}</span>
        )
      }
    />
  );
}

function Band({
  label,
  items,
  tone,
}: {
  label: string;
  items: { key: string; node: ReactNode }[];
  tone?: 'foe' | 'out';
}) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(
        'grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-2 border-b border-line/60 px-3 py-2 last:border-b-0',
        tone === 'foe' && 'bg-no/5',
        tone === 'out' && 'bg-bg/40',
      )}
    >
      <span
        aria-hidden="true"
        className="pt-1 text-[0.65rem] leading-tight font-semibold tracking-wide break-words text-muted uppercase"
      >
        {label}
      </span>
      {items.length > 0 ? (
        <ul className="flex min-w-0 flex-col gap-1.5">
          {items.map((item) => (
            <li key={item.key} className="flex min-w-0 flex-wrap items-center gap-1.5">
              {item.node}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pt-1 text-xs text-muted/70">{t('tor.combat.stage.empty')}</p>
      )}
    </div>
  );
}

export function CombatStage({ state }: { state: CombatStageState }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const titleId = useId();
  const hintId = useId();
  const active = state.foes.filter((f) => f.status === 'active');
  const facing = (heroId: string) => active.filter((f) => f.engagedWith === heroId);
  const inFight = state.heroes.filter((h) => h.state !== 'left');
  const stances: readonly TorStance[] = TOR_STANCES.filter(
    (s) => s !== 'skirmish' || inFight.some((h) => h.stance === s),
  );
  const out = [
    ...state.heroes
      .filter((h) => h.state === 'left')
      .map((h) => ({ key: h.id, node: <HeroToken hero={h} /> })),
    ...state.foes
      .filter((f) => f.status !== 'active')
      .map((f) => ({ key: f.id, node: <FoeToken foe={f} /> })),
  ];
  const conditions = (['darkness', 'sunlight', 'fire', 'cramped'] as const).filter((c) => state[c]);
  const icons = { darkness: '🌑', sunlight: '☀', fire: '🔥', cramped: '🧱' } as const;

  return (
    <figure
      aria-labelledby={titleId}
      aria-describedby={hintId}
      className="gme-card m-0 overflow-hidden"
    >
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2">
        <span id={titleId} className="font-display text-base font-semibold">
          {t('tor.combat.stage.label')}
        </span>
        <span className="text-xs text-muted">{t('tor.combat.round', { round: state.round })}</span>
        {conditions.map((c) => (
          <span key={c} className="rounded-full border border-line px-2 py-0.5 text-xs">
            <span aria-hidden="true">{icons[c]} </span>
            {t(`tor.combat.stage.${c}`)}
          </span>
        ))}
      </figcaption>
      <p id={hintId} className="sr-only">
        {t('tor.combat.stage.hint')}
      </p>
      <div className="flex flex-col">
        <Band
          label={t('tor.combat.stage.enemies')}
          tone="foe"
          items={active
            .filter((f) => f.engagedWith === null)
            .map((f) => ({ key: f.id, node: <FoeToken foe={f} /> }))}
        />
        {stances.map((stance) => (
          <Band
            key={stance}
            label={name('stances', stance)}
            items={inFight
              .filter((h) => h.stance === stance)
              .map((hero) => {
                const foes = facing(hero.id);
                return {
                  key: hero.id,
                  node: (
                    <>
                      <HeroToken hero={hero} />
                      {foes.length > 0 ? (
                        <>
                          <span aria-hidden="true" className="text-sm text-no">
                            ⚔
                          </span>
                          <span className="sr-only">{t('tor.combat.stage.versus')}</span>
                          {foes.map((foe) => (
                            <FoeToken key={foe.id} foe={foe} />
                          ))}
                        </>
                      ) : null}
                    </>
                  ),
                };
              })}
          />
        ))}
        {out.length > 0 ? <Band label={t('tor.combat.stage.out')} tone="out" items={out} /> : null}
      </div>
    </figure>
  );
}
