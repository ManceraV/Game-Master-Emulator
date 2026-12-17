/** Ajustes → Versión: el commit de esta pantalla y el aviso cuando el servidor ya tiene otra. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppVersion } from '../src/components/app-version.tsx';
import type { AppBuild } from '../src/lib/build.ts';
import { mockApi } from './fixtures.ts';

const BUILD: AppBuild = { id: '2026-12-17T15:20:00.000Z', commit: 'a1b2c3d' };

function show(server: { commit: string | null; build: string | null }, build = BUILD) {
  mockApi({ 'GET /api/v1/health': () => ({ status: 'ok', version: '1', ...server }) });
  const reload = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AppVersion build={build} reload={reload} />
    </QueryClientProvider>,
  );
  return reload;
}

describe('AppVersion', () => {
  it('dice que es la más nueva cuando el servidor sirve la misma compilación', async () => {
    show({ commit: 'a1b2c3d', build: BUILD.id });
    expect(await screen.findByText('Es la versión más nueva.')).toBeVisible();
    expect(screen.getByText('a1b2c3d')).toBeVisible();
    expect(screen.getByText(/· del /)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Recargar' })).toBeNull();
  });

  it('avisa de una versión nueva y recarga', async () => {
    const reload = show({ commit: 'f0f0f0f', build: '2026-12-18T09:00:00.000Z' });
    expect(await screen.findByText(/Hay una versión más nueva/)).toBeVisible();
    expect(screen.getByText('a1b2c3d')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Recargar' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('sin commit propio, toma el del servidor si son la misma compilación', async () => {
    show({ commit: 'f0f0f0f', build: BUILD.id }, { ...BUILD, commit: null });
    expect(await screen.findByText('f0f0f0f')).toBeVisible();
  });

  it('en desarrollo (sin compilación) no avisa de nada', async () => {
    show({ commit: null, build: null }, { id: 'dev', commit: null });
    expect(await screen.findByText('versión de desarrollo')).toBeVisible();
    expect(screen.queryByText(/Hay una versión más nueva/)).toBeNull();
  });
});
