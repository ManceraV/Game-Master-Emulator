/**
 * Imágenes que sube la mesa (D29). Se reducen aquí, antes de salir del navegador: pesan poco y
 * pierden lo que la cámara apunta en el archivo (dónde y cuándo se hizo la foto).
 */
import { UPLOAD_MAX_BYTES } from '@gme/contracts';

/** El navegador no sabe abrir el archivo, o no hay forma de que quepa. */
export class ImageFileError extends Error {}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, 0.85);
  });

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new ImageFileError());
    };
    reader.onerror = () => {
      reject(new ImageFileError());
    };
    reader.readAsDataURL(blob);
  });

/** La imagen, con el lado mayor en `maxSide` píxeles como mucho, como `data:`. */
export async function readImageFile(file: Blob, maxSide: number): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new ImageFileError();
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new ImageFileError();
  // Lo transparente queda blanco: un JPEG no lo guarda, y a los servicios de imágenes los confunde.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Safari no escribe WebP: devuelve un PNG, que pesa mucho más.
  let blob = await toBlob(canvas, 'image/webp');
  if (blob?.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg');
  if (!blob || blob.size > UPLOAD_MAX_BYTES) throw new ImageFileError();
  return toDataUrl(blob);
}

/** Lo que espera la API: el contenido sin el principio `data:…;base64,`. */
export const base64Of = (dataUrl: string): string => dataUrl.slice(dataUrl.indexOf(',') + 1);
