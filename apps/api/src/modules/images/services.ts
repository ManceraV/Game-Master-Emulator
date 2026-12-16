/**
 * Los servicios de imágenes (D26, docs/10), según su documentación oficial del 2026-12-16. Cada uno
 * pide UNA imagen de ~1 megapíxel en 3:2, 2:3 o 1:1, con la moderación que trae de serie.
 *
 * Sin adaptador: Stability AI (su documentación ya no ofrece imágenes) y Midjourney (no tiene API
 * pública y prohíbe automatizarlo).
 */
import type { IllustrationShape, ImageService } from '@gme/contracts';
import type { ImageServiceConfig, ImagesConfig } from '../../config.ts';
import { dig, ImageCall, text, type Transport } from './http.ts';
import type { ImageProvider, ImageRequest } from './provider.ts';

const RATIO: Readonly<Record<IllustrationShape, string>> = {
  landscape: '3:2',
  portrait: '2:3',
  square: '1:1',
};
const SIZE: Readonly<Record<IllustrationShape, string>> = {
  landscape: '1536x1024',
  portrait: '1024x1536',
  square: '1024x1024',
};

interface Service {
  /** Nombre para el registro del servidor. */
  name: string;
  model: string;
  generate(call: ImageCall, config: Ready, request: ImageRequest): Promise<Uint8Array>;
}
type Ready = ImageServiceConfig & { model: string };

const list = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);

const openai: Service = {
  name: 'OpenAI',
  model: 'gpt-image-2.6-flare',
  async generate(call, { apiKey, model, baseUrl }, { prompt, shape }) {
    const { body } = await call.json(
      `${baseUrl ?? 'https://api.openai.com/v1'}/images/generations`,
      { authorization: `Bearer ${apiKey}` },
      {
        model,
        prompt,
        n: 1,
        size: SIZE[shape],
        quality: 'medium',
        output_format: 'webp',
        output_compression: 85,
      },
    );
    return call.base64(dig(body, 'data', 0, 'b64_json'));
  },
};

const gemini: Service = {
  name: 'Gemini',
  model: 'gemini-nano-banana-3',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const reply = await call.json(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      { 'x-goog-api-key': apiKey, 'api-revision': '2026-05-20' },
      {
        model,
        input: prompt,
        // Por defecto Google guarda la petición 55 días.
        store: false,
        response_format: {
          type: 'image',
          aspect_ratio: RATIO[shape],
          image_size: '1K',
          mime_type: 'image/jpeg',
        },
      },
    );
    const image = list(dig(reply.body, 'steps'))
      .filter((step) => dig(step, 'type') === 'model_output')
      .flatMap((step) => list(dig(step, 'content')))
      .find((part) => dig(part, 'type') === 'image');
    if (!image) throw call.fault(reply);
    return call.base64(dig(image, 'data'));
  },
};

const elevenlabs: Service = {
  name: 'ElevenLabs',
  model: 'gemini-3.1-flash-image',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const url = 'https://api.elevenlabs.io/v1/flows/image';
    const headers = { 'xi-api-key': apiKey };
    const submitted = await call.json(url, headers, {
      model_id: model,
      prompt,
      aspect_ratio: RATIO[shape],
      // Rechaza los campos que el modelo no conoce, y este solo vale en los de Gemini.
      ...(model.startsWith('gemini') && { resolution: '1K' }),
    });
    const id = text(dig(submitted.body, 'id'));
    if (!id) throw call.fault(submitted);
    for (;;) {
      await call.pause(2000);
      const reply = await call.json(`${url}/${encodeURIComponent(id)}`, headers);
      const status = dig(reply.body, 'status');
      if (status === 'completed') return call.download(dig(reply.body, 'content_url'));
      if (status === 'failed') throw call.fault(reply);
    }
  },
};

const flux: Service = {
  name: 'Black Forest Labs',
  model: 'flux-3.1-image',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const headers = { 'x-key': apiKey };
    const submitted = await call.json(`https://api.bfl.ai/v1/${model}`, headers, {
      prompt,
      aspect_ratio: RATIO[shape],
      resolution: '1k',
      output_format: 'jpeg',
    });
    const poll = text(dig(submitted.body, 'polling_url'));
    // La dirección la da el servicio: la clave solo viaja a su dominio.
    if (!poll || !/^https:\/\/[\w.-]+\.bfl\.ai\//.test(poll)) throw call.fault(submitted);
    for (;;) {
      await call.pause(1000);
      const reply = await call.json(poll, headers);
      const status = text(dig(reply.body, 'status')) ?? '';
      if (status === 'Ready') return call.download(dig(reply.body, 'result', 'sample'));
      if (/moderated/i.test(status)) throw call.fail('refused', 'no quiso pintarla', 200);
      if (!/^(pending|reasoning|generating|queued)$/i.test(status)) throw call.fault(reply);
    }
  },
};

