/**
 * Servicios que pintan las ilustraciones (D26, docs/10). Cada uno recibe el mismo encargo y devuelve
 * los bytes de una imagen; el resto de la app no sabe cuál hay detrás.
 */
import type { IllustrationError, IllustrationShape, ImageService } from '@gme/contracts';

export interface ImageRequest {
  prompt: string;
  shape: IllustrationShape;
}

export interface ImageProvider {
  readonly id: ImageService;
  readonly model: string;
  generate(request: ImageRequest): Promise<{ image: Uint8Array }>;
}

/**
 * Fallo del servicio. `code` es lo que ve la mesa; el mensaje va al registro del servidor y no lleva
 * la clave ni lo que se pidió pintar.
 */
export class ImageError extends Error {
  readonly code: IllustrationError;
  readonly status: number | null;

  constructor(code: IllustrationError, message: string, status: number | null = null) {
    super(message);
    this.name = 'ImageError';
    this.code = code;
    this.status = status;
  }
}
