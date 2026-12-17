/**
 * Si la sesión caduca con la app abierta (p. ej. al volver a ella desde un aviso, D34), la primera
 * respuesta 401 lleva al login, y al entrar se vuelve a la misma página.
 */
import type { QueryClient } from '@tanstack/react-query';
import { isApiClientError } from './api.ts';
import { keys } from './queries.ts';

export function watchSessionLoss(queryClient: QueryClient, onLost: () => void): () => void {
  const check = (error: unknown) => {
    if (!isApiClientError(error) || error.status !== 401) return;
    // Sin sesión ya se está en el login: un código mal escrito también es un 401.
    if (!queryClient.getQueryData(keys.session)) return;
    queryClient.setQueryData(keys.session, null);
    onLost();
  };
  const queries = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') check(event.action.error);
  });
  const mutations = queryClient.getMutationCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error') check(event.action.error);
  });
  return () => {
    queries();
    mutations();
  };
}
