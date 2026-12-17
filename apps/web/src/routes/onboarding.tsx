import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { keys } from '../lib/queries.ts';
import { OnboardingWizard } from '../onboarding/wizard.tsx';

export function OnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <>
      {/* Una aventura pre-hecha (D35) trae su comienzo, sus listas y sus héroes: se empieza allí. */}
      <p className="mx-auto mb-6 max-w-4xl text-sm text-muted">
        {t('library.fromWizard')}{' '}
        <Link to="/library" className="font-medium text-accent underline underline-offset-2">
          {t('library.fromWizardLink')}
        </Link>
      </p>
      <OnboardingWizard
        onDone={(adventureId) => {
          void queryClient.invalidateQueries({ queryKey: keys.campaigns });
          void navigate({ to: '/adventures/$adventureId', params: { adventureId } });
        }}
        onTorDone={({ campaignId }) => {
          void queryClient.invalidateQueries({ queryKey: keys.campaigns });
          void navigate({ to: '/campaigns/$campaignId/heroes/new', params: { campaignId } });
        }}
      />
    </>
  );
}
