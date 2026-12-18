/**
 * Chat con el GM de la app (D37, docs/16): Claude dirige desde el servidor y la mesa le escribe
 * aquí. Lo ven todos; escriben el dueño y los jugadores. La narración sigue llegando al feed (con
 * voz); aquí van los mensajes de la mesa y lo que el GM les contesta.
 */
import { GM_WEB_MESSAGE_MAX, type GmWebChat, type GmWebError } from '@gme/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, cx, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { keys } from '../lib/queries.ts';

type Activity =
  | 'thinking'
  | 'narrate'
  | 'picture'
  | 'combat'
  | 'dice'
  | 'oracle'
  | 'scene'
  | 'notes'
  | 'read'
  | 'working';

/** Qué está haciendo, dicho para la mesa, según la herramienta que usa. */
const ACTIVITIES: readonly [RegExp, Activity][] = [
  [/^gm_narrate$/, 'narrate'],
  [/^gm_(illustrate|portrait)$/, 'picture'],
  [/combat|attack|stance/, 'combat'],
  [/roll|dice/, 'dice'],
  [/fate|ask|meaning|random_event|npc_|lore|oracle|discovery/, 'oracle'],
  [/scene|journey|council|fellowship|undertaking/, 'scene'],
  [/journal|list|track|chapter|note|update|correction|retcon|backtrack/, 'notes'],
  [/^(get_|read_|how_to|book_|library|.*_how_to_play|.*glossary|.*_company)/, 'read'],
];

export function activityOf(tool: string | null): Activity {
  if (!tool) return 'thinking';
  return ACTIVITIES.find(([pattern]) => pattern.test(tool))?.[1] ?? 'working';
}

/** Errores con los que reintentar tiene sentido; los demás piden otra cosa. */
const RETRYABLE: ReadonlySet<GmWebError> = new Set([
  'busy',
  'api',
  'interrupted',
  'limit',
  'length',
]);

export function GmWebChatPanel({ adventureId, chat }: { adventureId: string; chat: GmWebChat }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const log = useRef<HTMLOListElement>(null);

  const onChat = (next: GmWebChat) => {
    queryClient.setQueryData(keys.gmWebChat(adventureId), next);
  };
  const send = useMutation({
    mutationFn: (value: string) =>
      api('sendGmWebMessage', { params: { adventureId }, body: { text: value } }),
    onSuccess: (next) => {
      setText('');
      onChat(next);
    },
    onError: toast.fail,
  });
  const retry = useMutation({
    mutationFn: () => api('retryGmWeb', { params: { adventureId } }),
    onSuccess: onChat,
    onError: toast.fail,
  });

  // Lo nuevo, a la vista: el chat crece hacia abajo.
  const count = chat.messages.length;
  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [count]);

  const turn = chat.turn;
  const thinking = turn?.status === 'running';
  const failed = turn && !thinking && turn.error ? turn.error : null;

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (value && !send.isPending) send.mutate(value);
  };

  return (
    <section
      aria-labelledby="gm-web-title"
      data-testid="gm-web-chat"
      className="flex flex-col gap-2 rounded-xl border border-line bg-bg/70 px-3 py-2.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="gm-web-title" className="text-sm font-semibold">
          <span aria-hidden="true" className="text-accent">
            ✦{' '}
          </span>
          {t('gmWeb.chat.title')}
        </h2>
        <p className="text-xs text-muted max-sm:hidden short:hidden">{t('gmWeb.chat.hint')}</p>
      </div>

      {count > 0 ? (
        <ol
          ref={log}
          role="log"
          aria-label={t('gmWeb.chat.log')}
          className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1 sm:max-h-56 short:max-h-28"
        >
          {chat.messages.map((message) => (
            <li
              key={message.id}
              className={cx(
                'flex max-w-[92%] flex-col gap-0.5',
                message.mine ? 'self-end items-end' : 'self-start items-start',
              )}
            >
              <span className="text-[0.7rem] text-muted">
                {message.kind === 'gm'
                  ? t('gmWeb.chat.gm')
                  : message.mine
                    ? t('gmWeb.chat.you')
                    : (message.authorName ?? t('sharing.someone'))}
              </span>
              <p
                className={cx(
                  'rounded-lg border px-2.5 py-1.5 text-sm break-words whitespace-pre-wrap',
                  message.kind === 'gm'
                    ? 'border-accent/50 bg-surface'
                    : message.mine
                      ? 'border-line bg-raised'
                      : 'border-line bg-bg',
                  message.state === 'refused' && 'opacity-60',
                )}
              >
                {message.text}
              </p>
              {message.state === 'pending' ? (
                <span className="text-[0.7rem] text-muted">{t('gmWeb.chat.pending')}</span>
              ) : null}
              {message.state === 'refused' ? (
                <span className="text-[0.7rem] text-muted">{t('gmWeb.chat.refused')}</span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">{t('gmWeb.chat.empty')}</p>
      )}

      <div aria-live="polite" className="min-h-0 empty:hidden">
        {thinking ? (
          <Spinner label={t(`gmWeb.activity.${activityOf(turn.activity)}`)} />
        ) : failed ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span role="alert" className="text-danger">
              {t(`gmWeb.errors.${failed}`)}
            </span>
            {chat.canWrite && RETRYABLE.has(failed) ? (
              <Button
                size="sm"
                disabled={retry.isPending}
                onClick={() => {
                  retry.mutate();
                }}
              >
                {t('app.retry')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {chat.canWrite ? (
        <form className="flex gap-2" onSubmit={onSubmit}>
          <label htmlFor="gm-web-input" className="sr-only">
            {t('gmWeb.chat.label')}
          </label>
          <input
            id="gm-web-input"
            className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            placeholder={t('gmWeb.chat.placeholder')}
            value={text}
            maxLength={GM_WEB_MESSAGE_MAX}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" disabled={!text.trim() || send.isPending}>
            {t('gmWeb.chat.send')}
          </Button>
        </form>
      ) : (
        <p className="text-xs text-muted">{t('gmWeb.chat.viewer')}</p>
      )}
    </section>
  );
}
