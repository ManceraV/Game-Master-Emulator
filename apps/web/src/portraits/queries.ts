/** Consultas y cambios de los retratos (D29). */
import { buildPath, PORTRAIT_IMAGE_PATH } from '@gme/contracts';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/toast.tsx';
import { api, type Body } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';
import type { Portrait, PortraitList } from '../lib/types.ts';

/** Con alguno a medias se pregunta cada poco, por si el aviso en vivo no llega. */
const PAINTING_REFETCH_MS = 4000;

export const portraitsQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.portraits(campaignId),
    queryFn: () => api('listPortraits', { params: { campaignId } }),
    staleTime: 30_000,
    refetchInterval: (query) =>
      query.state.data?.portraits.some((p) => p.status === 'pending') ? PAINTING_REFETCH_MS : false,
  });

/** La imagen que se ve; `null` si aún no hay ninguna. Al repintarla, cambia la dirección. */
export const portraitImageUrl = ({ id, imageAt }: Portrait): string | null =>
  imageAt === null
    ? null
    : `${buildPath(PORTRAIT_IMAGE_PATH, { portraitId: id })}?v=${String(Date.parse(imageAt))}`;

function put(queryClient: QueryClient, portrait: Portrait): void {
  queryClient.setQueryData<PortraitList>(keys.portraits(portrait.campaignId), (data) => {
    const portraits = data?.portraits ?? [];
    return {
      portraits: portraits.some((p) => p.id === portrait.id)
        ? portraits.map((p) => (p.id === portrait.id ? portrait : p))
        : [...portraits, portrait],
    };
  });
}

export function usePortraitChanges(campaignId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = { campaignId };
  const onSuccess = (portrait: Portrait) => {
    put(queryClient, portrait);
  };
  return {
    paint: useMutation({
      mutationFn: (body: Body<'paintPortrait'>) => api('paintPortrait', { params, body }),
      onSuccess: (portrait) => {
        onSuccess(portrait);
        void queryClient.invalidateQueries({ queryKey: keys.images });
      },
      onError: toast.fail,
    }),
    upload: useMutation({
      mutationFn: (body: Body<'uploadPortrait'>) => api('uploadPortrait', { params, body }),
      onSuccess,
      onError: toast.fail,
    }),
    describe: useMutation({
      mutationFn: ({ id, description }: { id: string; description: string }) =>
        api('updatePortrait', { params: { portraitId: id }, body: { description } }),
      onSuccess,
      onError: toast.fail,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api('deletePortrait', { params: { portraitId: id } }),
      onSuccess: (_, id) => {
        queryClient.setQueryData<PortraitList>(keys.portraits(campaignId), (data) => ({
          portraits: data?.portraits.filter((p) => p.id !== id) ?? [],
        }));
      },
      onError: toast.fail,
    }),
  };
}
