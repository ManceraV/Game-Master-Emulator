/** Pintores falsos para las pruebas de ilustraciones y retratos: no se llama a ningún servicio. */
import type { ImageProvider, ImageRequest } from '../src/modules/images/provider.ts';

/** PNG de 3 × 2: solo la cabecera, que es lo que mira el servidor. */
export const PNG = Uint8Array.from(
  Buffer.from('89504e470d0a1a0a0000000d4948445200000003000000020802000000', 'hex'),
);

export type Painter = ImageProvider & { prompts: string[]; orders: ImageRequest[] };

/** `outcome` decide cómo acaba cada encargo. */
export function painter(
  id: ImageProvider['id'],
  outcome: (order: ImageRequest) => Promise<{ image: Uint8Array }> = () =>
    Promise.resolve({ image: PNG }),
  referenceName: ImageProvider['referenceName'] = (index) => `Image ${String(index + 1)}`,
): Painter {
  const orders: ImageRequest[] = [];
  return {
    id,
    model: `${id}-prueba`,
    referenceName,
    orders,
    get prompts() {
      return orders.map((o) => o.prompt);
    },
    generate(order) {
      orders.push(order);
      return outcome(order);
    },
  };
}
