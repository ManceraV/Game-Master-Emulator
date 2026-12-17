import { fileURLToPath } from 'node:url';
import { readAdventureFolder } from '../../../tools/pack-adventure.ts';
import { api, type Client } from './helpers.ts';

/** La aventura de ejemplo del repositorio (inventada): cada llamada devuelve una copia nueva. */
export const molino = () =>
  readAdventureFolder(
    fileURLToPath(new URL('../../../tools/adventures/el-molino-que-no-duerme', import.meta.url)),
  );

/** Sube un archivo a la biblioteca y devuelve su id. */
export async function uploadBook(
  client: Client,
  file: Record<string, unknown> = molino(),
): Promise<string> {
  const response = await client.post(api('/library'), { file });
  if (response.statusCode !== 201) throw new Error(response.body);
  return response.json<{ id: string }>().id;
}
