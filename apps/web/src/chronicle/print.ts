/** Imprimir el libro, o guardarlo como PDF desde el mismo diálogo del navegador. */

/** Con mala conexión se imprime igual, con las imágenes que hayan llegado. */
const IMAGES_WAIT_MS = 15_000;

/** Las imágenes se cargan al llegar a ellas; para imprimir hacen falta todas. */
async function loadImages(root: ParentNode): Promise<void> {
  const images = [...root.querySelectorAll('img')].map((img) => {
    img.loading = 'eager';
    return img.decode().catch(() => undefined);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, IMAGES_WAIT_MS);
  });
  await Promise.race([Promise.all(images), limit]);
  clearTimeout(timer);
}

/** `name` es el nombre que propone el navegador para el archivo. */
export async function printBook(root: ParentNode, name: string): Promise<void> {
  await loadImages(root);
  const before = document.title;
  const restore = () => {
    document.title = before;
  };
  document.title = name;
  window.addEventListener('afterprint', restore, { once: true });
  window.print();
}
