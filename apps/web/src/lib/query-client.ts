import { QueryClient } from '@tanstack/react-query';
import { isApiClientError } from './api.ts';

/** Los 4xx no se reintentan: repetir no cambia la respuesta. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) =>
          count < 2 && !(isApiClientError(error) && error.status >= 400 && error.status < 500),
      },
      mutations: { retry: false },
    },
  });
}
