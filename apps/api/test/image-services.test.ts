/**
 * Los adaptadores de los servicios de imágenes (D26, docs/10), contra respuestas con la forma que
 * documenta cada uno. No se llama a ningún servicio ni se gasta nada.
 */
import { IMAGE_SERVICES, type ImageService } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import type { ImageError, ImageReference } from '../src/modules/images/provider.ts';
import { imageProvider } from '../src/modules/images/services.ts';

const KEY = 'clave-secreta';
const IMAGE = Uint8Array.from([1, 2, 3, 4]);
const BASE64 = Buffer.from(IMAGE).toString('base64');

interface Sent {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}
type Step = { status?: number; json: unknown } | { status?: number; raw: Uint8Array | string };

/** Servidor de mentira: responde en orden y apunta lo que se le pidió. */
function painting(id: ImageService, steps: Step[], model?: string, baseUrl?: string) {
  const sent: Sent[] = [];
  const queue = [...steps];
  const provider = imageProvider(
    { id, apiKey: KEY, ...(model && { model }), ...(baseUrl && { baseUrl }) },
    {
      sleep: () => Promise.resolve(),
      fetch: (input, init) => {
        const request = new Request(input, init);
        sent.push({
          url: request.url,
          method: request.method,
          headers: request.headers,
          body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null,
        });
        const step = queue.shift();
        if (!step) return Promise.reject(new Error('Petición de más'));
        const status = step.status ?? 200;
        return Promise.resolve(
          'json' in step
            ? Response.json(step.json, { status })
            : new Response(typeof step.raw === 'string' ? step.raw : Buffer.from(step.raw), {
                status,
              }),
        );
      },
    },
  );
  const generate = (references: ImageReference[] = []) =>
    provider.generate({ prompt: 'Una torre', shape: 'landscape', references });
  const failure = () =>
    generate().then(
      () => {
        throw new Error('No falló');
      },
      (error: unknown) => error as ImageError,
    );
  return { provider, sent, generate, failure };
}

/** Cómo contesta cada servicio cuando todo va bien y adónde viaja la clave. */
const HAPPY: Record<
  ImageService,
  { steps: Step[]; auth: [header: string, value: string]; urls: string[]; body: object }
