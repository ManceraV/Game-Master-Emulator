/**
 * Servicio de avisos de mentira (D34): hace de Google, Mozilla, Apple y Microsoft para las pruebas.
 * La API de la app le manda los avisos a través de `push-relay.ts`; las pruebas leen aquí lo que
 * llegó (`GET /sent`). No sale nada a internet.
 */
import { createServer } from 'node:http';

const PORT = Number(process.env['PORT']);

interface Sent {
  /** La dirección que dio el navegador, tal cual. */
  endpoint: string;
  headers: Record<string, string | string[] | undefined>;
  /** El aviso cifrado, en base64url. */
  body: string;
}
const sent: Sent[] = [];

createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/sent') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(sent));
    return;
  }
  if (request.method !== 'POST') {
    response.end('ok');
    return;
  }
  const parts: Buffer[] = [];
  request.on('data', (part: Buffer) => parts.push(part));
  request.on('end', () => {
    // `/fcm.googleapis.com/fcm/send/x` → `https://fcm.googleapis.com/fcm/send/x`
    const endpoint = `https:/${request.url ?? ''}`;
    sent.push({
      endpoint,
      headers: request.headers,
      body: Buffer.concat(parts).toString('base64url'),
    });
    response.writeHead(201);
    response.end();
  });
}).listen(PORT, '127.0.0.1');
