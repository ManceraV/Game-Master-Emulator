/**
 * Reparto de voces de la campaña (D27, docs/08 §0.6): qué tipo de voz tiene cada personaje y qué voz
 * de ElevenLabs suena en cada hueco. Vive en la campaña, así que vale para todas sus aventuras.
 */
import { speakerKey, suggestVoice, voiceFor } from '@gme/content';
import {
  CAST_MAX,
  type CampaignVoices,
  CastMember,
  SPEAKER_NAME_MAX,
  type UpdateCampaignVoicesRequest,
  VOICE_ID,
  VOICE_SLOTS,
  type VoiceSlot,
  type VoiceType,
} from '@gme/contracts';
import {
  campaigns,
  type Database,
  elements,
  type Executor,
  playerCharacters,
  type StoredVoices,
} from '@gme/db';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { VoiceConfig } from '../../config.ts';
import { campaignFor, OWNER_ONLY, PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';

type Dto = z.input<typeof CampaignVoices>;
/** La voz de cada hueco; la del narrador, siempre. */
export type Voices = Partial<Record<VoiceSlot, string>> & { narrator: string };
type ServerVoices = Pick<VoiceConfig, 'voiceId' | 'voices'> | null;

const castOf = (stored: StoredVoices): CastMember[] =>
  CastMember.array().catch([]).parse(stored.cast);

function idsOf(stored: StoredVoices): Partial<Record<VoiceSlot, string>> {
  const ids: Partial<Record<VoiceSlot, string>> = {};
  for (const slot of VOICE_SLOTS) {
    const id = stored.ids?.[slot];
    if (id && VOICE_ID.test(id)) ids[slot] = id;
  }
  return ids;
}

const serverIds = (server: ServerVoices): Partial<Record<VoiceSlot, string>> =>
  server ? { ...server.voices, narrator: server.voiceId } : {};

export const campaignVoicesDto = (stored: StoredVoices, server: ServerVoices): Dto => {
  const ours = serverIds(server);
  return {
    cast: castOf(stored),
    ids: idsOf(stored),
    serverSlots: VOICE_SLOTS.filter((slot) => ours[slot]),
  };
};

/** Qué voz de ElevenLabs lee cada línea: la de la campaña, la del servidor o la más parecida. */
export function voiceResolver(
  stored: StoredVoices,
  server: Pick<VoiceConfig, 'voiceId' | 'voices'>,
): (speaker: string | null) => string {
  const voices: Voices = { narrator: server.voiceId, ...server.voices, ...idsOf(stored) };
  const types = new Map(castOf(stored).map((c) => [speakerKey(c.name), c.voice]));
  return (speaker) => {
    if (speaker === null) return voices.narrator;
    return voiceFor(types.get(speakerKey(speaker)) ?? suggestVoice(speaker, ''), voices);
  };
}

async function locked(tx: Executor, campaignId: string): Promise<StoredVoices> {
  const [row] = await tx
    .select({ voices: campaigns.voices })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .for('update');
  return row?.voices ?? {};
}

const save = (tx: Executor, campaignId: string, voices: StoredVoices) =>
  tx.update(campaigns).set({ voices }).where(eq(campaigns.id, campaignId));

/** Pone (o cambia) una voz; al llenarse el reparto, sale quien entró primero. */
function put(cast: readonly CastMember[], member: CastMember): CastMember[] {
  const key = speakerKey(member.name);
  const at = cast.findIndex((c) => speakerKey(c.name) === key);
  if (at >= 0) return cast.map((c, i) => (i === at ? { ...member, name: c.name } : c));
  return [...cast, member].slice(-CAST_MAX);
}

export async function getCampaignVoices(
  db: Database,
  server: ServerVoices,
  actor: Actor,
  campaignId: string,
): Promise<Dto> {
  return campaignVoicesDto((await campaignFor(db, actor, campaignId)).voices, server);
}

/** El reparto lo cambia cualquiera que juegue; las voces de ElevenLabs, quien creó la campaña. */
export async function updateCampaignVoices(
  db: Database,
  server: ServerVoices,
  actor: Actor,
  campaignId: string,
  body: z.output<typeof UpdateCampaignVoicesRequest>,
): Promise<Dto> {
  return db.transaction(async (tx) => {
    await campaignFor(tx, actor, campaignId, body.ids ? OWNER_ONLY : PLAY_ROLES);
    const stored = await locked(tx, campaignId);
    let cast = castOf(stored);
    for (const { name, voice } of body.cast ?? []) {
      cast = voice
        ? put(cast, { name, voice, by: 'table' })
        : cast.filter((c) => speakerKey(c.name) !== speakerKey(name));
    }
    const ids = idsOf(stored);
    for (const slot of VOICE_SLOTS) {
      const id = body.ids?.[slot];
      if (id === null) Reflect.deleteProperty(ids, slot);
      else if (id !== undefined) ids[slot] = id;
    }
    const next = { cast, ids };
    await save(tx, campaignId, next);
    return campaignVoicesDto(next, server);
  });
}

export interface CastUpdate {
  stored: StoredVoices;
  /** El tipo de voz de quienes hablan en esta narración. */
  speaking: CastMember[];
}

/**
 * Da voz a quienes hablan en una narración: la que pide el GM o, si el personaje es nuevo y nadie
 * dijo nada, la que elige el sistema por su descripción. Lo que puso la mesa manda sobre el GM.
 */
export async function castSpeakers(
  tx: Executor,
  campaignId: string,
  speakers: readonly string[],
  asked: readonly { name: string; voice: VoiceType }[],
): Promise<CastUpdate> {
  const stored = await locked(tx, campaignId);
  let cast = castOf(stored);
  const before = cast;
  const find = (name: string) => cast.find((c) => speakerKey(c.name) === speakerKey(name));
  for (const { name, voice } of asked) {
    if (find(name)?.by !== 'table') cast = put(cast, { name, voice, by: 'gm' });
  }
  const unknown = speakers
    .map((name) => name.slice(0, SPEAKER_NAME_MAX).trim())
    .filter((name) => !find(name));
  if (unknown.length > 0) {
    const about = await descriptions(tx, campaignId);
    for (const name of unknown) {
      const inUse = cast.map((c) => c.voice);
      const voice = suggestVoice(name, about.get(speakerKey(name)) ?? '', inUse);
      cast = put(cast, { name, voice, by: 'auto' });
    }
  }
  const next: StoredVoices = { ...stored, cast };
  if (cast !== before) await save(tx, campaignId, next);
  const speaking = [...new Set(speakers.map((name) => find(name.slice(0, SPEAKER_NAME_MAX))))];
  return { stored: next, speaking: speaking.filter((c) => c !== undefined) };
}

/** Lo que se sabe de los personajes de la campaña: los de las listas y los jugadores. */
async function descriptions(tx: Executor, campaignId: string): Promise<Map<string, string>> {
  const known = await tx
    .select({ name: elements.name, about: elements.notes })
    .from(elements)
    .where(eq(elements.campaignId, campaignId));
  const heroes = await tx
    .select({ name: playerCharacters.name, about: playerCharacters.concept })
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaignId));
  // «Cebadilla, el mesonero» habla como «Cebadilla»: lo que sigue a la coma dice quién es.
  const short = known.flatMap(({ name, about }) => {
    const [first = '', ...rest] = name.split(',');
    const who = rest.join(',').trim();
    return who ? [[speakerKey(first), `${who}. ${about}`] as const] : [];
  });
  return new Map([
    ...short,
    ...[...known, ...heroes].map((c) => [speakerKey(c.name), c.about] as const),
  ]);
}
