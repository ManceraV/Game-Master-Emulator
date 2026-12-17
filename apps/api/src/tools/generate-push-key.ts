/**
 * Genera la clave de los avisos en el celular (D34, docs/12).
 *   pnpm --silent --filter @gme/api push:key
 * Se pega en `VAPID_PRIVATE_KEY`. Es un secreto: no se guarda en ningún archivo del repo. Si cambia,
 * cada persona tiene que volver a abrir la app para que su aparato se suscriba con la nueva.
 */
import { generateVapidKey } from '../modules/push/vapid.ts';

// La explicación va por stderr: así la clave se puede mandar directa a otro programa.
console.error('Pega esta línea en el .env de tu servidor, o su valor en las variables de Render:');
console.log(`VAPID_PRIVATE_KEY=${generateVapidKey()}`);
