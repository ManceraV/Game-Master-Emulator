/** Canal en vivo (D23): cuándo se refresca la Mesa y qué pasa cuando el canal se corta. */
import { LIVE_CLIENT_HEADER, LIVE_READY_EVENT } from '@gme/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTableSharing } from '../src/campaign/sharing.tsx';
import { api, ApiClientError, isFinalError, liveClientId } from '../src/lib/api.ts';
import { LIVE_GATHER_MS, openLive, refreshCampaign } from '../src/lib/live.ts';
import { BACKUP_REFETCH_MS, keys, LIVE_REFETCH_MS, SHARED_REFETCH_MS } from '../src/lib/queries.ts';

/** Lo justo de `EventSource`, manejado a mano. */
class FakeSource extends EventTarget {
  static readonly CLOSED = 2;
  static opened: FakeSource[] = [];
  static get last(): FakeSource {
    const source = FakeSource.opened.at(-1);
    if (!source) throw new Error('No se ha abierto ningún canal.');
    return source;
  }
  readyState = 0;
  onmessage: ((message: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly url: string;
  constructor(url: string) {
    super();
    this.url = url;
    FakeSource.opened.push(this);
  }
  ready() {
    this.readyState = 1;
    this.dispatchEvent(new Event(LIVE_READY_EVENT));
  }
  say(data: unknown) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }));
  }
  fail(closed: boolean) {
    this.readyState = closed ? FakeSource.CLOSED : 0;
    this.onerror?.();
  }
  close() {
    this.readyState = FakeSource.CLOSED;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSource.opened = [];
  vi.stubGlobal('EventSource', FakeSource);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('el canal', () => {
  const start = () => {
    const onChange = vi.fn();
    const onStatus = vi.fn();
    const close = openLive('camp-1', { onChange, onStatus });
    return { onChange, onStatus, close };
  };

  it('hasta el saludo del servidor no se da por conectado; al conectar, se pone al día', () => {
    const { onChange, onStatus } = start();
    expect(FakeSource.last.url).toBe('/api/v1/campaigns/camp-1/live');
    expect(onStatus).not.toHaveBeenCalled();
    FakeSource.last.ready();
    expect(onStatus).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(LIVE_GATHER_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('junta los avisos seguidos y no hace caso de los de esta pestaña', () => {
    const { onChange } = start();
    FakeSource.last.ready();
    vi.advanceTimersByTime(LIVE_GATHER_MS);
    onChange.mockClear();

    FakeSource.last.say({ by: liveClientId });
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();

    FakeSource.last.say({ by: null });
    FakeSource.last.say({ by: 'otra-pestana' });
    vi.advanceTimersByTime(LIVE_GATHER_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
    FakeSource.last.say({ by: null });
    vi.advanceTimersByTime(LIVE_GATHER_MS);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('un corte de red lo reintenta el navegador; si queda cerrado, se vuelve a abrir esperando más cada vez', () => {
    const { onStatus, close } = start();
    FakeSource.last.ready();
    FakeSource.last.fail(false);
    expect(onStatus).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(60_000);
    expect(FakeSource.opened).toHaveLength(1);

    FakeSource.last.fail(true);
    vi.advanceTimersByTime(1000);
    expect(FakeSource.opened).toHaveLength(2);
    FakeSource.last.fail(true);
    vi.advanceTimersByTime(1000);
    expect(FakeSource.opened).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(FakeSource.opened).toHaveLength(3);

    FakeSource.last.fail(true);
    close();
    vi.advanceTimersByTime(120_000);
    expect(FakeSource.opened).toHaveLength(3);
  });

  it('sin `EventSource` no hace nada', () => {
    vi.stubGlobal('EventSource', undefined);
    const { onStatus, close } = start();
    close();
    expect(onStatus).not.toHaveBeenCalled();
  });
});

it('el refresco marca lo de la campaña y lo de la aventura abierta, no lo demás', () => {
  const queryClient = new QueryClient();
  const changed = [
    keys.campaign('c1'),
    keys.adventure('a1'),
    keys.events('a1'),
    keys.journal('a1'),
  ];
  const kept = [keys.session, keys.meaningTables, keys.campaign('c2')];
  for (const key of [...changed, ...kept]) queryClient.setQueryData(key, {});
  refreshCampaign(queryClient, 'c1');
  const invalidated = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated;
  expect(changed.map(invalidated)).toEqual([true, true, true, true]);
  expect(kept.map(invalidated)).toEqual([false, false, false]);
});

it('la Mesa sondea deprisa solo mientras el canal no funciona', () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(keys.members('c1'), { members: [{}] });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(() => useTableSharing('c1'), { wrapper });
  expect(result.current).toMatchObject({ live: LIVE_REFETCH_MS, liveExtra: false });
  act(() => {
    queryClient.setQueryData(keys.members('c1'), { members: [{}, {}] });
    vi.advanceTimersByTime(10);
  });
  expect(result.current).toMatchObject({ live: SHARED_REFETCH_MS, liveExtra: SHARED_REFETCH_MS });

  const { last } = FakeSource;
  act(() => {
    last.ready();
  });
  expect(result.current).toMatchObject({ live: BACKUP_REFETCH_MS, liveExtra: BACKUP_REFETCH_MS });
  act(() => {
    last.fail(false);
  });
  expect(result.current).toMatchObject({ live: SHARED_REFETCH_MS });
  unmount();
  expect(last.readyState).toBe(FakeSource.CLOSED);
});

it('los cambios dicen qué pestaña los hace; las lecturas, no', async () => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } })),
  );
  vi.stubGlobal('fetch', fetch);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await api('getCampaign', { params: { campaignId: 'c1' } });
  await api('leaveCampaign', { params: { campaignId: 'c1' } });
  const header = (n: number) =>
    new Headers(fetch.mock.calls[n]?.[1].headers).get(LIVE_CLIENT_HEADER);
  expect(header(0)).toBeNull();
  expect(header(1)).toBe(liveClientId);
});

it('un refresco fallido solo quita la página si se ha perdido el acceso', () => {
  expect(isFinalError(new ApiClientError(404, 'NOT_FOUND', ''))).toBe(true);
  expect(isFinalError(new ApiClientError(401, 'UNAUTHENTICATED', ''))).toBe(true);
  expect(isFinalError(new ApiClientError(0, 'NETWORK', ''))).toBe(false);
  expect(isFinalError(new ApiClientError(502, 'UNKNOWN', ''))).toBe(false);
  expect(isFinalError(new ApiClientError(429, 'RATE_LIMITED', ''))).toBe(false);
  expect(isFinalError(null)).toBe(false);
});