> = {
  openai: {
    steps: [{ json: { data: [{ b64_json: BASE64 }] } }],
    auth: ['authorization', `Bearer ${KEY}`],
    urls: ['https://api.openai.com/v1/images/generations'],
    body: { model: 'gpt-image-2.6-flare', prompt: 'Una torre', size: '1536x1024', n: 1 },
  },
  gemini: {
    steps: [
      {
        json: {
          steps: [
            { type: 'thought', content: [{ type: 'text', text: 'Veamos' }] },
            {
              type: 'model_output',
              content: [
                { type: 'text', text: 'Aquí está' },
                { type: 'image', data: BASE64, mime_type: 'image/jpeg' },
              ],
            },
          ],
        },
      },
    ],
    auth: ['x-goog-api-key', KEY],
    urls: ['https://generativelanguage.googleapis.com/v1beta/interactions'],
    body: {
      model: 'gemini-nano-banana-3',
      input: 'Una torre',
      store: false,
      response_format: { aspect_ratio: '3:2', image_size: '1K' },
    },
  },
  elevenlabs: {
    steps: [
      { json: { id: 'img_1', status: 'pending' } },
      { json: { id: 'img_1', status: 'generating' } },
      { json: { id: 'img_1', status: 'completed', content_url: 'https://cdn.example/a.jpg' } },
      { raw: IMAGE },
    ],
    auth: ['xi-api-key', KEY],
    urls: [
      'https://api.elevenlabs.io/v1/flows/image',
      'https://api.elevenlabs.io/v1/flows/image/img_1',
      'https://api.elevenlabs.io/v1/flows/image/img_1',
      'https://cdn.example/a.jpg',
    ],
    body: { model_id: 'gemini-3.1-flash-image', aspect_ratio: '3:2', resolution: '1K' },
  },
  flux: {
    steps: [
      { json: { id: 'b1', polling_url: 'https://api.eu1.bfl.ai/v1/get_result?id=b1' } },
      { json: { status: 'Pending' } },
      { json: { status: 'Ready', result: { sample: 'https://delivery.eu1.bfl.ai/a.jpeg' } } },
      { raw: IMAGE },
    ],
    auth: ['x-key', KEY],
    urls: [
      'https://api.bfl.ai/v1/flux-3.1-image',
      'https://api.eu1.bfl.ai/v1/get_result?id=b1',
      'https://api.eu1.bfl.ai/v1/get_result?id=b1',
      'https://delivery.eu1.bfl.ai/a.jpeg',
    ],
    body: { aspect_ratio: '3:2', resolution: '1k', output_format: 'jpeg' },
  },
  xai: {
    steps: [{ json: { data: [{ b64_json: BASE64 }] } }],
    auth: ['authorization', `Bearer ${KEY}`],
    urls: ['https://api.x.ai/v1/images/generations'],
    body: { model: 'grok-imagine-image-2.0', aspect_ratio: '3:2', response_format: 'b64_json' },
  },
  ideogram: {
    steps: [
      { json: { generation_id: 'g1', status: 'pending' } },
      { json: { status: 'pending' } },
      {
        json: {
          status: 'completed',
          data: [{ url: 'https://ideogram.ai/a.png', is_image_safe: true }],
        },
      },
      { raw: IMAGE },
    ],
    auth: ['api-key', KEY],
    urls: [
      'https://api.ideogram.ai/v2/image/generate/ideogram-4-6',
      'https://api.ideogram.ai/v2/generations/g1',
      'https://api.ideogram.ai/v2/generations/g1',
      'https://ideogram.ai/a.png',
    ],
    body: { size: '1536x1024', magic_prompt: 'off', async: true, num_images: 1 },
  },
  fal: {
    steps: [{ json: { images: [{ url: `data:image/jpeg;base64,${BASE64}` }] } }],
    auth: ['authorization', `Key ${KEY}`],
    urls: ['https://fal.run/fal-ai/flux-3.1-image'],
    body: { aspect_ratio: '3:2', sync_mode: true },
  },
  replicate: {
    steps: [
      { status: 202, json: { id: 'p1', status: 'processing', output: null } },
      { json: { id: 'p1', status: 'succeeded', output: ['https://replicate.delivery/a.webp'] } },
      { raw: IMAGE },
    ],
    auth: ['authorization', `Bearer ${KEY}`],
    urls: [
      'https://api.replicate.com/v1/models/black-forest-labs/flux-3.1-image/predictions',
      'https://api.replicate.com/v1/predictions/p1',
      'https://replicate.delivery/a.webp',
    ],
    body: { input: { prompt: 'Una torre', aspect_ratio: '3:2', output_format: 'webp' } },
  },
};

describe('cada servicio pinta', () => {
  it.each(IMAGE_SERVICES)('%s', async (id) => {
    const { steps, auth, urls, body } = HAPPY[id];
    const { sent, generate } = painting(id, steps);
    const { image } = await generate();
    expect([...image]).toEqual([...IMAGE]);
    expect(sent.map((s) => s.url)).toEqual(urls);
    expect(sent[0]?.method).toBe('POST');
    expect(sent[0]?.body).toMatchObject(body);
    // La clave va en su cabecera a la API del servicio; nunca en la URL ni a donde está la imagen.
    for (const { url, headers } of sent) {
      expect(url).not.toContain(KEY);
      const isDownload = steps.some((s) => 'raw' in s) && url === urls.at(-1);
      expect(headers.get(auth[0]), url).toBe(isDownload ? null : auth[1]);
    }
  });
});

