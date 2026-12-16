/**
 * Servicio de imágenes de mentira para las pruebas: habla como la API de imágenes de OpenAI y pinta
 * unas colinas al atardecer. La API de la app apunta aquí (OPENAI_BASE_URL), así que no se gasta
 * nada. Si el encargo dice «prohibido», responde que no quiere pintarlo.
 */
import { createServer } from 'node:http';
import { crc32, deflateSync } from 'node:zlib';

const PORT = Number(process.env['PORT']);
/** Lo que «tarda» en pintar: lo justo para ver la tarjeta a medias. */
const DELAY_MS = 800;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** PNG de tres colinas bajo un cielo que se apaga. */
function hills(width: number, height: number): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const v = y / height;
      const ridge = (n: number) => 0.45 + n * 0.17 + 0.07 * Math.sin(x / (90 - n * 14) + n * 2.1);
      const hill = [2, 1, 0].find((n) => v > ridge(n));
      const color =
        hill === undefined
          ? [60 + 180 * v, 70 + 90 * v, 120 - 20 * v]
          : [70 - hill * 22, 62 - hill * 16, 84 - hill * 20];
      rows.set(color.map(Math.round), y * (width * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

createServer((request, response) => {
  if (request.method !== 'POST') {
    response.end('ok');
    return;
  }
  const parts: Buffer[] = [];
  request.on('data', (part: Buffer) => parts.push(part));
  request.on('end', () => {
    const { prompt, size } = JSON.parse(Buffer.concat(parts).toString()) as {
      prompt: string;
      size: string;
    };
    const [width = 1024, height = 1024] = size.split('x').map((n) => Number(n) / 2);
    const refused = prompt.includes('prohibido');
    setTimeout(() => {
      response.writeHead(refused ? 400 : 200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify(
          refused
            ? { error: { code: 'moderation_blocked', message: 'No' } }
            : { data: [{ b64_json: hills(width, height).toString('base64') }] },
        ),
      );
    }, DELAY_MS);
  });
}).listen(PORT, '127.0.0.1');
