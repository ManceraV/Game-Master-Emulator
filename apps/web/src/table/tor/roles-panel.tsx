/**
 * Papeles de viaje de una Compañía de 3-4 héroes (reglas básicas p. 109; docs/07 §14): Guía,
 * Cazador, Vigía y Explorador. Se asignan al preparar el viaje; la app propone un reparto según la
 * mejor habilidad de cada uno y recuerda el último. En solitario o en pareja no se usan.
 */
import {
  JOURNEY_ROLE_SKILL,
  journeyRolesProblem,
  suggestJourneyRoles,
  TOR_JOURNEY_ROLES,
  type TorJourneyRole,
  type TorJourneyRoles,
} from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, cx } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany } from '../../lib/types.ts';
import { useTorNames } from '../../tor/ui.tsx';

/** Los papeles guardados, si valen para la Compañía de ahora; si no, `null`. */
export function validRoles(company: TorCompany): TorJourneyRoles | null {
  const roles = company.journeyRoles;
  if (!roles) return null;
  return journeyRolesProblem(
    roles,
    company.heroes.map((h) => h.id),
  ) === null
    ? roles
    : null;
}

/** El Guía de la Compañía (quien tira la Marcha), si hay papeles válidos. */
export function guideOf(company: TorCompany): TorCompany['heroes'][number] | null {
  const id = validRoles(company)?.guide[0];
  return company.heroes.find((h) => h.id === id) ?? null;
}

const suggestionFor = (company: TorCompany): TorJourneyRoles =>
  suggestJourneyRoles(
    company.heroes.map((h) => ({
      id: h.id,
      skills: Object.fromEntries(Object.entries(h.sheet.skills).map(([s, l]) => [s, l.rank])),
    })),
  );

/**
 * El reparto de papeles: resumen con «Cambiar» si ya valen; si no, el formulario con la propuesta.
 * `current` lo resalta como el paso que toca.
 */
export function JourneyRolesSection({
  company,
  current = false,
}: {
  company: TorCompany;
  current?: boolean;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const saved = validRoles(company);
  const [editing, setEditing] = useState(saved === null);
  const nameOf = (id: string) => company.heroes.find((h) => h.id === id)?.name ?? id;
  return (
    <section
      aria-labelledby="journey-roles-title"
      className={cx(
        'flex flex-col gap-3 rounded-lg border px-3 py-3',
        current || saved === null ? 'border-accent bg-accent/5' : 'border-line',
      )}
    >
      <h3 id="journey-roles-title" className="font-display text-base font-semibold">
        {t('tor.roles.title')}
      </h3>
      <p className="-mt-2 text-xs text-muted">{t('tor.roles.explain')}</p>
      {saved && !editing ? (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {TOR_JOURNEY_ROLES.map((role) => (
              <li key={role}>
                <span className="font-medium">{name('journeyRoles', role)}</span>
                {': '}
                {saved[role].map(nameOf).join(', ')}
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={() => {
              setEditing(true);
            }}
          >
            {t('tor.roles.edit')}
          </Button>
        </>
      ) : (
        <RolesForm
          company={company}
          initial={saved ?? company.journeyRoles ?? suggestionFor(company)}
          onSaved={() => {
            setEditing(false);
          }}
        />
      )}
    </section>
  );
}

function RolesForm({
  company,
  initial,
  onSaved,
}: {
  company: TorCompany;
  initial: TorJourneyRoles;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const toast = useToast();
  const queryClient = useQueryClient();
  const ids = company.heroes.map((h) => h.id);
  // Lo guardado puede nombrar a quien ya no está: se queda solo lo de la Compañía de ahora.
  const [roles, setRoles] = useState<TorJourneyRoles>(() => ({
    guide: initial.guide.filter((id) => ids.includes(id)),
    hunter: initial.hunter.filter((id) => ids.includes(id)),
    lookout: initial.lookout.filter((id) => ids.includes(id)),
    scout: initial.scout.filter((id) => ids.includes(id)),
  }));
  const problem = journeyRolesProblem(roles, ids);
  const save = useMutation({
    mutationFn: () =>
      api('updateTorCompany', {
        params: { campaignId: company.campaignId },
        body: { journeyRoles: roles },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
      toast.notify(t('tor.roles.saved'));
      onSaved();
    },
    onError: toast.fail,
  });
  const toggle = (role: TorJourneyRole, heroId: string) => {
    setRoles((r) => {
      if (role === 'guide') return { ...r, guide: [heroId] };
      const has = r[role].includes(heroId);
      return { ...r, [role]: has ? r[role].filter((id) => id !== heroId) : [...r[role], heroId] };
    });
  };
  return (
    <div className="flex flex-col gap-3">
      {TOR_JOURNEY_ROLES.map((role) => {
        const skill = JOURNEY_ROLE_SKILL[role];
        return (
          <fieldset key={role} className="flex flex-col gap-1.5">
            <legend className="text-sm font-medium">{name('journeyRoles', role)}</legend>
            <p className="text-xs text-muted">{description('journeyRoles', role)}</p>
            <div
              role={role === 'guide' ? 'radiogroup' : 'group'}
              aria-label={name('journeyRoles', role)}
              className="flex flex-wrap gap-2"
            >
              {company.heroes.map((hero) => (
                <button
                  key={hero.id}
                  type="button"
                  role={role === 'guide' ? 'radio' : 'checkbox'}
                  aria-checked={roles[role].includes(hero.id)}
                  onClick={() => {
                    toggle(role, hero.id);
                  }}
                  className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
                >
                  {hero.name}{' '}
                  <span className="text-xs text-muted">
                    {name('skills', skill)} {hero.sheet.skills[skill].rank}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        );
      })}
      {problem ? (
        <p role="status" className="text-sm text-no">
          {t(`tor.roles.problems.${problem}`)}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setRoles(suggestionFor(company));
          }}
        >
          {t('tor.roles.suggest')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={problem !== null || save.isPending}
          onClick={() => {
            save.mutate();
          }}
        >
          {t('tor.roles.save')}
        </Button>
      </div>
    </div>
  );
}