const xai: Service = {
  name: 'xAI',
  model: 'grok-imagine-image-2.0',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const { body } = await call.json(
      'https://api.x.ai/v1/images/generations',
      { authorization: `Bearer ${apiKey}` },
      {
        model,
        prompt,
        n: 1,
        aspect_ratio: RATIO[shape],
        resolution: '1k',
        response_format: 'b64_json',
      },
    );
    return call.base64(dig(body, 'data', 0, 'b64_json'));
  },
};

const ideogram: Service = {
  name: 'Ideogram',
  model: 'ideogram-4-6',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const headers = { 'api-key': apiKey };
    // La llamada directa puede tardar más de 4 minutos y cobrar sin dar la imagen: mejor en cola.
    let reply = await call.json(`https://api.ideogram.ai/v2/image/generate/${model}`, headers, {
      prompt,
      size: SIZE[shape],
      quality: 'low',
      magic_prompt: 'off',
      num_images: 1,
      async: true,
    });
    const id = text(dig(reply.body, 'generation_id'));
    if (!id) throw call.fault(reply);
    for (;;) {
      await call.pause(2000);
      reply = await call.json(
        `https://api.ideogram.ai/v2/generations/${encodeURIComponent(id)}`,
        headers,
      );
      const status = dig(reply.body, 'status');
      if (status === 'failed') throw call.fault(reply);
      if (status !== 'completed') continue;
      if (dig(reply.body, 'data', 0, 'is_image_safe') === false) {
        throw call.fail('refused', 'no quiso enseñarla', 200);
      }
      return call.download(dig(reply.body, 'data', 0, 'url'));
    }
  },
};

const fal: Service = {
  name: 'fal.ai',
  model: 'fal-ai/flux-3.1-image',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const { body } = await call.json(
      `https://fal.run/${model}`,
      // Sin guardar la petición; y la imagen, en la respuesta en vez de en una dirección pública.
      { authorization: `Key ${apiKey}`, 'x-fal-store-io': '0' },
      {
        prompt,
        aspect_ratio: RATIO[shape],
        resolution: '1k',
        output_format: 'jpeg',
        sync_mode: true,
      },
    );
    return call.download(dig(body, 'images', 0, 'url'));
  },
};

const replicate: Service = {
  name: 'Replicate',
  model: 'black-forest-labs/flux-3.1-image',
  async generate(call, { apiKey, model }, { prompt, shape }) {
    const api = 'https://api.replicate.com/v1';
    const headers = { authorization: `Bearer ${apiKey}` };
    let reply = await call.json(
      `${api}/models/${model}/predictions`,
      { ...headers, prefer: 'wait=60' },
      {
        input: {
          prompt,
          aspect_ratio: RATIO[shape],
          resolution: '1k',
          output_format: 'webp',
          output_quality: 85,
        },
      },
    );
    const id = text(dig(reply.body, 'id'));
    if (!id) throw call.fault(reply);
    for (;;) {
      const output = dig(reply.body, 'output');
      const url = text(output) ?? text(dig(output, 0));
      if (url) return call.download(url);
      const status = text(dig(reply.body, 'status')) ?? '';
      if (!/^(starting|processing)$/.test(status)) throw call.fault(reply);
      await call.pause(2000);
      reply = await call.json(`${api}/predictions/${encodeURIComponent(id)}`, headers);
    }
  },
};

const SERVICES: Readonly<Record<ImageService, Service>> = {
  openai,
  gemini,
  elevenlabs,
  flux,
  xai,
  ideogram,
  fal,
  replicate,
};

const REAL: Transport = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export function imageProvider(
  config: ImageServiceConfig,
  transport: Transport = REAL,
): ImageProvider {
  const service = SERVICES[config.id];
  const model = config.model ?? service.model;
  return {
    id: config.id,
    model,
    async generate(request) {
      const call = new ImageCall(service.name, transport);
      return { image: await service.generate(call, { ...config, model }, request) };
    },
  };
}

export const imageProviders = (config: ImagesConfig): ImageProvider[] =>
  config.services.map((service) => imageProvider(service));
