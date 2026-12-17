/**
 * Lo común al hablar con un servicio de imágenes: plazo, errores legibles y descargas. Los mensajes
 * van al registro del servidor, así que solo llevan el código del error: nunca la clave ni lo que se
 * pidió pintar, que algunos servicios repiten en su respuesta.
 */
import type { IllustrationError } from '@gme/contracts';
import { ImageError } from './provider.ts';

/** Plazo de una ilustración entera, con sus esperas. El más lento documentado son 2 minutos. */
const DEADLINE_MS = 170_000;
/** Una imagen de 1 megapíxel ocupa 1–3 MB; esto es solo un tope de cordura. */
const MAX_BYTES = 20 * 1024 * 1024;

export interface Transport {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}

export interface Reply {
  status: number;
  body: unknown;
}

/** Entra en un JSON desconocido sin fiarse de su forma: `dig(body, 'data', 0, 'url')`. */
export function dig(value: unknown, ...path: (string | number)[]): unknown {
  let at = value;
  for (const key of path) {
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string | number, unknown>)[key];
  }
  return at;
}

export const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;

const REFUSED =
  /moderat|content.?policy|content_blocked|safety|prohibited|blocklist|recitation|spii|image_other/i;
const NO_CREDIT =
  /insufficient_(credits|quota|funds)|insufficient funds|exhausted|balance|spend_limit|usage_limit|daily_limit|quota|payment_required|is locked/i;
const BAD_KEY =
  /api[ _-]?key|authentication|unauthori[sz]ed|permission|rejected_key|access_denied/i;

/** Dónde pone cada servicio el motivo de un error. */
const REASONS: readonly (string | number)[][] = [
  ['error', 'code'],
  ['error', 'type'],
  ['error', 'message'],
  ['error'],
  ['errors', 0, 'code'],
  ['detail', 'code'],
  ['detail', 'status'],
  ['detail', 0, 'type'],
  ['detail'],
  ['type'],
  ['code'],
  ['reject_reason'],
  ['failure_reason'],
];

function reasons(body: unknown): string[] {
  return REASONS.map((path) => text(dig(body, ...path))).filter((r) => r !== null);
}

/** Qué significa un código en un servicio concreto, si se aparta de lo habitual. */
export type StatusKinds = Readonly<Partial<Record<number, IllustrationError>>>;

function kindOf(status: number, why: string, special: StatusKinds): IllustrationError {
  if (REFUSED.test(why)) return 'refused';
  if (NO_CREDIT.test(why) || status === 402 || status === 429) return 'credits';
  if (BAD_KEY.test(why)) return 'key';
  return special[status] ?? (status === 401 || status === 403 ? 'key' : 'failed');
}

export class ImageCall {
  readonly name: string;
  private readonly transport: Transport;
  private readonly statuses: StatusKinds;
  private readonly signal = AbortSignal.timeout(DEADLINE_MS);

  constructor(name: string, transport: Transport, statuses: StatusKinds = {}) {
    this.name = name;
    this.transport = transport;
    this.statuses = statuses;
  }

  fail(code: IllustrationError, what: string, status: number | null = null): ImageError {
    return new ImageError(code, `${this.name} ${what}.`, status);
  }

  /** Un error a partir de la respuesta: su clase para la mesa y su código para el registro. */
  fault({ status, body }: Reply, kind?: IllustrationError): ImageError {
    const why = reasons(body);
    const code = why.find((r) => /^[\w.-]{3,60}$/.test(r)) ?? 'sin código';
    return this.fail(
      kind ?? kindOf(status, why.join(' '), this.statuses),
      `respondió ${String(status)}: ${code}`,
      status,
    );
  }

  private async fetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.transport.fetch(url, { ...init, signal: this.signal });
    } catch (error) {
      throw this.lost(error);
    }
  }

  private lost(error: unknown): ImageError {
    const late = this.signal.aborted || (error instanceof Error && error.name === 'TimeoutError');
    return late
      ? this.fail('timeout', 'no respondió a tiempo')
      : this.fail('failed', 'no responde');
  }

  async json(
    url: string,
    headers: Record<string, string>,
    body?: Record<string, unknown>,
  ): Promise<Reply> {
    const response = await this.fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...headers,
        accept: 'application/json',
        ...(body && { 'content-type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    let raw: string;
    try {
      raw = await response.text();
    } catch (error) {
      throw this.lost(error);
    }
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Una página de error de un proxy: basta con el estado.
    }
    const reply = { status: response.status, body: parsed };
    if (!response.ok) throw this.fault(reply);
    return reply;
  }

  /** Deja un archivo donde diga el servicio. La dirección ya lleva el permiso: la clave no va. */
  async put(url: string, headers: Headers, file: Uint8Array): Promise<void> {
    if (!url.startsWith('https://')) throw this.fail('failed', 'no dio dónde subir el retrato');
    const response = await this.fetch(url, { method: 'PUT', headers, body: Buffer.from(file) });
    await response.body?.cancel();
    if (!response.ok) {
      throw this.fail('failed', `no aceptó el retrato (${String(response.status)})`);
    }
  }

  /** Espera entre consulta y consulta, hasta que se acabe el plazo. */
  async pause(ms: number): Promise<void> {
    if (this.signal.aborted) throw this.fail('timeout', 'no acabó a tiempo');
    await this.transport.sleep(ms);
  }

  base64(value: unknown): Uint8Array {
    const data = text(value);
    if (!data) throw this.fail('failed', 'no devolvió ninguna imagen');
    return new Uint8Array(Buffer.from(data.replace(/^data:[^,]*,/, ''), 'base64'));
  }

  /** Baja la imagen de donde diga el servicio, sin mandar la clave. Las direcciones caducan. */
  async download(value: unknown): Promise<Uint8Array> {
    const url = text(value);
    if (url?.startsWith('data:')) return this.base64(url);
    if (!url?.startsWith('https://')) throw this.fail('failed', 'no devolvió ninguna imagen');
    const response = await this.fetch(url, {});
    if (!response.ok) {
      throw this.fail('failed', `no dejó bajar la imagen (${String(response.status)})`);
    }
    const size = Number(response.headers.get('content-length') ?? 0);
    if (size > MAX_BYTES) throw this.fail('failed', 'devolvió una imagen enorme');
    try {
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      throw this.lost(error);
    }
  }
}
