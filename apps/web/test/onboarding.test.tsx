import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import {
  buildCreateCampaign,
  buildFirstScene,
  initialDraft,
  OnboardingWizard,
} from '../src/onboarding/wizard.tsx';
import { ADVENTURE_ID, json, mockFetch, requestOf } from './fixtures.ts';

const created = () => json(201, { campaign: {}, adventureId: ADVENTURE_ID });
const started = () => json(200, { events: [], state: {} });

function renderWizard() {
  const onDone = vi.fn();
  const onTorDone = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <OnboardingWizard onDone={onDone} onTorDone={onTorDone} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { onDone, onTorDone, user: userEvent.setup() };
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('onboarding', () => {
  it('crea la campaña y después arranca la primera escena', async () => {
    const fetch = mockFetch(created, started);
    const { onDone, user } = renderWizard();
    const next = () => user.click(screen.getByRole('button', { name: 'Siguiente' }));

    // 1. Tipo: el primero es "una sesión".
    const kinds = within(
      screen.getByRole('radiogroup', { name: '¿Qué vas a jugar?' }),
    ).getAllByRole('radio');
    await user.click(kinds[0] as HTMLElement);
    await next();

    // 2. Sistema y tono.
    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'La torre');
    await user.type(screen.getByRole('textbox', { name: /Sistema de rol/ }), 'Mi sistema casero');
    await next();

    // 3. Personajes.
    await user.type(screen.getByRole('textbox', { name: 'Nombre' }), 'Ana');
    await user.type(
      screen.getByRole('textbox', { name: 'Concepto en una línea' }),
      'Cazadora de reliquias',
    );
    await next();

    // 4. Estilo.
    await user.click(screen.getByRole('radio', { name: /Narrativo/ }));
    await next();

    // 5. Primera escena.
    await user.click(screen.getByRole('radio', { name: /Tengo una idea/ }));
    await user.type(screen.getByRole('textbox', { name: 'Tu idea' }), 'Llego a la torre de noche');
    await user.type(
      screen.getByRole('textbox', { name: /Hilos iniciales/ }),
      'Encontrar al traidor{Enter}Salir de la ciudad',
    );
    await user.click(screen.getByRole('button', { name: 'Empezar a jugar' }));

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledWith(ADVENTURE_ID);
    });
    expect(fetch).toHaveBeenCalledTimes(2);

    const create = requestOf(fetch, 0);
    expect(create.url).toBe('/api/v1/campaigns');
    expect(create.method).toBe('POST');
    expect(create.body).toEqual({
      kind: 'oneShot',
      title: 'La torre',
      rpgSystem: 'Mi sistema casero',
      genres: [],
      playMode: 'solo',
      ruleset: 'generic',
      characters: [{ name: 'Ana', concept: 'Cazadora de reliquias' }],
      preset: 'narrative',
      suggestedMeaningTables: [],
      firstAdventure: { threads: ['Encontrar al traidor', 'Salir de la ciudad'], characters: [] },
    });

    const first = requestOf(fetch, 1);
    expect(first.url).toBe(`/api/v1/adventures/${ADVENTURE_ID}/scenes/first`);
    expect(first.method).toBe('POST');
    expect(first.body).toEqual({ strategy: 'idea', idea: 'Llego a la torre de noche' });
    expect(first.headers.get('idempotency-key')).toBeTruthy();
  });

  it('The One Ring sale el primero y lleva al creador de héroes', async () => {
    const fetch = mockFetch(
      () => json(201, { campaign: { id: 'c-tor' }, adventureId: ADVENTURE_ID }),
      started,
    );
    const { onDone, onTorDone, user } = renderWizard();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    const rules = within(screen.getByRole('radiogroup', { name: 'Reglas' })).getAllByRole('radio');
    expect(rules[0]).toHaveAccessibleName(/The One Ring — modo Strider \(sin GM\)/);
    // Escribir el nombre también lo ofrece.
    await user.type(screen.getByRole('textbox', { name: /Sistema de rol/ }), 'anillo');
    await user.click(screen.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }));
    expect(screen.getByRole('textbox', { name: /Sistema de rol/ })).toHaveValue('The One Ring');
    expect(screen.getByText(/Reglas incluidas: creador de personajes/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Empezar ya con valores por defecto' }));
    await waitFor(() => {
      expect(onTorDone).toHaveBeenCalledWith({ campaignId: 'c-tor', adventureId: ADVENTURE_ID });
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(requestOf(fetch, 0).body).toMatchObject({
      ruleset: 'tor-strider',
      rpgSystem: 'The One Ring',
      genres: ['fantasy'],
      characters: [],
    });
  });

  it('"empezar ya" usa los valores por defecto', async () => {
    const fetch = mockFetch(created, started);
    const { onDone, user } = renderWizard();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Empezar ya con valores por defecto' }));

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledWith(ADVENTURE_ID);
    });
    expect(requestOf(fetch, 0).body).toMatchObject({
      kind: 'adventure',
      title: 'Nueva aventura',
      rpgSystem: 'Otro / sistema propio',
      characters: [],
      preset: 'classic',
    });
    expect(requestOf(fetch, 1).body).toEqual({ strategy: 'randomEvent' });
  });

  it('si la primera escena falla, entra igualmente en la Mesa', async () => {
    mockFetch(created, () => json(500, { error: { code: 'INTERNAL', message: 'Boom' } }));
    const { onDone, user } = renderWizard();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Empezar ya con valores por defecto' }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledWith(ADVENTURE_ID);
    });
  });

  it('si la campaña no se crea, se queda en el asistente', async () => {
    const fetch = mockFetch(() =>
      json(400, { error: { code: 'BAD_REQUEST', message: 'Título demasiado largo' } }),
    );
    const { onDone, user } = renderWizard();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Empezar ya con valores por defecto' }));
    expect(await screen.findByText('Título demasiado largo')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('borrador del onboarding', () => {
  it('solo manda los ajustes completos si se personalizaron', () => {
    const draft = initialDraft();
    const defaults = { title: 'T', system: 'S' };
    expect(buildCreateCampaign(draft, defaults)).not.toHaveProperty('ruleSettings');
  });

  it('la estrategia "inspírame" manda hasta 4 tablas', () => {
    const draft = {
      ...initialDraft(),
      strategy: 'meaning' as const,
      meaningTableIds: ['a', 'b', 'c', 'd', 'e'],
    };
    expect(buildFirstScene(draft)).toEqual({
      strategy: 'meaning',
      meaningTableIds: ['a', 'b', 'c', 'd'],
    });
  });

  it('una idea vacía no se envía', () => {
    const draft = { ...initialDraft(), strategy: 'idea' as const, idea: '   ' };
    expect(buildFirstScene(draft)).toEqual({ strategy: 'idea' });
  });
});
