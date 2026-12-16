import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/lib/queries.ts';
import type { NarrationEventT, OracleEvent, VoiceStatus } from '../src/lib/types.ts';
import { EventCard } from '../src/table/event-card.tsx';
import {
  DEFAULT_SETTINGS,
  pickVoice,
  speakWithBrowser,
  voicesFor,
} from '../src/table/voice/engines.ts';
import { GmVoiceProvider, narrationAudioUrl } from '../src/table/voice/gm-voice.tsx';
import { VoiceBanner, VoiceButton } from '../src/table/voice/voice-ui.tsx';
import { fateEvent } from './fixtures.ts';

// ── Voz del navegador y audio falsos ────────────────────────────────────────

class FakeUtterance {
  text: string;
  lang = '';
  voice: unknown = null;
  rate = 1;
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
};
const ON: VoiceStatus = {
  provider: 'elevenlabs',
  model: 'eleven_v4_turbo',
  creditsUsed: 12_300,
  creditsLimit: 121_000,
  available: true,
};

function table(status: VoiceStatus) {
  const client = new QueryClient();
  client.setQueryData(keys.voice, status);
  const ui = (events: OracleEvent[], extra: ReactNode = null) => (
    <QueryClientProvider client={client}>
      <GmVoiceProvider adventureId="adv" events={events} ready>
        <VoiceBanner />
        <VoiceButton />
        {events.map((e) => (
          <EventCard key={e.id} event={e} elementName={() => undefined} />
        ))}
        {extra}
      </GmVoiceProvider>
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

describe('el panel «Voz del GM»', () => {
  it('guarda «Narrar en esta pantalla» y dice los créditos del servidor', async () => {
    const user = userEvent.setup();
    render(table(ON)([]));
    await user.click(screen.getByRole('button', { name: 'Voz del GM' }));
    const dialog = screen.getByRole('dialog', { name: 'Voz del GM' });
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
