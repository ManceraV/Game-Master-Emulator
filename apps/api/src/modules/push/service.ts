/**
 * Avisos en el celular (D34, docs/12): los aparatos de cada persona, qué avisos quiere y a quién se
 * manda cada uno. Se avisa después de que la jugada quede guardada y sin esperar al resultado: un
 * fallo aquí nunca la rompe ni la retrasa.
 */
import { createHash } from 'node:crypto';
import {
  NOTICE_KINDS,
  type NoticeKind,
  type PlayResponse,
  type PushDeviceRequest,
  type PushNotice,
  type PushStatus,
  type PushTestResponse,
  type UpdateNoticesRequest,
} from '@gme/contracts';
import { campaignMembers, type Database, pushSubscriptions, sessions, users } from '@gme/db';
import { and, count, desc, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { encryptPush } from './encrypt.ts';
import { type Delivery, pushEndpoint, type PushSender } from './send.ts';
import { noticeText, playText } from './text.ts';

/** Aparatos por persona; al pasarse, sale el que lleva más tiempo sin abrir la app. */
export const MAX_DEVICES = 10;
/** Un aparato con la sesión caducada sigue recibiendo avisos este tiempo: al tocarlos, entra. */
export const EXPIRED_GRACE_DAYS = 30;
/** Las jugadas seguidas de una persona se juntan en un aviso: en un combate son decenas. */
export const PLAY_GATHER_MS = 15_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PushDeps {
  db: Database;
  /** `null` sin la clave del servidor: no se avisa a nadie. */
  sender: PushSender | null;
  /** ¿Tiene la campaña a la vista en alguna pantalla? */
  isWatching: (campaignId: string, userId: string) => boolean;
  now: () => Date;
  log: { error(details: Record<string, unknown>, message: string): void };
  gatherMs?: number;
}

interface Campaign {
  id: string;
  title: string;
}
export interface PaintedIllustration {
  campaign: Campaign;
  adventureId: string;
  caption: string;
}

export interface PushService {
  status(actor: Actor): Promise<PushStatus>;
  saveDevice(actor: Actor, device: PushDeviceRequest): Promise<PushStatus>;
  removeDevice(actor: Actor): Promise<PushStatus>;
  updateNotices(actor: Actor, body: z.output<typeof UpdateNoticesRequest>): Promise<PushStatus>;
  test(actor: Actor): Promise<z.output<typeof PushTestResponse>>;
  /** Una jugada ya guardada. */
  played: (actor: Actor, play: z.input<typeof PlayResponse>) => void;
  /** Una ilustración que acaba de quedar lista. */
  illustrated: (illustration: PaintedIllustration) => void;
  close(): void;
}

interface Notice {
  kind: NoticeKind;
  campaign: Campaign;
  adventureId: string;
  /** Quien lo hizo ya lo sabe. */
  except?: string;
  /** Avisos más nuevos de la misma aventura: quien los recibió ya no necesita este. */
  after?: ReadonlySet<NoticeKind>;
  body: (locale: 'es' | 'en') => string;
}

interface Gathering extends Notice {
  after: Set<NoticeKind>;
  timer: NodeJS.Timeout;
}

export function createPushService(deps: PushDeps): PushService {
  const { db, sender, isWatching, now, log, gatherMs = PLAY_GATHER_MS } = deps;
  /** Jugadas esperando a juntarse, por aventura y persona. */
  const gathering = new Map<string, Gathering>();

  const liveSession = () =>
    and(
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, new Date(now().getTime() - EXPIRED_GRACE_DAYS * DAY_MS)),
    );

  async function status(actor: Actor): Promise<PushStatus> {
    const [user] = await db
      .select({ muted: users.mutedNotices })
      .from(users)
      .where(eq(users.id, actor.userId))
      .limit(1);
    const [mine] = await db
      .select({ id: pushSubscriptions.sessionId })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.sessionId, actor.sessionId))
      .limit(1);
    const [all] = await db
      .select({ n: count() })
      .from(pushSubscriptions)
      .innerJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
      .where(and(eq(sessions.userId, actor.userId), liveSession()));
    const wants = (kind: NoticeKind) => !user?.muted.includes(kind);
    return {
      publicKey: sender?.publicKey ?? null,
      thisDevice: mine !== undefined,
      devices: all?.n ?? 0,
      notices: {
        narration: wants('narration'),
        play: wants('play'),
        illustration: wants('illustration'),
      },
    };
  }

  const forget = (endpoint: string) =>
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));

  async function sendTo(
    device: { endpoint: string; p256dh: string; auth: string },
    notice: PushNotice,
    urgency: 'normal' | 'high',
  ): Promise<Delivery> {
    if (!sender) return 'failed';
    const topic = createHash('sha256').update(notice.tag).digest('base64url').slice(0, 32);
    const delivery = await sender.send(device, { text: JSON.stringify(notice), topic, urgency });
    if (delivery === 'gone') await forget(device.endpoint);
    return delivery;
  }

  async function deliver(notice: Notice): Promise<void> {
    const { kind, campaign, adventureId, except, after = new Set(), body } = notice;
    const devices = await db
      .select({
        userId: users.id,
        locale: users.locale,
        muted: users.mutedNotices,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .innerJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
      .innerJoin(users, eq(users.id, sessions.userId))
      .innerJoin(campaignMembers, eq(campaignMembers.userId, users.id))
      .where(and(eq(campaignMembers.campaignId, campaign.id), liveSession()));
    await Promise.all(
      devices
        .filter(
          (d) =>
            d.userId !== except &&
            !d.muted.includes(kind) &&
            [...after].every((newer) => d.muted.includes(newer)) &&
            !isWatching(campaign.id, d.userId),
        )
        .map(({ locale, endpoint, p256dh, auth }) =>
          sendTo(
            { endpoint, p256dh, auth },
            {
              title: campaign.title,
              body: body(locale),
              tag: `adventure:${adventureId}`,
              url: `/adventures/${adventureId}`,
              lang: locale,
            },
            kind === 'narration' ? 'high' : 'normal',
          ),
        ),
    );
  }

  /** Manda el aviso sin que nadie lo espere. */
  function post(notice: Notice): void {
    deliver(notice).catch((error: unknown) => {
      log.error({ err: error, notice: notice.kind }, 'No se pudieron mandar los avisos.');
    });
  }

  /** Lo que aún se está juntando de esa aventura ya es viejo para quien reciba este. */
  function overtake({ kind, adventureId }: Notice): void {
    for (const waiting of gathering.values()) {
      if (waiting.adventureId === adventureId) waiting.after.add(kind);
    }
  }

  function gather(notice: Notice & { except: string }): void {
    const key = `${notice.adventureId}:${notice.except}`;
    const waiting = gathering.get(key);
    if (waiting) {
      // Vuelve a ser lo último que pasó.
      waiting.after.clear();
      waiting.body = notice.body;
      return;
    }
    const timer = setTimeout(() => {
      const ready = gathering.get(key);
      gathering.delete(key);
      if (ready) post(ready);
    }, gatherMs);
    gathering.set(key, { ...notice, after: new Set(), timer: timer.unref() });
  }

  return {
    status,

    async saveDevice(actor, { endpoint: address, keys }) {
      if (!sender) throw conflict('Los avisos no están configurados en este servidor.');
      const endpoint = pushEndpoint(address);
      if (endpoint === null) {
        throw badRequest('Este navegador usa un servicio de avisos que no conocemos.');
      }
      try {
        encryptPush('', keys);
      } catch {
        throw badRequest('Las claves del navegador no son válidas.');
      }
      await db.transaction(async (tx) => {
        // Un navegador, una suscripción: se va la de antes de esta sesión y, si otra persona usó
        // este mismo navegador, la suya.
        await tx
          .delete(pushSubscriptions)
          .where(
            or(
              eq(pushSubscriptions.sessionId, actor.sessionId),
              eq(pushSubscriptions.endpoint, endpoint),
            ),
          );
        await tx
          .insert(pushSubscriptions)
          .values({ sessionId: actor.sessionId, endpoint, ...keys, createdAt: now() })
          .onConflictDoNothing();
        const surplus = await tx
          .select({ id: pushSubscriptions.sessionId })
          .from(pushSubscriptions)
          .innerJoin(sessions, eq(sessions.id, pushSubscriptions.sessionId))
          .where(eq(sessions.userId, actor.userId))
          .orderBy(desc(pushSubscriptions.createdAt))
          .offset(MAX_DEVICES);
        if (surplus.length > 0) {
          await tx.delete(pushSubscriptions).where(
            inArray(
              pushSubscriptions.sessionId,
              surplus.map((s) => s.id),
            ),
          );
        }
      });
      return status(actor);
    },

    async removeDevice(actor) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.sessionId, actor.sessionId));
      return status(actor);
    },

    async updateNotices(actor, body) {
      await db.transaction(async (tx) => {
        const [user] = await tx
          .select({ muted: users.mutedNotices })
          .from(users)
          .where(eq(users.id, actor.userId))
          .for('update');
        const mutedNotices = NOTICE_KINDS.filter((kind) => {
          const wanted = body[kind];
          return wanted === undefined ? user?.muted.includes(kind) : !wanted;
        });
        await tx.update(users).set({ mutedNotices }).where(eq(users.id, actor.userId));
      });
      return status(actor);
    },

    async test(actor) {
      const [device] = await db
        .select({
          endpoint: pushSubscriptions.endpoint,
          p256dh: pushSubscriptions.p256dh,
          auth: pushSubscriptions.auth,
        })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.sessionId, actor.sessionId))
        .limit(1);
      if (!device) return { result: 'gone' };
      const result = await sendTo(
        device,
        {
          title: 'Game Master Emulator',
          body: noticeText[actor.locale].test,
          tag: 'test',
          url: '/settings',
          lang: actor.locale,
        },
        'high',
      );
      return { result };
    },

    played(actor, { events, state }) {
      if (!sender) return;
      const { campaign, adventure } = state;
      const base = { campaign, adventureId: adventure.id };
      const narration = events.findLast((e) => e.kind === 'narration');
      if (narration) {
        const notice: Notice = {
          ...base,
          kind: 'narration',
          body: (locale) => noticeText[locale].narration(narration.value.plain),
          // Claude narra con la cuenta de una persona que suele estar en otra app: también le llega.
          ...(actor.type === 'user' && { except: actor.userId }),
        };
        overtake(notice);
        post(notice);
      } else if (actor.type === 'user' && events.length > 0) {
        gather({
          ...base,
          kind: 'play',
          except: actor.userId,
          body: (locale) => playText(events, locale),
        });
      }
    },

    illustrated({ campaign, adventureId, caption }) {
      if (!sender) return;
      const notice: Notice = {
        kind: 'illustration',
        campaign,
        adventureId,
        body: (locale) => noticeText[locale].illustration(caption),
      };
      overtake(notice);
      post(notice);
    },

    close() {
      for (const { timer } of gathering.values()) clearTimeout(timer);
      gathering.clear();
    },
  };
}
