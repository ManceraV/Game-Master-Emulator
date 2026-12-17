/**
 * Servicios que pintan ilustraciones (D26) y retratos (D29), docs/10. Cada uno recibe el mismo encargo y devuelve
 * los bytes de una imagen; el resto de la app no sabe cuál hay detrás.
 */
import type { IllustrationError, IllustrationShape, ImageService } from '@gme/contracts';

/** Un retrato que acompaña al encargo para que el personaje se parezca. */
export interface ImageReference {
  image: Uint8Array;
  mime: string;
}

export interface ImageRequest {
  prompt: string;
  shape: IllustrationShape;
  references?: readonly ImageReference[];
}

export interface ImageProvider {
  readonly id: ImageService;
  readonly model: string;
  /**
   * Cómo se nombra en el encargo la imagen adjunta número `index` (desde 0); `null` si el servicio no
   * acepta imágenes de referencia.
   */
  readonly referenceName: ((index: number) => string) | null;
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
