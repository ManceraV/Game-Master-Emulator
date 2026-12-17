/**
 * Los servicios de imágenes (D26, docs/10), según su documentación oficial del 2026-12-17. Cada uno
 * pide UNA imagen de ~1 megapíxel en 3:2, 2:3 o 1:1, con la moderación que trae de serie. Los
 * retratos (D29) van como imágenes de referencia, menos en Ideogram, que toma la primera por la
 * imagen que hay que editar.
 *
 * Sin adaptador: Stability AI (su documentación ya no ofrece imágenes) y Midjourney (no tiene API
 * pública y prohíbe automatizarlo).
 */
import type { IllustrationShape, ImageService } from '@gme/contracts';
import type { ImageServiceConfig, ImagesConfig } from '../../config.ts';
import { dig, ImageCall, type StatusKinds, text, type Transport } from './http.ts';
import type { ImageProvider, ImageReference, ImageRequest } from './provider.ts';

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
  /** Modelos que aceptan imágenes de referencia; los demás no reciben ninguna. */
  references: (model: string) => boolean;
  /** Cómo las llama en el encargo. */
  referenceName?: (index: number) => string;
  /** Códigos que en este servicio no significan lo de siempre. */
  statuses?: StatusKinds;
  generate(call: ImageCall, config: Ready, request: Order): Promise<Uint8Array>;
}
type Ready = ImageServiceConfig & { model: string };
type Order = Required<ImageRequest>;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);

const base64Of = ({ image }: ImageReference): string =>
  Buffer.from(image.buffer, image.byteOffset, image.byteLength).toString('base64');
const dataUri = (reference: ImageReference): string =>
  `data:${reference.mime};base64,${base64Of(reference)}`;

const always = () => true;
const never = () => false;

