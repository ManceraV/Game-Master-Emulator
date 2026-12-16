/**
 * Voz del GM (D15, docs/08): la narración es un evento del registro (`narration`) que la Mesa lee
 * en voz alta. Si hay un proveedor configurado, el servidor genera su audio una sola vez (las dos
 * PCs piden el mismo), lo guarda unos días y lleva la cuenta de los créditos del mes. Sin
 * proveedor, sin créditos o si falla, la Mesa lee con la voz del navegador.
 */
import { narrationSpeakers, plainNarration } from '@gme/content';
import type { CastMember, NarrateBody, VoiceStatus } from '@gme/contracts';
import {
  type Database,
  narrationAudio,
  oracleEvents,
  type StoredVoices,
  voiceUsage,
} from '@gme/db';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { VoiceConfig } from '../../config.ts';
import { badRequest, conflict, notFound } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { adventureFor } from '../play/adventures.ts';
import { eventDtos, eventRow } from '../play/ledger.ts';
import { dropCorrections, type PlayContext, type PlayDeps, play, push } from '../play/service.ts';
import { castSpeakers, voiceResolver } from './cast.ts';
import { type TtsAudio, TtsError, type TtsProvider } from './provider.ts';

/** Días que se guarda el audio de una narración. */
export const AUDIO_TTL_DAYS = 7;

export interface VoiceLog {
  warn(details: Record<string, unknown>, message: string): void;
}

export interface VoiceDeps {
  db: Database;
  provider: TtsProvider | null;
  /** Voces de los personajes configuradas en el servidor (D27). */
  voices: VoiceConfig['voices'];
  monthlyCredits: number;
  now: () => Date;
  log: VoiceLog;
}

export interface VoiceService {
  status(): Promise<z.input<typeof VoiceStatus>>;
  /** Voces del servidor, o `null` si no hay. */
  readonly server: Pick<VoiceConfig, 'voiceId' | 'voices'> | null;
  /** Empieza a generar el audio en segundo plano, para que esté listo cuando la Mesa lo pida. */
  warm(eventId: string, raw: string, voices: StoredVoices): void;
  audio(actor: Actor, adventureId: string, eventId: string): Promise<TtsAudio>;
}

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

export function createVoiceService(deps: VoiceDeps): VoiceService {
  const { db, provider, monthlyCredits, now, log } = deps;
  const server = provider ? { voiceId: provider.voiceId, voices: deps.voices } : null;
  const inflight = new Map<string, Promise<TtsAudio>>();
  /** Por qué la última narración a varias voces la leyó entera el narrador. */
  let castProblem: string | null = null;

  async function creditsUsed(month: string): Promise<number> {
    const [row] = await db
      .select({ credits: voiceUsage.credits })
      .from(voiceUsage)
      .where(eq(voiceUsage.month, month))
      .limit(1);
    return row?.credits ?? 0;
  }

  /** Reserva los créditos antes de llamar al proveedor; `false` si no caben en el tope del mes. */
  async function reserve(month: string, credits: number): Promise<boolean> {
    if (credits > monthlyCredits) return false;
    const rows = await db
      .insert(voiceUsage)
      .values({ month, credits })
      .onConflictDoUpdate({
        target: voiceUsage.month,
        set: { credits: sql`${voiceUsage.credits} + ${credits}`, updatedAt: now() },
        setWhere: sql`${voiceUsage.credits} + ${credits} <= ${monthlyCredits}`,
      })
      .returning({ credits: voiceUsage.credits });
    return rows.length > 0;
  }

  async function refund(month: string, credits: number): Promise<void> {
    await db
      .update(voiceUsage)
      .set({ credits: sql`greatest(${voiceUsage.credits} - ${credits}, 0)`, updatedAt: now() })
      .where(eq(voiceUsage.month, month));
  }

  async function generate(
    tts: TtsProvider,
    eventId: string,
    raw: string,
    stored: StoredVoices,
  ): Promise<TtsAudio> {
    const voiceOf = voiceResolver(stored, { voiceId: tts.voiceId, voices: deps.voices });
    const lines = tts.prepare(raw, voiceOf);
    if (lines.length === 0) throw conflict('La narración no tiene nada que decir.');
    const credits = tts.credits(lines);
    const month = monthOf(now());
    if (!(await reserve(month, credits))) {
      throw conflict('Se acabaron los créditos de voz de este mes: la Mesa usa la del navegador.', {
        creditsLimit: monthlyCredits,
      });
    }
    let result: TtsAudio;
    try {
      result = await tts.synthesize(lines);
    } catch (error) {
      await refund(month, credits);
      const message = error instanceof TtsError ? error.message : 'Error desconocido.';
      log.warn({ eventId, status: error instanceof TtsError ? error.status : null }, message);
      throw conflict(`La voz del servidor falló: ${message}`);
    }
    if (result.castProblem) {
      log.warn({ eventId, code: result.castProblem }, 'La narración no salió a varias voces.');
    }
    if (lines.length > 1) castProblem = result.castProblem ?? null;
    await db
      .insert(narrationAudio)
      .values({
        eventId,
        provider: tts.id,
        model: tts.model,
        voiceId: voiceOf(null),
        mime: result.mime,
        audio: result.audio,
      })
      .onConflictDoNothing();
    const expired = new Date(now().getTime() - AUDIO_TTL_DAYS * 24 * 60 * 60 * 1000);
    await db.delete(narrationAudio).where(lt(narrationAudio.createdAt, expired));
    return result;
  }

  /** Una sola generación por narración: quien llega mientras se genera espera a la primera. */
  function once(
    tts: TtsProvider,
    eventId: string,
    raw: string,
    stored: StoredVoices,
  ): Promise<TtsAudio> {
    const pending = inflight.get(eventId);
    if (pending) return pending;
    const job = generate(tts, eventId, raw, stored).finally(() => inflight.delete(eventId));
    inflight.set(eventId, job);
    return job;
  }

  async function cached(eventId: string): Promise<TtsAudio | null> {
    const [row] = await db
      .select({ audio: narrationAudio.audio, mime: narrationAudio.mime })
      .from(narrationAudio)
      .where(eq(narrationAudio.eventId, eventId))
      .limit(1);
    return row ? { audio: row.audio, mime: row.mime } : null;
  }

  return {
    server: monthlyCredits > 0 ? server : null,

    async status() {
      const used = await creditsUsed(monthOf(now()));
      const on = provider !== null && monthlyCredits > 0;
      return {
        provider: on ? provider.id : null,
        model: on ? provider.model : null,
        creditsUsed: used,
        creditsLimit: on ? monthlyCredits : 0,
        available: on && used < monthlyCredits,
        castProblem: on ? castProblem : null,
      };
    },

    warm(eventId, raw, stored) {
      if (!provider || monthlyCredits <= 0) return;
      once(provider, eventId, raw, stored).catch(() => {
        // Ya registrado en `generate`; la Mesa lo volverá a pedir o usará la voz del navegador.
      });
    },

    async audio(actor, adventureId, eventId) {
      const { campaign } = await adventureFor(db, actor, adventureId);
      const [event] = await db
        .select({ input: oracleEvents.input })
        .from(oracleEvents)
        .where(
          and(
            eq(oracleEvents.id, eventId),
            eq(oracleEvents.adventureId, adventureId),
            eq(oracleEvents.kind, 'narration'),
          ),
        )
        .limit(1);
      if (!event) throw notFound('La narración');
      const found = await cached(eventId);
      if (found) return found;
      if (!provider || monthlyCredits <= 0) {
        throw conflict('La voz del servidor no está configurada: la Mesa usa la del navegador.');
      }
      const text = (event.input as { text?: unknown }).text;
      if (typeof text !== 'string') throw notFound('La narración');
      return once(provider, eventId, text, campaign.voices);
    },
  };
}

