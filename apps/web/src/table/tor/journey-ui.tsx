/** Piezas comunes del panel «Viaje»: guardar cambios del viaje y la caja de cada paso. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useToast } from '../../components/toast.tsx';
import { cx } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany } from '../../lib/types.ts';
import type { Journey } from './journey-state.ts';
import type { TorRun } from './tor-tools.tsx';

export interface PlayProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

export type JourneyUpdate = {
  from?: string;
  to?: string;
  hexes?: number;
  hardHexes?: number;
  season?: Journey['season'];
  days?: number;
  progress?: number;
  mounted?: boolean;
  forced?: boolean;
  perils?: { name: string; from: number; to: number; rating: number }[];
} | null;

export function useUpdateJourney(company: TorCompany) {
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (journey: JourneyUpdate) =>
      api('updateTorCompany', { params: { campaignId: company.campaignId }, body: { journey } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
    },
    onError: toast.fail,
  });
}

export function Section({
  title,
  explain,
  current,
  children,
}: {
  title: string;
  explain?: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cx(
        'flex flex-col gap-3 rounded-lg border px-3 py-3',
        current ? 'border-accent bg-accent/5' : 'border-line',
      )}
    >
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {explain ? <p className="-mt-2 text-xs text-muted">{explain}</p> : null}
      {children}
    </section>
  );
}
