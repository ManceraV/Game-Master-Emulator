/**
 * Varias voces (D27, docs/08 §0.6): el narrador cuenta y cada personaje habla con la suya. Un
 * personaje tiene un TIPO de voz; cada tipo suena con la voz de ElevenLabs que se le ponga o con una
 * del navegador.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

/** Tipos de voz para los personajes. */
export const VOICE_TYPES = [
  'male',
  'deepMale',
  'oldMan',
  'female',
  'oldWoman',
  'high',
  'creature',
] as const;
export const VoiceType = z.enum(VOICE_TYPES);
export type VoiceType = z.infer<typeof VoiceType>;

/** Los huecos que admiten una voz propia: el narrador y cada tipo. */
export const VOICE_SLOTS = ['narrator', ...VOICE_TYPES] as const;
export const VoiceSlot = z.enum(VOICE_SLOTS);
export type VoiceSlot = z.infer<typeof VoiceSlot>;

/** Id de una voz de ElevenLabs. No es un secreto. */
export const VOICE_ID = /^[A-Za-z0-9]{8,40}$/;
const ProviderVoiceId = z.string().trim().regex(VOICE_ID);

export const SPEAKER_NAME_MAX = 60;
export const CAST_MAX = 100;
const SpeakerName = z.string().trim().min(1).max(SPEAKER_NAME_MAX);

export const CastMember = z.object({
  name: SpeakerName,
  voice: VoiceType,
  /** Quién se la puso: la mesa, el GM (Claude) o el sistema, cuando nadie dijo nada. */
  by: z.enum(['table', 'gm', 'auto']),
});
export type CastMember = z.infer<typeof CastMember>;

export const CampaignVoices = z.object({
  /** Quién habla con qué tipo de voz. */
  cast: z.array(CastMember),
  /** Voces de ElevenLabs propias de esta campaña. */
  ids: z.partialRecord(VoiceSlot, z.string()),
  /** Huecos que ya tienen voz en el servidor, para todas las campañas. */
  serverSlots: z.array(VoiceSlot),
});
export type CampaignVoices = z.infer<typeof CampaignVoices>;

export const UpdateCampaignVoicesRequest = z
  .object({
    /** Pone o cambia la voz de un personaje; con `null`, lo quita del reparto. */
    cast: z
      .array(z.object({ name: SpeakerName, voice: VoiceType.nullable() }))
      .min(1)
      .max(20),
    /** Solo quien creó la campaña. Con `null`, vuelve a la del servidor. */
    ids: z.partialRecord(VoiceSlot, ProviderVoiceId.nullable()),
  })
  .partial()
  .refine((body) => body.cast !== undefined || body.ids !== undefined, 'No hay nada que cambiar.');

const def = <const E extends EndpointDef>(e: E): E => e;
const params = z.object({ campaignId: Id });

export const voiceEndpoints = {
  getCampaignVoices: def({
    method: 'GET',
    path: '/campaigns/:campaignId/voices',
    params,
    response: CampaignVoices,
  }),
  updateCampaignVoices: def({
    method: 'PATCH',
    path: '/campaigns/:campaignId/voices',
    params,
    body: UpdateCampaignVoicesRequest,
    response: CampaignVoices,
  }),
} as const;
