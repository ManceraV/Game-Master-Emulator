/**
 * La tirada que pide el suceso de viaje (docs/07 §5): la habilidad, el héroe al que le toca y los
 * dados del terreno ya vienen puestos. Al resolverlo, el Contratiempo y el Atajo cambian solos los
 * días; lo que le pase al héroe (Fatiga, Sombra, Herida…) lo dice la tarjeta.
 */
import { skillRoll } from '@gme/engine';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, SelectField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { useTorNames } from '../../tor/ui.tsx';
import type { Journey } from './journey-state.ts';
import { type PlayProps, Section } from './journey-ui.tsx';
import { HeroPicker } from './tor-tools.tsx';

const ignore = () => undefined;

export function ResolveSection({
  company,
  event,
  adventureId,
  run,
  pending,
}: PlayProps & { event: NonNullable<Journey['pending']> }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { name, description } = useTorNames();
  const [heroId, setHeroId] = useState('');
  const [spendHope, setSpendHope] = useState(false);
  const [supportBy, setSupportBy] = useState('');
  // Con papeles, quienes ocupan el que salió; si no, el objetivo del suceso.
  const who = event.targets.length > 0 ? event.targets : event.heroId ? [event.heroId] : [];
  const candidates =
    who.length > 0 ? company.heroes.filter((h) => who.includes(h.id)) : company.heroes;
  const hero = candidates.find((h) => h.id === heroId) ?? candidates[0];
  if (!hero) return null;
  const roll = skillRoll(hero.sheet, event.skill);
  const helpers = company.heroes.filter((h) => h.id !== hero.id && h.state.hope > 0);
  const helper = helpers.find((h) => h.id === supportBy) ?? null;
  const skill = name('skills', event.skill).toLocaleUpperCase(locale);
  const onSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    void run('torRoll', {
      params: { adventureId },
      body: {
        heroId: hero.id,
        kind: 'skill',
        skill: event.skill,
        resolveEvent: true,
        spendHope: spendHope && hero.state.hope > 0,
        ...(helper ? { supportBy: helper.id } : {}),
      },
    }).then(ignore, ignore);
  };
  return (
    <Section
      title={t('tor.journey.resolve.title', { event: name('journeyEvents', event.event) })}
      explain={description(company.mode === 'solo' ? 'journeyEvents' : 'groupEvents', event.event)}
      current
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {candidates.length > 1 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t('tor.journey.resolve.who')}</p>
            <HeroPicker
              company={{ ...company, heroes: candidates }}
              value={hero.id}
              onChange={setHeroId}
            />
          </div>
        ) : company.heroes.length > 1 ? (
          <p className="text-sm font-medium">
            {t('tor.journey.resolve.target', { name: hero.name })}
          </p>
        ) : null}
        <p className="text-sm">
          {t('tor.journey.resolve.summary', {
            skill,
            tn: roll.tn,
            count: Math.max(0, roll.dice + event.dice),
          })}
          {event.dice !== 0 ? (
            <span className="text-muted">
              {' '}
              {event.dice > 0 ? t('tor.journey.resolve.road') : t('tor.journey.resolve.hard')}
            </span>
          ) : null}
        </p>
        <Checkbox
          label={t('tor.roll.spendHope')}
          hint={
            hero.state.hope > 0
              ? hero.sheet.strider
                ? t('tor.journey.march.inspired')
                : `${t('tor.company.hope')} ${String(hero.state.hope)}/${String(hero.sheet.maxHope)}`
              : t('tor.roll.noHope')
          }
          disabled={hero.state.hope <= 0}
          checked={spendHope && hero.state.hope > 0}
          onChange={(e) => {
            setSpendHope(e.target.checked);
          }}
        />
        {helpers.length > 0 ? (
          <SelectField
            label={t('tor.roll.support')}
            value={helper?.id ?? ''}
            onChange={(e) => {
              setSupportBy(e.target.value);
            }}
          >
            <option value="">{t('tor.roll.supportNone')}</option>
            {helpers.map((h) => (
              <option key={h.id} value={h.id}>
                {t('tor.roll.supportOption', {
                  name: h.name,
                  hope: h.state.hope,
                  focus: h.state.fellowshipFocus === hero.id ? t('tor.roll.supportIsFocus') : '',
                })}
              </option>
            ))}
          </SelectField>
        ) : null}
        <Button type="submit" variant="primary" className="self-end" disabled={pending}>
          {t('tor.journey.resolve.submit', { skill })}
        </Button>
      </form>
    </Section>
  );
}