const openai: Service = {
  name: 'OpenAI',
  model: 'gpt-image-2.6-flare',
  references: always,
  async generate(call, { apiKey, model, baseUrl }, { prompt, shape, references }) {
    const { body } = await call.json(
      `${baseUrl ?? 'https://api.openai.com/v1'}/images/${references.length > 0 ? 'edits' : 'generations'}`,
      { authorization: `Bearer ${apiKey}` },
      {
        model,
        prompt,
        ...(references.length > 0 && {
          images: references.map((r) => ({ image_url: dataUri(r) })),
        }),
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
  references: always,
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const reply = await call.json(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      { 'x-goog-api-key': apiKey, 'api-revision': '2026-05-20' },
      {
        model,
        input:
          references.length > 0
            ? [
                { type: 'text', text: prompt },
                ...references.map((r) => ({
                  type: 'image',
                  mime_type: r.mime,
                  data: base64Of(r),
                })),
              ]
            : prompt,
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
  references: always,
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const url = 'https://api.elevenlabs.io/v1/flows/image';
    const headers = { 'xi-api-key': apiKey };
    const submitted = await call.json(url, headers, {
      model_id: model,
      prompt,
      aspect_ratio: RATIO[shape],
      // Rechaza los campos que el modelo no conoce, y este solo vale en los de Gemini.
      ...(model.startsWith('gemini') && { resolution: '1K' }),
      ...(references.length > 0 && {
        images: references.map((r) => ({
          type: 'inline_base64',
          content_base64: base64Of(r),
          mime_type: r.mime,
        })),
      }),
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
  references: (model) => model.startsWith('flux-3.1'),
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const headers = { 'x-key': apiKey };
    const submitted = await call.json(`https://api.bfl.ai/v1/${model}`, headers, {
      prompt,
      aspect_ratio: RATIO[shape],
      resolution: '1k',
      output_format: 'jpeg',
      ...(references.length > 0 && { images: references.map(dataUri) }),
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
  references: always,
  referenceName: (index) => `<IMAGE_${String(index)}>`,
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const images = references.map((r) => ({ url: dataUri(r), type: 'image_url' }));
    const { body } = await call.json(
      `https://api.x.ai/v1/images/${images.length > 0 ? 'edits' : 'generations'}`,
      { authorization: `Bearer ${apiKey}` },
      {
        model,
        prompt,
        ...(images.length === 1 && { image: images[0] }),
        ...(images.length > 1 && { images }),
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
  references: never,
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
  // Con referencias es otra dirección, y cada modelo tiene la suya.
  references: (model) => model === 'fal-ai/flux-3.1-image',
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const { body } = await call.json(
      `https://fal.run/${model}${references.length > 0 ? '/edit' : ''}`,
      // Sin guardar la petición; y la imagen, en la respuesta en vez de en una dirección pública.
      { authorization: `Key ${apiKey}`, 'x-fal-store-io': '0' },
      {
        prompt,
        aspect_ratio: RATIO[shape],
        resolution: '1k',
        output_format: 'jpeg',
        sync_mode: true,
        ...(references.length > 0 && { image_urls: references.map(dataUri) }),
      },
    );
    return call.download(dig(body, 'images', 0, 'url'));
  },
};

const replicate: Service = {
  name: 'Replicate',
  model: 'black-forest-labs/flux-3.1-image',
  // El nombre del campo cambia de un modelo a otro.
  references: (model) => model === 'black-forest-labs/flux-3.1-image',
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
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
          ...(references.length > 0 && { images: references.map(dataUri) }),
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

const HIGGSFIELD = 'https://api.higgsfield.ai';

/** Higgsfield solo toma imágenes por su dirección: se suben antes a su almacén temporal. */
async function higgsfieldUpload(
  call: ImageCall,
  headers: Record<string, string>,
  { image, mime }: ImageReference,
): Promise<string> {
  const place = await call.json(`${HIGGSFIELD}/files/generate-upload-url`, headers, {
    content_type: mime,
  });
  const uploadUrl = text(dig(place.body, 'upload_url'));
  const publicUrl = text(dig(place.body, 'public_url'));
  if (!uploadUrl || !publicUrl) throw call.fault(place);
  // El permiso de subida va firmado con estas cabeceras: ni una más, ni una repetida.
  const required = new Headers({ 'content-type': mime });
  for (const [name, value] of Object.entries(dig(place.body, 'upload_headers') ?? {})) {
    if (typeof value === 'string') required.set(name, value);
  }
  await call.put(uploadUrl, required, image);
  return publicUrl;
}

/** Su API, con saldo propio: el plan de higgsfield.ai se usa desde Claude (docs/10 §3). */
const higgsfield: Service = {
  name: 'Higgsfield',
  model: 'marketing-studio/image/flare',
  // Los Soul piden entrenar antes a cada personaje.
  references: (model) => /^(marketing-studio\/image|xai)\//.test(model),
  // Aquí un 403 es falta de saldo; una clave mala responde 401.
  statuses: { 403: 'credits' },
  async generate(call, { apiKey, model }, { prompt, shape, references }) {
    const headers = { authorization: `Key ${apiKey}` };
    const portraits: string[] = [];
    for (const reference of references) {
      portraits.push(await higgsfieldUpload(call, headers, reference));
    }
    const submitted = await call.json(
      `${HIGGSFIELD}/${model}`,
      // Que borre la petición y la imagen en una hora, lo mínimo que admite; por defecto, 7 días.
      { ...headers, 'hf-expires-after': '3600' },
      {
        prompt,
        aspect_ratio: RATIO[shape],
        ...(model.startsWith('higgsfield-ai/')
          ? { resolution: '1080p' }
          : { resolution: '1k', quality: 'medium' }),
        ...(portraits.length > 0 && { image_urls: portraits }),
      },
    );
    const poll = text(dig(submitted.body, 'status_url'));
    // La dirección la da el servicio: la clave solo viaja a su dominio.
    if (!poll?.startsWith(`${HIGGSFIELD}/`)) throw call.fault(submitted);
    for (;;) {
      await call.pause(2000);
      const reply = await call.json(poll, headers);
      const status = dig(reply.body, 'status');
      if (status === 'completed') return call.download(dig(reply.body, 'images', 0, 'url'));
      if (status === 'nsfw') throw call.fail('refused', 'no quiso pintarla', 200);
      if (status !== 'queued' && status !== 'in_progress') throw call.fault(reply);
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
  higgsfield,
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
  const imitates = service.references(model);
  return {
    id: config.id,
    model,
    referenceName: imitates
      ? (service.referenceName ?? ((index) => `Image ${String(index + 1)}`))
      : null,
    async generate(request) {
      const call = new ImageCall(service.name, transport, service.statuses);
      const order = { ...request, references: imitates ? (request.references ?? []) : [] };
      return { image: await service.generate(call, { ...config, model }, order) };
    },
  };
}

export const imageProviders = (config: ImagesConfig): ImageProvider[] =>
  config.services.map((service) => imageProvider(service));
