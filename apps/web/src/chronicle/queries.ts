/** Consultas y cambios de la crónica (D33). */
import type { Locale } from '@gme/content';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/toast.tsx';
import { api, type Body } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';

export const chronicleQuery = (adventureId: string, locale: Locale, live: number | false = false) =>
  queryOptions({
    queryKey: [...keys.chronicle(adventureId), locale],
    queryFn: () => api('getChronicle', { params: { adventureId }, query: { locale } }),
    // Cambia con casi todo lo que pasa en la Mesa: al abrirla se vuelve a pedir siempre.
    staleTime: 0,
    refetchInterval: live,
  });

/** Cambios de la versión pulida de un capítulo. */
export function useChapterChanges(adventureId: string, sceneId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = { adventureId, sceneId };
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: keys.chronicle(adventureId) });
  return {
    update: useMutation({
      mutationFn: (body: Body<'updateChapter'>) => api('updateChapter', { params, body }),
      onSuccess,
      onError: toast.fail,
    }),
    remove: useMutation({
      mutationFn: () => api('deleteChapter', { params }),
      onSuccess,
      onError: toast.fail,
    }),
  };
}
