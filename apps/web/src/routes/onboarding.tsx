import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { keys } from '../lib/queries.ts';
import { OnboardingWizard } from '../onboarding/wizard.tsx';

export function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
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
  );
}