/** Cómo manda cada servicio los retratos: adónde y en qué campos. `null`: no los acepta. */
const DATA_URI = `data:image/webp;base64,${BASE64}`;
const WITH_PORTRAITS: Record<ImageService, { url?: string; body: object } | null> = {
  openai: {
    url: 'https://api.openai.com/v1/images/edits',
    body: { images: [{ image_url: DATA_URI }, { image_url: DATA_URI }], size: '1536x1024' },
  },
  gemini: {
    body: {
      input: [
        { type: 'text', text: 'Una torre' },
        { type: 'image', mime_type: 'image/webp', data: BASE64 },
        { type: 'image', mime_type: 'image/webp', data: BASE64 },
      ],
    },
  },
  elevenlabs: {
    body: {
      images: [
        { type: 'inline_base64', content_base64: BASE64, mime_type: 'image/webp' },
        { type: 'inline_base64', content_base64: BASE64, mime_type: 'image/webp' },
      ],
    },
  },
  flux: { body: { images: [DATA_URI, DATA_URI] } },
  xai: {
    url: 'https://api.x.ai/v1/images/edits',
    body: {
      images: [
        { url: DATA_URI, type: 'image_url' },
        { url: DATA_URI, type: 'image_url' },
      ],
      aspect_ratio: '3:2',
    },
  },
  ideogram: null,
  fal: {
    url: 'https://fal.run/fal-ai/flux-3.1-image/edit',
    body: { image_urls: [DATA_URI, DATA_URI], aspect_ratio: '3:2' },
  },
  replicate: { body: { input: { images: [DATA_URI, DATA_URI] } } },
};

describe('con retratos de referencia', () => {
  const portrait = { image: IMAGE, mime: 'image/webp' };

  it.each(IMAGE_SERVICES)('%s', async (id) => {
    const { steps, urls } = HAPPY[id];
    const { provider, sent, generate } = painting(id, steps);
    const expected = WITH_PORTRAITS[id];
    const { image } = await generate([portrait, portrait]);
    expect([...image]).toEqual([...IMAGE]);
    expect(sent[0]?.url).toBe(expected?.url ?? urls[0]);
    if (expected) {
      expect(sent[0]?.body).toMatchObject(expected.body);
      expect(provider.referenceName?.(0)).toBe(id === 'xai' ? '<IMAGE_0>' : 'Image 1');
    } else {
      expect(provider.referenceName).toBeNull();
      expect(JSON.stringify(sent[0]?.body)).not.toContain(BASE64);
    }
  });

  it('xAI con uno solo lo manda en otro campo', async () => {
    const { sent, generate } = painting('xai', HAPPY.xai.steps);
    await generate([portrait]);
    expect(sent[0]?.body).toMatchObject({ image: { url: DATA_URI, type: 'image_url' } });
    expect(sent[0]?.body).not.toHaveProperty('images');
  });

  it('un modelo distinto del que conocemos no los recibe donde cada modelo tiene su forma', () => {
    for (const id of ['flux', 'fal', 'replicate'] as const) {
      expect(painting(id, [], 'otro/modelo').provider.referenceName, id).toBeNull();
    }
    expect(painting('openai', [], 'gpt-image-2.5-flare').provider.referenceName).not.toBeNull();
  });
});

