import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { keys } from '../src/lib/queries.ts';
import type { NarrationEventT, OracleEvent, VoiceStatus } from '../src/lib/types.ts';
import type { CampaignVoices } from '@gme/contracts';
import { EventCard } from '../src/table/event-card.tsx';
import { browserVoiceFor, castingOf } from '../src/table/voice/casting.ts';
import {
  DEFAULT_SETTINGS,
  pickVoice,
  speakWithBrowser,
  voicesFor,
} from '../src/table/voice/engines.ts';
import { GmVoiceProvider, narrationAudioUrl } from '../src/table/voice/gm-voice.tsx';
import { VoiceBanner, VoiceButton } from '../src/table/voice/voice-ui.tsx';
import { CAMPAIGN_ID, fateEvent, json } from './fixtures.ts';

// ── Voz del navegador y audio falsos ────────────────────────────────────────

class FakeUtterance {
  text: string;
  lang = '';
  voice: unknown = null;
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

const voice = (name: string, lang: string) =>
  ({ name, lang, voiceURI: name, default: false, localService: true }) as SpeechSynthesisVoice;

const VOICES = [
  voice('Microsoft Sabina', 'es-MX'),
  voice('Microsoft Dalia Online (Natural) - Spanish (Mexico)', 'es-MX'),
  voice('Google español', 'es-ES'),
  voice('Google español de Estados Unidos', 'es-US'),
  voice('Microsoft Zira', 'en-US'),
];

let spoken: FakeUtterance[];
let audios: FakeAudio[];
let audioWorks: boolean;

class FakeAudio {
  src: string;
  volume = 1;
  private listeners: Record<string, (() => void)[]> = {};
  constructor(src: string) {
    this.src = src;
    audios.push(this);
  }
  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ??= []).push(fn);
  }
  play() {
    queueMicrotask(() => {
      for (const fn of this.listeners[audioWorks ? 'ended' : 'error'] ?? []) fn();
    });
    return Promise.resolve();
  }
  pause() {
    // Nada que parar.
  }
}

