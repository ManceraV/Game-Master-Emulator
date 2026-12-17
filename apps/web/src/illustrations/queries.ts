/** Consultas y cambios de las ilustraciones (D26). */
import { buildPath, ILLUSTRATION_IMAGE_PATH } from '@gme/contracts';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/toast.tsx';
import { api, type Body } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';
import type { Illustration, IllustrationList } from '../lib/types.ts';

/** Con alguna a medias se pregunta cada poco, por si el aviso en vivo no llega. */
const PAINTING_REFETCH_MS = 4000;

const whilePainting =
  (live: number | false) =>
  (query: { state: { data?: IllustrationList | undefined } }): number | false =>
    query.state.data?.illustrations.some((i) => i.status === 'pending')
      ? PAINTING_REFETCH_MS
      : live;

export const illustrationImageUrl = (illustrationId: string): string =>
  buildPath(ILLUSTRATION_IMAGE_PATH, { illustrationId });

export const imagesQuery = queryOptions({
  queryKey: keys.images,
  queryFn: () => api('getImages'),
  staleTime: 60_000,
});

export const illustrationsQuery = (adventureId: string, live: number | false = false) =>
  queryOptions({
    queryKey: keys.illustrations(adventureId),
    queryFn: () => api('listIllustrations', { params: { adventureId } }),
    refetchInterval: whilePainting(live),
  });

export const albumQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.album(campaignId),
    queryFn: () => api('listCampaignIllustrations', { params: { campaignId } }),
    refetchInterval: whilePainting(false),
  });

/** La pone (o la cambia) en la lista sin esperar a volver a pedirla. */
function put(queryClient: QueryClient, illustration: Illustration): void {
  queryClient.setQueryData<IllustrationList>(
    keys.illustrations(illustration.adventureId),
    (data) => {
      const others = data?.illustrations.filter((i) => i.id !== illustration.id) ?? [];
      return {
        illustrations: [...others, illustration].sort((a, b) =>
          a.createdAt < b.createdAt ? -1 : 1,
        ),
      };
    },
  );
  void queryClient.invalidateQueries({ queryKey: ['album'] });
  void queryClient.invalidateQueries({ queryKey: keys.images });
}

export function useCreateIllustration(adventureId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Body<'createIllustration'>) =>
      api('createIllustration', { params: { adventureId }, body }),
    onSuccess: (illustration) => {
      put(queryClient, illustration);
    },
    onError: toast.fail,
  });
}

export function useUploadIllustration(adventureId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Body<'uploadIllustration'>) =>
      api('uploadIllustration', { params: { adventureId }, body }),
    onSuccess: (illustration) => {
      put(queryClient, illustration);
    },
    onError: toast.fail,
  });
}

export function useIllustrationChanges(illustration: Illustration) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = { illustrationId: illustration.id };
  const onSuccess = (next: Illustration) => {
    put(queryClient, next);
  };
  return {
    retry: useMutation({
      mutationFn: () => api('retryIllustration', { params }),
      onSuccess,
      onError: toast.fail,
    }),
    caption: useMutation({
      mutationFn: (caption: string) => api('updateIllustration', { params, body: { caption } }),
      onSuccess,
      onError: toast.fail,
    }),
    remove: useMutation({
      mutationFn: () => api('deleteIllustration', { params }),
      onSuccess: () => {
        queryClient.setQueryData<IllustrationList>(
          keys.illustrations(illustration.adventureId),
          (data) => ({
            illustrations: data?.illustrations.filter((i) => i.id !== illustration.id) ?? [],
          }),
        );
        void queryClient.invalidateQueries({ queryKey: ['album'] });
      },
      onError: toast.fail,
    }),
  };
}