describe('cada fallo, con su motivo', () => {
  const cases: [string, ImageService, Step[], string][] = [
    [
      'OpenAI no quiere',
      'openai',
      [{ status: 400, json: { error: { code: 'moderation_blocked', message: 'No' } } }],
      'refused',
    ],
    [
      'OpenAI sin saldo (también es un 429)',
      'openai',
      [{ status: 429, json: { error: { code: 'credit_balance_exhausted' } } }],
      'credits',
    ],
    [
      'OpenAI con mala clave',
      'openai',
      [{ status: 401, json: { error: { message: 'Incorrect API key provided' } } }],
      'key',
    ],
    ['un proxy caído', 'openai', [{ status: 502, raw: '<html>Bad gateway</html>' }], 'failed'],
    ['sin imagen', 'openai', [{ json: { data: [] } }], 'failed'],
    [
      'Gemini no quiere, con un 200',
      'gemini',
      [{ json: { error: { code: 'image_safety' }, steps: [] } }],
      'refused',
    ],
    [
      'Gemini sin pagar',
      'gemini',
      [{ status: 402, json: { error: { code: 'payment_required' } } }],
      'credits',
    ],
    [
      'ElevenLabs no quiere',
      'elevenlabs',
      [{ json: { id: 'a' } }, { json: { status: 'failed', failure_reason: 'moderated' } }],
      'refused',
    ],
    [
      'ElevenLabs con un plan sin imágenes',
      'elevenlabs',
      [{ status: 402, json: { detail: { code: 'paid_plan_required' } } }],
      'credits',
    ],
    [
      'FLUX no quiere',
      'flux',
      [
        { json: { polling_url: 'https://api.bfl.ai/v1/get_result?id=1' } },
        { json: { status: 'Request Moderated' } },
      ],
      'refused',
    ],
    [
      'FLUX manda a otro dominio: la clave no sale',
      'flux',
      [{ json: { polling_url: 'https://api.bfl.ai.example.com/v1/get_result' } }],
      'failed',
    ],
    [
      'xAI con mala clave, que responde 400',
      'xai',
      [{ status: 400, json: { error: 'Incorrect API key provided.' } }],
      'key',
    ],
    [
      'Ideogram la pintó pero no la enseña',
      'ideogram',
      [
        { json: { generation_id: 'g' } },
        { json: { status: 'completed', data: [{ is_image_safe: false, url: '' }] } },
      ],
      'refused',
    ],
    [
      'Ideogram sin saldo',
      'ideogram',
      [{ status: 402, json: { reject_reason: 'insufficient_funds' } }],
      'credits',
    ],
    [
      'fal no quiere',
      'fal',
      [{ status: 422, json: { detail: [{ type: 'content_policy_violation' }] } }],
      'refused',
    ],
    [
      'fal con la cuenta bloqueada por saldo (un 403)',
      'fal',
      [{ status: 403, json: { detail: 'User is locked. Reason: Exhausted balance.' } }],
      'credits',
    ],
    [
      'Replicate falla',
      'replicate',
      [{ status: 201, json: { id: 'p', status: 'failed', error: 'Out of memory' } }],
      'failed',
    ],
    [
      'Replicate no quiere (solo lo dice con palabras)',
      'replicate',
      [{ status: 201, json: { id: 'p', status: 'failed', error: 'Flagged by safety filter' } }],
      'refused',
    ],
  ];

  it.each(cases)('%s', async (_name, id, steps, code) => {
    const { failure, sent } = painting(id, steps);
    const error = await failure();
    expect(error.name).toBe('ImageError');
    expect(error.code).toBe(code);
    expect(sent).toHaveLength(steps.length);
    // Lo que va al registro del servidor no lleva ni la clave ni lo que se pidió.
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain('Una torre');
  });

  it('sin red o fuera de plazo', async () => {
    const provider = (reason: Error) =>
      imageProvider(
        { id: 'openai', apiKey: KEY },
        { sleep: () => Promise.resolve(), fetch: () => Promise.reject(reason) },
      ).generate({ prompt: 'x', shape: 'square' });
    await expect(provider(new TypeError('fetch failed'))).rejects.toMatchObject({ code: 'failed' });
    await expect(provider(new DOMException('', 'TimeoutError'))).rejects.toMatchObject({
      code: 'timeout',
    });
  });

  it('solo baja imágenes por https', async () => {
    const { failure } = painting('fal', [{ json: { images: [{ url: 'http://10.0.0.1/a' }] } }]);
    expect((await failure()).code).toBe('failed');
  });
});

describe('otro modelo, otro servidor', () => {
  it('usa el modelo configurado y lo enseña', async () => {
    const { provider, sent, generate } = painting(
      'replicate',
      [{ json: { id: 'p', status: 'succeeded', output: `data:image/png;base64,${BASE64}` } }],
      'acme/pintor-1.2',
    );
    await generate();
    expect(provider.model).toBe('acme/pintor-1.2');
    expect(sent[0]?.url).toBe('https://api.replicate.com/v1/models/acme/pintor-1.2/predictions');
  });

  it('ElevenLabs: la resolución solo va en los modelos de Gemini', async () => {
    const { sent, failure } = painting('elevenlabs', [{ status: 500, json: {} }], 'gpt-image-2.6');
    await failure();
    expect(sent[0]?.body).not.toHaveProperty('resolution');
  });

  it('un servidor que hable como OpenAI', async () => {
    const { sent, generate } = painting(
      'openai',
      [{ json: { data: [{ b64_json: BASE64 }] } }],
      undefined,
      'http://127.0.0.1:9999/v1',
    );
    await generate();
    expect(sent[0]?.url).toBe('http://127.0.0.1:9999/v1/images/generations');
  });
});