/** Tacha la narración que se corrige y da por atendidas las correcciones que la señalaban (D24). */
async function replaceNarration(ctx: PlayContext, eventId: string): Promise<void> {
  const target = await eventRow(ctx.tx, eventId);
  if (target?.adventureId !== ctx.loaded.adventure.id || target.kind !== 'narration') {
    throw notFound('La narración');
  }
  const [known] = await eventDtos(ctx.tx, [target]);
  if (known?.retconnedBy) throw conflict('Esa narración ya está anulada.');
  dropCorrections(ctx, (c) => c.targetEventId === eventId);
  const reason = ctx.actor.locale === 'en' ? 'Corrected narration' : 'Narración corregida';
  push(
    ctx,
    'retcon',
    { reason, targetEventId: eventId },
    { value: { targetEventId: eventId }, rolls: [], trace: [] },
    { retconOf: eventId },
  );
}

/** Publica una narración del GM en el registro, reparte sus voces y empieza a generar su audio. */
export async function narrate(
  deps: PlayDeps,
  voice: VoiceService,
  actor: Actor,
  adventureId: string,
  body: z.output<typeof NarrateBody>,
) {
  const plain = plainNarration(body.text);
  if (!plain) throw badRequest('La narración solo tiene marcas: falta el texto que se lee.');
  const { cast = [], ...narration } = body;
  let stored: StoredVoices = {};
  let speaking: CastMember[] = [];
  const result = await play(deps, actor, adventureId, async (ctx) => {
    const { replaces } = body;
    if (replaces !== undefined) await replaceNarration(ctx, replaces);
    // Al volver a narrar, el GM ya sabe que la mesa volvió atrás (D24).
    if (actor.type === 'mcpClient') dropCorrections(ctx, (c) => c.kind === 'backtrack');
    ({ stored, speaking } = await castSpeakers(
      ctx.tx,
      ctx.loaded.campaign.id,
      narrationSpeakers(body.text),
      cast,
    ));
    push(ctx, 'narration', narration, {
      value: { plain, characters: plain.length },
      rolls: [],
      trace: [],
    });
  });
  const event = result.events.at(-1);
  if (event) voice.warm(event.id, body.text, stored);
  return { result, speaking };
}
