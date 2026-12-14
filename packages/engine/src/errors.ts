export type EngineErrorCode =
  /** Entrada fuera de dominio (CF 12, tabla con 99 entradas, expresión de dados inválida…). */
  | 'INVALID_INPUT'
  /** Un dado devolvió un valor imposible (p. ej. un 11 en un d10 introducido a mano). */
  | 'INVALID_ROLL'
  /** La operación contradice una regla (Discovery Check con probabilidad menor que 50/50…). */
  | 'RULE_VIOLATION'
  /** La operación no está disponible en el estado actual (sin Peril Points, track concluido…). */
  | 'NOT_ALLOWED';

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: EngineErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.details = details;
  }
}
