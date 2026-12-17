/**
 * Cliente tipado de `/api/v1`, generado a partir del mapa `endpoints` de @gme/contracts.
 * Las jugadas (`play: true`) llevan `Idempotency-Key`: si se reintenta la misma acción, el servidor
 * devuelve el resultado ya registrado en vez de volver a tirar.
 */
import {
  ApiError,
  type ApiErrorCode,
  buildPath,
  type EndpointName,
  type Endpoints,
  type EndpointTypes,
  endpoints,
  IDEMPOTENCY_HEADER,
  LIVE_CLIENT_HEADER,
} from '@gme/contracts';

export type ClientErrorCode = ApiErrorCode | 'NETWORK' | 'UNKNOWN';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    status: number,
    code: ClientErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isApiClientError = (error: unknown): error is ApiClientError =>
  error instanceof ApiClientError;

/**
 * ¿Insistir no va a servir? Un corte o un servidor reiniciándose pasan solos, y un refresco en
 * segundo plano que falla por eso no debe quitar lo que ya se ve; perder el acceso, sí.
 */
export const isFinalError = (error: unknown): boolean =>
  isApiClientError(error) && error.status >= 400 && error.status < 500 && error.status !== 429;

type Types<N extends EndpointName> = EndpointTypes<Endpoints[N]>;
export type Response<N extends EndpointName> = Types<N>['response'];
export type Body<N extends EndpointName> = Types<N>['body'];
export type Params<N extends EndpointName> = Types<N>['params'];

/** Las claves cuyo tipo es `undefined` no se pasan; el resto son obligatorias. */
type Slot<K extends string, V> = [V] extends [undefined] ? { [P in K]?: never } : { [P in K]: V };

export type CallArgs<N extends EndpointName> = Slot<'params', Types<N>['params']> &
  Slot<'body', Types<N>['body']> & {
    query?: Types<N>['query'];
    /** Solo jugadas; si no se da, se genera una por llamada. */
    idempotencyKey?: string;
    signal?: AbortSignal;
    /** Que llegue aunque la página se esté cerrando o pase a segundo plano. */
    keepalive?: boolean;
  };

type NeedsArgs<N extends EndpointName> = [Types<N>['params']] extends [undefined]
  ? [Types<N>['body']] extends [undefined]
    ? false
    : true
  : true;

/** Argumentos obligatorios solo si el endpoint tiene parámetros de ruta o cuerpo. */
export type ApiRest<N extends EndpointName> =
  NeedsArgs<N> extends true ? [args: CallArgs<N>] : [args?: CallArgs<N>];

export const newIdempotencyKey = (): string => crypto.randomUUID();

/** Esta pestaña, para el canal en vivo (D23): los avisos de sus propios cambios no la refrescan. */
export const liveClientId: string = crypto.randomUUID();

function queryString(query: unknown): string {
  if (query === undefined || query === null || typeof query !== 'object') return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function toClientError(response: globalThis.Response): Promise<ApiClientError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Cuerpo vacío o no JSON: se usa el estado HTTP.
  }
  const parsed = ApiError.safeParse(payload);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiClientError(response.status, code, message, details);
  }
  const code: ClientErrorCode =
    response.status === 401
      ? 'UNAUTHENTICATED'
      : response.status === 404
        ? 'NOT_FOUND'
        : response.status === 429
          ? 'RATE_LIMITED'
          : 'UNKNOWN';
  return new ApiClientError(response.status, code, response.statusText || code);
}

export async function api<N extends EndpointName>(
  name: N,
  ...rest: ApiRest<N>
): Promise<Response<N>> {
  const def: Endpoints[EndpointName] = endpoints[name];
  const { params, body, query, idempotencyKey, signal, keepalive } = (rest[0] ?? {}) as {
    params?: Record<string, string>;
    body?: unknown;
    query?: unknown;
    idempotencyKey?: string;
    signal?: AbortSignal;
    keepalive?: boolean;
  };
  const url = buildPath(def.path, params) + queryString(query);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (def.method !== 'GET') headers[LIVE_CLIENT_HEADER] = liveClientId;
  if ('play' in def) headers[IDEMPOTENCY_HEADER] = idempotencyKey ?? newIdempotencyKey();

  let response: globalThis.Response;
  try {
    response = await fetch(url, {
      method: def.method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      credentials: 'same-origin',
      signal: signal ?? null,
      ...(keepalive && { keepalive }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiClientError(0, 'NETWORK', error instanceof Error ? error.message : 'network');
  }

  if (!response.ok) throw await toClientError(response);

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiClientError(response.status, 'UNKNOWN', 'Respuesta sin JSON.');
  }

  // En desarrollo se valida contra el contrato para detectar desajustes con la API cuanto antes.
  if (import.meta.env.DEV) {
    const checked = def.response.safeParse(json);
    if (!checked.success) {
      console.warn(`[api] ${name}: la respuesta no cumple el contrato`, checked.error.issues);
    }
  }
  return json as Response<N>;
}
