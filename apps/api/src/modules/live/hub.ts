/**
 * Tiempo real (D23): quién está mirando cada campaña y a quién avisar cuando cambia.
 *
 * Los casos de uso no saben nada de esto. Cuando `campaignFor` autoriza una escritura anota la
 * campaña (`touchCampaign`), y el borde (REST o MCP) avisa al terminar bien (`announcing`). Así,
 * cualquier jugada, nota o ajuste nuevo llega a la mesa sin tener que acordarse de avisar.
 *
 * Los suscriptores viven en la memoria del proceso: la app corre en una sola instancia. Con más de
 * una haría falta un canal común (por ejemplo, LISTEN/NOTIFY de Postgres).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { LIVE_READY_EVENT, type LiveMessage } from '@gme/contracts';

interface Touched {
  campaigns: Set<string>;
  by: string | null;
}
const touched = new AsyncLocalStorage<Touched>();

/** Anota que esta petición cambia la campaña. Fuera de `announcing` no hace nada. */
export function touchCampaign(campaignId: string): void {
  touched.getStore()?.campaigns.add(campaignId);
}

interface Subscriber {
  /** Va en el saludo, para que la pestaña pueda decir si está a la vista. */
  id: string;
  campaignId: string;
  userId: string;
  stream: Readable;
  /** Abierta no es lo mismo que a la vista: la pestaña puede estar detrás o el celular, bloqueado. */
  visible: boolean;
  expires: NodeJS.Timeout;
}

/** Comentario SSE cada poco: los proxies cortan las conexiones que no dicen nada (100 s). */
const HEARTBEAT_MS = 25_000;
/** Al acabar, el navegador se reconecta y se vuelve a comprobar la sesión y la pertenencia. */
const MAX_AGE_MS = 15 * 60_000;
/** Pestañas abiertas por persona; al pasarse, se cierra la más antigua. */
const MAX_PER_USER = 12;

export class LiveHub {
  private readonly subscribers = new Set<Subscriber>();
  private heartbeat: NodeJS.Timeout | null = null;

  /** Abre el canal de una pestaña: el flujo que se devuelve es el cuerpo de la respuesta SSE. */
  open(campaignId: string, userId: string): Readable {
    const mine = [...this.subscribers].filter((s) => s.userId === userId);
    if (mine.length >= MAX_PER_USER) mine[0]?.stream.push(null);

    // Sin `read`: los datos se empujan cuando hay algo que contar.
    const stream = new Readable({ read: () => undefined });
    const subscriber: Subscriber = {
      id: randomUUID(),
      campaignId,
      userId,
      stream,
      visible: true,
      expires: setTimeout(() => stream.push(null), MAX_AGE_MS).unref(),
    };
    const drop = () => {
      clearTimeout(subscriber.expires);
      this.subscribers.delete(subscriber);
      if (this.subscribers.size === 0 && this.heartbeat) {
        clearInterval(this.heartbeat);
        this.heartbeat = null;
      }
    };
    stream.once('end', drop).once('close', drop);
    this.subscribers.add(subscriber);
    this.heartbeat ??= setInterval(() => {
      for (const s of this.subscribers) s.stream.push(': sigo aquí\n\n');
    }, HEARTBEAT_MS).unref();
    stream.push(`retry: 2000\nid: ${subscriber.id}\nevent: ${LIVE_READY_EVENT}\ndata:\n\n`);
    return stream;
  }

  publish(campaignId: string, message: LiveMessage): void {
    const data = `data: ${JSON.stringify(message)}\n\n`;
    for (const s of this.subscribers) if (s.campaignId === campaignId) s.stream.push(data);
  }

  /** Cuántas pestañas miran la campaña (para pruebas y diagnóstico). */
  watching(campaignId: string): number {
    return [...this.subscribers].filter((s) => s.campaignId === campaignId).length;
  }

  /** La pestaña dice si se ve. Solo cambia las de quien lo pide. */
  setVisible(id: string, userId: string, visible: boolean): void {
    for (const s of this.subscribers) if (s.id === id && s.userId === userId) s.visible = visible;
  }

  /** ¿Esta persona tiene la campaña a la vista en alguna pantalla? Entonces no hace falta avisarle. */
  isWatching(campaignId: string, userId: string): boolean {
    return [...this.subscribers].some(
      (s) => s.visible && s.campaignId === campaignId && s.userId === userId,
    );
  }

  closeAll(): void {
    for (const s of this.subscribers) s.stream.push(null);
  }

  /** Ejecuta un cambio y, si sale bien, avisa a quien mira las campañas que tocó. */
  async announcing<T>(by: string | null, change: () => Promise<T>): Promise<T> {
    const store: Touched = { campaigns: new Set(), by };
    const result = await touched.run(store, change);
    for (const campaignId of store.campaigns) this.publish(campaignId, { by });
    return result;
  }
}