beforeEach(() => {
  spoken = [];
  audios = [];
  audioWorks = true;
  localStorage.clear();
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('speechSynthesis', {
    speak: (u: FakeUtterance) => {
      spoken.push(u);
      queueMicrotask(() => u.onend?.());
    },
    cancel: vi.fn(),
    getVoices: () => VOICES,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response('{}', { status: 404 }))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Ayudas ──────────────────────────────────────────────────────────────────

function narration(seq: number, text: string, plain = text): NarrationEventT {
  return {
    ...fateEvent(),
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    seq,
    kind: 'narration',
    input: { text },
    value: { plain, characters: plain.length },
    rolls: [],
    trace: [],
  } as unknown as NarrationEventT;
}

const OFF: VoiceStatus = {
  provider: null,
  model: null,
  creditsUsed: 0,
  creditsLimit: 0,
  available: false,
  castProblem: null,
};
const ON: VoiceStatus = {
  provider: 'elevenlabs',
  model: 'eleven_v4_turbo',
  creditsUsed: 12_300,
  creditsLimit: 121_000,
  available: true,
  castProblem: null,
};

const NO_CAST: CampaignVoices = { cast: [], ids: {}, serverSlots: [] };

function table(status: VoiceStatus, voices: CampaignVoices = NO_CAST, role = 'owner') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(keys.voice, status);
  client.setQueryData(keys.campaignVoices(CAMPAIGN_ID), voices);
  client.setQueryData(keys.campaign(CAMPAIGN_ID), { id: CAMPAIGN_ID, role });
  client.setQueryData(keys.elements(CAMPAIGN_ID), { elements: [] });
  const ui = (events: OracleEvent[], extra: ReactNode = null) => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <GmVoiceProvider campaignId={CAMPAIGN_ID} adventureId="adv" events={events} ready>
          <VoiceBanner />
          <VoiceButton />
          {events.map((e) => (
            <EventCard key={e.id} event={e} elementName={() => undefined} />
          ))}
          {extra}
        </GmVoiceProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
  return ui;
}

const enable = () => {
  localStorage.setItem('gme.voice', JSON.stringify({ ...DEFAULT_SETTINGS, enabled: true }));
};

// ── Pruebas ─────────────────────────────────────────────────────────────────

describe('voces del navegador', () => {
  it('prefiere el español de México y, dentro, las naturales', () => {
    expect(voicesFor(VOICES, 'es').map((v) => v.name)).toEqual([
      'Microsoft Dalia Online (Natural) - Spanish (Mexico)',
      'Microsoft Sabina',
      'Google español de Estados Unidos',
      'Google español',
    ]);
    expect(pickVoice(VOICES, 'es', 'Microsoft Sabina')?.name).toBe('Microsoft Sabina');
    expect(pickVoice(VOICES, 'es', 'ya no está')?.lang).toBe('es-MX');
    expect(pickVoice(VOICES, 'en', null)?.name).toBe('Microsoft Zira');
  });

  it('lee frase a frase con el estilo de cada marca', async () => {
    await speakWithBrowser(
      '[susurro] Nadie la tocó. [normal] ¿Qué hacen?',
      { ...DEFAULT_SETTINGS, rate: 1, volume: 1 },
      'es',
      new AbortController().signal,
      castingOf([]),
    );
    expect(spoken.map((u) => [u.text, u.rate, u.volume, u.lang])).toEqual([
      ['Nadie la tocó.', 0.85, 0.5, 'es-MX'],
      ['¿Qué hacen?', 1, 1, 'es-MX'],
    ]);
  });
});

describe('la Mesa lee lo que narra el GM', () => {
  it('con «Narrar en esta pantalla», lee solo lo nuevo, no el historial', async () => {
    enable();
    const ui = table(OFF);
    const old = narration(1, 'Antes.');
    const { rerender } = render(ui([old]));
    expect(spoken).toHaveLength(0);
    rerender(ui([old, narration(2, 'La puerta cede.')]));
    await waitFor(() => {
      expect(spoken.map((u) => u.text)).toEqual(['La puerta cede.']);
    });
  });

  it('sin «Narrar en esta pantalla» no lee sola; «Escuchar» la lee', async () => {
    const user = userEvent.setup();
    const ui = table(OFF);
    const { rerender } = render(ui([]));
    const fresh = narration(1, '[pausa corta] Llueve.', 'Llueve.');
    rerender(ui([fresh]));
    const card = screen.getByRole('article', { name: 'Narración del GM' });
    expect(within(card).getByText('Llueve.')).toBeInTheDocument();
    expect(spoken).toHaveLength(0);
    await user.click(within(card).getByRole('button', { name: 'Escuchar' }));
    await waitFor(() => {
      expect(spoken.map((u) => u.text)).toEqual(['Llueve.']);
    });
  });

  it('con voz en el servidor reproduce su audio; si falla, la del navegador', async () => {
    enable();
    const ui = table(ON);
    const { rerender } = render(ui([]));
    const first = narration(1, 'Primera.');
    rerender(ui([first]));
    await waitFor(() => {
      expect(audios.map((a) => a.src)).toEqual([narrationAudioUrl('adv', first.id)]);
    });
    expect(spoken).toHaveLength(0);

    audioWorks = false;
    rerender(ui([first, narration(2, 'Segunda.')]));
    await waitFor(() => {
      expect(spoken.map((u) => u.text)).toEqual(['Segunda.']);
    });
    expect(audios).toHaveLength(2);
  });

  it('si el navegador pide un clic, avisa y la lee al pulsar «Escuchar»', async () => {
    const user = userEvent.setup();
    enable();
    Object.defineProperty(navigator, 'userActivation', {
      value: { hasBeenActive: false },
      configurable: true,
    });
    try {
      const ui = table(OFF);
      const { rerender } = render(ui([]));
      rerender(ui([narration(1, 'Uno.'), narration(2, 'Dos.')]));
      const banner = await screen.findByRole('status');
      expect(banner).toHaveTextContent('Hay 2 narraciones nuevas del GM.');
      expect(spoken).toHaveLength(0);
      await user.click(within(banner).getByRole('button', { name: 'Escuchar' }));
      await waitFor(() => {
        expect(spoken.map((u) => u.text)).toEqual(['Uno.', 'Dos.']);
      });
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      Reflect.deleteProperty(navigator, 'userActivation');
    }
  });
});

describe('el panel «Voz y sonido»', () => {
  it('guarda «Narrar en esta pantalla» y dice los créditos del servidor', async () => {
    const user = userEvent.setup();
    render(table(ON)([]));
    await user.click(screen.getByRole('button', { name: 'Voz y sonido' }));
    const dialog = screen.getByRole('dialog', { name: 'Voz y sonido' });
    expect(
      within(dialog).getByText(/ElevenLabs \(eleven_v4_turbo\): 12.300 de 121.000 créditos/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Narrar en esta pantalla' }));
    expect(JSON.parse(localStorage.getItem('gme.voice') ?? '{}')).toMatchObject({ enabled: true });
    expect(within(dialog).getByRole('combobox', { name: 'Voz' })).toHaveDisplayValue(
      /^La mejor disponible \(Microsoft Dalia Online/,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Probar la voz' }));
    await waitFor(() => {
      expect(spoken.length).toBeGreaterThan(0);
    });
    // La prueba es siempre con la voz del navegador: no gasta créditos.
    expect(audios).toHaveLength(0);
  });
});

describe('varias voces (D27)', () => {
  const CAST: CampaignVoices = {
    cast: [
      { name: 'Osric', voice: 'deepMale', by: 'gm' },
      { name: 'Berit', voice: 'female', by: 'table' },
    ],
    ids: { female: 'vozfemenina1' },
    serverSlots: ['narrator', 'male'],
  };
  const openPanel = async (ui: ReactNode) => {
    const user = userEvent.setup();
    render(ui);
    await user.click(screen.getByRole('button', { name: 'Voz y sonido' }));
    const dialog = screen.getByRole('dialog', { name: 'Voz y sonido' });
    return {
      user,
      section: within(dialog).getByRole('region', { name: 'Voces de los personajes' }),
    };
  };
  /** Contesta a los PATCH con lo mismo y apunta sus cuerpos. */
  const patches = () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.method === 'PATCH') bodies.push(JSON.parse(init.body as string));
        return Promise.resolve(json(200, CAST));
      }),
    );
    return bodies;
  };

  it('el navegador usa otra voz para cada personaje y, si no alcanza, cambia el tono', () => {
    const ours = voicesFor(
      [...VOICES, voice('Microsoft Jorge Online (Natural) - Spanish (Mexico)', 'es-MX')],
      'es',
    );
    const narrator = pickVoice(ours, 'es', null);
    const name = (type: Parameters<typeof browserVoiceFor>[0]) =>
      browserVoiceFor(type, ours, narrator).voice?.name;
    expect(narrator?.name).toContain('Dalia');
    expect(name('male')).toContain('Jorge');
    expect(name('female')).toBe('Microsoft Sabina');
    // Solo hay una grave: el tono los distingue.
    expect(name('creature')).toContain('Jorge');
    expect(browserVoiceFor('creature', ours, narrator).pitch).toBeLessThan(
      browserVoiceFor('male', ours, narrator).pitch,
    );
    const only = VOICES.slice(1, 2);
    expect(browserVoiceFor('male', only, only[0] ?? null).voice).toBe(only[0]);
  });

  it('lee cada frase con la voz de quien habla', async () => {
    await speakWithBrowser(
      'La puerta cede. [voz: Osric] ¡Atrás! [narrador] Silencio.',
      DEFAULT_SETTINGS,
      'es',
      new AbortController().signal,
      castingOf(CAST.cast),
    );
    expect(spoken.map((u) => [u.text, u.pitch])).toEqual([
      ['La puerta cede.', 1],
      ['¡Atrás!', 0.7],
      ['Silencio.', 1],
    ]);
    expect(spoken[1]?.voice).not.toBe(spoken[0]?.voice);
    expect(spoken[2]?.voice).toBe(spoken[0]?.voice);
  });

  it('el panel enseña el reparto y lo cambia', async () => {
    const bodies = patches();
    const { user, section } = await openPanel(table(OFF, CAST)([]));
    expect(section).toHaveTextContent('la eligió Claude');
    await user.selectOptions(within(section).getByLabelText(/^Osric/), 'creature');
    await user.type(within(section).getByLabelText('Personaje'), 'Guardia');
    await user.click(within(section).getByRole('button', { name: 'Añadir' }));
    await user.click(within(section).getByRole('button', { name: 'Quitar la voz de Berit' }));
    await waitFor(() => {
      expect(bodies).toEqual([
        { cast: [{ name: 'Osric', voice: 'creature' }] },
        { cast: [{ name: 'Guardia', voice: 'male' }] },
        { cast: [{ name: 'Berit', voice: null }] },
      ]);
    });
    // Sin ElevenLabs no hay ids que poner.
    expect(within(section).queryByText('Voces de ElevenLabs de esta campaña')).toBeNull();
  });

  it('quien creó la campaña pone los ids de ElevenLabs', async () => {
    const bodies = patches();
    const { user, section } = await openPanel(
      table({ ...ON, castProblem: 'voice_not_found' }, CAST)([]),
    );
    expect(within(section).getByRole('alert')).toHaveTextContent('voice_not_found');
    await user.click(within(section).getByText('Voces de ElevenLabs de esta campaña'));
    const field = (name: string) => within(section).getByRole('textbox', { name });
    expect(field('Masculina')).toHaveAttribute('placeholder', 'La del servidor');
    expect(field('Anciano')).toHaveAttribute('placeholder', 'La más parecida');
    const save = within(section).getByRole('button', { name: 'Guardar' });
    expect(save).toBeDisabled();
    await user.type(field('Masculina grave'), 'corto');
    expect(save).toBeDisabled();
    await user.type(field('Masculina grave'), 'YaNo123');
    await user.clear(field('Femenina'));
    await user.click(save);
    await waitFor(() => {
      expect(bodies).toEqual([{ ids: { deepMale: 'cortoYaNo123', female: null } }]);
    });
  });

  it('quien solo juega no ve los ids', async () => {
    const { section } = await openPanel(table(ON, CAST, 'player')([]));
    expect(within(section).queryByText('Voces de ElevenLabs de esta campaña')).toBeNull();
  });
});
