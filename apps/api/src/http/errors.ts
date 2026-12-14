import type { ApiErrorCode } from '@gme/contracts';
import { EngineError } from '@gme/engine';
import type { FastifyError, FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';

/** Error de un caso de uso; la capa HTTP lo traduce a `ApiError`. */
export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Lo ajeno responde igual que lo inexistente, para no filtrar qué ids existen. */
export const notFound = (what: string) => new AppError('NOT_FOUND', `${what} no existe.`, 404);
export const conflict = (message: string, details?: Record<string, unknown>) =>
  new AppError('CONFLICT', message, 409, details);
export const badRequest = (message: string, details?: Record<string, unknown>) =>
  new AppError('BAD_REQUEST', message, 400, details);
export const ruleViolation = (message: string, details?: Record<string, unknown>) =>
  new AppError('RULE_VIOLATION', message, 422, details);
export const unauthenticated = () =>
  new AppError('UNAUTHENTICATED', 'Inicia sesión para continuar.', 401);
export const forbidden = (message = 'No tienes permiso para esto.') =>
  new AppError('FORBIDDEN', message, 403);

const ENGINE_STATUS: Record<EngineError['code'], [ApiErrorCode, number]> = {
  INVALID_INPUT: ['BAD_REQUEST', 400],
  INVALID_ROLL: ['INVALID_ROLL', 422],
  RULE_VIOLATION: ['RULE_VIOLATION', 422],
  NOT_ALLOWED: ['CONFLICT', 409],
};

interface ErrorBody {
  error: { code: ApiErrorCode; message: string; details?: Record<string, unknown> };
}

export function toErrorBody(error: unknown): { status: number; body: ErrorBody } {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message, details: error.details } },
    };
  }
  if (error instanceof EngineError) {
    const [code, status] = ENGINE_STATUS[error.code];
    return { status, body: { error: { code, message: error.message, details: error.details } } };
  }
  const fastifyError = error as Partial<FastifyError> & { statusCode?: number };
  if (hasZodFastifySchemaValidationErrors(error)) {
    return {
      status: 400,
      body: {
        error: {
          code: 'BAD_REQUEST',
          message: 'La petición no es válida.',
          details: {
            issues: error.validation.map((v) => ({
              path: v.instancePath,
              message: v.message,
            })),
          },
        },
      },
    };
  }
  if (fastifyError.statusCode === 429) {
    return {
      status: 429,
      body: { error: { code: 'RATE_LIMITED', message: 'Demasiadas peticiones; espera un poco.' } },
    };
  }
  if (fastifyError.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
    return {
      status: 413,
      body: { error: { code: 'PAYLOAD_TOO_LARGE', message: 'La petición es demasiado grande.' } },
    };
  }
  const status = fastifyError.statusCode;
  if (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    !isResponseSerializationError(error)
  ) {
    return {
      status,
      body: {
        error: { code: 'BAD_REQUEST', message: fastifyError.message ?? 'Petición inválida.' },
      },
    };
  }
  return {
    status: 500,
    body: { error: { code: 'INTERNAL', message: 'Error interno. Ya lo estamos registrando.' } },
  };
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const { status, body } = toErrorBody(error);
    if (status >= 500) request.log.error({ err: error }, 'error no controlado');
    else request.log.info({ code: body.error.code, status }, 'petición rechazada');
    return reply.code(status).send(body);
  });
}
