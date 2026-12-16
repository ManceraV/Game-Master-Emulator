/**
 * Corregir la historia (D24): decirle al GM qué contó mal, o volver a un punto anterior de la
 * aventura. Lo deshecho no se borra: queda plegado en la Mesa y se puede recuperar.
 */
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useErrorText } from '../components/toast.tsx';
import { Button, cx, Dialog, Spinner, TextArea } from '../components/ui.tsx';
import { api, type Body } from '../lib/api.ts';
import type { AdventureState, OracleEvent } from '../lib/types.ts';

export type BacktrackTo = Body<'previewBacktrack'>;

/** Con qué se abre el diálogo: desde una tarjeta (`event`) o en general. */
export interface CorrectionDraft {
  way: 'note' | 'back';
  event?: OracleEvent;
}

interface DialogProps {
  draft: CorrectionDraft | null;
  onClose: () => void;
  state: AdventureState;
  /** Título de la tarjeta elegida, como se lee en la Mesa. */
  titleOf: (event: OracleEvent) => string;
  pending: boolean;
  onNote: (text: string, targetEventId?: string) => Promise<unknown>;
  onBack: (target: BacktrackTo, reason: string) => Promise<unknown>;
}

export function CorrectionDialog({ draft, onClose, ...rest }: DialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={draft !== null} onClose={onClose} title={t('corrections.title')}>
      {draft ? (
        <CorrectionForm
          key={`${draft.way}:${draft.event?.id ?? ''}`}
          draft={draft}
          onClose={onClose}
          {...rest}
        />
      ) : null}
    </Dialog>
  );
}

function Choice({
  name,
  checked,
  onChoose,
  label,
  hint,
}: {
  name: string;
  checked: boolean;
  onChoose: () => void;
  label: ReactNode;
  hint?: string;
}) {
  return (
    <label
      className={cx(
        'flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2',
        checked ? 'border-accent bg-raised' : 'border-line',
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChoose}
        className="mt-1 accent-(--color-accent)"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{label}</span>
        {hint ? <span className="text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

function CorrectionForm({
  draft,
  onClose,
  state,
  titleOf,
  pending,
  onNote,
  onBack,
}: Omit<DialogProps, 'draft'> & { draft: CorrectionDraft }) {
  const { t } = useTranslation();
  const { event } = draft;
  const [way, setWay] = useState(draft.way);
  const [text, setText] = useState('');
  const [to, setTo] = useState<BacktrackTo['to']>(event ? 'event' : 'lastPlay');
  const target: BacktrackTo = to === 'event' ? { to, eventId: event?.id ?? '' } : { to };
  const scene = state.currentScene ?? state.scenes.at(-1);
  const preview = useBacktrackPreview(state, target, way === 'back');
  // Recuperar lo deshecho no es una corrección para el GM: solo se vuelve atrás.
  const redo = event?.kind === 'backtrack';

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (way === 'note' && !body) return;
    void (way === 'note' ? onNote(body, event?.id) : onBack(target, body)).then(
      onClose,
      () => undefined,
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {redo ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted">{t('corrections.intro')}</legend>
          {(['note', 'back'] as const).map((option) => (
            <Choice
              key={option}
              name="correction-way"
              checked={way === option}
              onChoose={() => {
                setWay(option);
              }}
              label={t(`corrections.way.${option}`)}
              hint={t(`corrections.way.${option}Hint`)}
            />
          ))}
        </fieldset>
      )}
      {way === 'note' && event ? (
        <p className="text-sm">{t('corrections.about', { card: titleOf(event) })}</p>
      ) : null}
      {way === 'back' ? (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('corrections.where')}</legend>
            {event ? (
              <Choice
                name="correction-to"
                checked={to === 'event'}
                onChoose={() => {
                  setTo('event');
                }}
                label={
                  redo ? t('corrections.redo') : t('corrections.toEvent', { card: titleOf(event) })
                }
              />
            ) : null}
            {redo ? null : (
              <>
                <Choice
                  name="correction-to"
                  checked={to === 'lastPlay'}
                  onChoose={() => {
                    setTo('lastPlay');
                  }}
                  label={t('corrections.toLast')}
                />
                {scene ? (
                  <Choice
                    name="correction-to"
                    checked={to === 'sceneStart'}
                    onChoose={() => {
                      setTo('sceneStart');
                    }}
                    label={t('corrections.toScene', { number: scene.number })}
                  />
                ) : null}
              </>
            )}
          </fieldset>
          <BacktrackPreviewBox preview={preview} />
        </>
      ) : null}
      <TextArea
        label={way === 'note' ? t('corrections.noteLabel') : t('corrections.reasonLabel')}
        placeholder={
          way === 'note' ? t('corrections.notePlaceholder') : t('corrections.reasonPlaceholder')
        }
        hint={way === 'note' ? t('corrections.noteHint') : undefined}
        value={text}
        maxLength={way === 'note' ? 1000 : 500}
        required={way === 'note'}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <Button
        type="submit"
        variant={way === 'note' ? 'primary' : 'danger'}
        className="self-end"
        disabled={pending || (way === 'note' ? !text.trim() : !preview.isSuccess)}
      >
        {way === 'note'
          ? t('corrections.sendNote')
          : redo
            ? t('corrections.doRedo')
            : t('corrections.doBack')}
      </Button>
    </form>
  );
}

const useBacktrackPreview = (state: AdventureState, target: BacktrackTo, enabled: boolean) => {
  const { id: adventureId, version } = state.adventure;
  return useQuery({
    queryKey: ['backtrack', adventureId, version, target],
    queryFn: () => api('previewBacktrack', { params: { adventureId }, body: target }),
    retry: false,
    enabled,
  });
};

/** Qué se deshace y cómo queda la partida, dicho antes de hacerlo. */
function BacktrackPreviewBox({ preview }: { preview: ReturnType<typeof useBacktrackPreview> }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  if (preview.isPending) return <Spinner label={t('app.loading')} />;
  if (preview.isError) {
    const { title, description } = errorText(preview.error);
    return (
      <p role="alert" className="text-sm text-no">
        {description ?? title}
      </p>
    );
  }
  const { undone, scene, chaos } = preview.data;
  return (
    <div
      role="status"
      className="flex flex-col gap-1 rounded-lg border border-line bg-raised px-3 py-2 text-sm"
    >
      <p className="font-medium">{t('corrections.undoes', { count: undone })}</p>
      <p>
        {!scene
          ? t('corrections.leavesNone')
          : scene.open
            ? t('corrections.leavesOpen', { number: scene.number })
            : t('corrections.leavesClosed', { number: scene.number })}
        {chaos.before === chaos.after ? '' : ` ${t('corrections.chaos', chaos)}`}
      </p>
      <p className="text-xs text-muted">{t('corrections.kept')}</p>
    </div>
  );
}

/** La puerta a todo lo de arriba, siempre a mano. */
export function CorrectButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <Button
      size="sm"
      variant="ghost"
      className={className}
      aria-haspopup="dialog"
      title={t('corrections.openHint')}
      onClick={onClick}
    >
      <span aria-hidden="true">↶</span>
      {t('corrections.open')}
    </Button>
  );
}

/** Lo que el GM aún no ha atendido, encima de la barra de la Mesa. */
export function CorrectionsBanner({
  state,
  pending,
  onResolve,
}: {
  state: AdventureState;
  pending: boolean;
  onResolve: (correctionId: string) => void;
}) {
  const { t } = useTranslation();
  if (state.corrections.length === 0) return null;
  return (
    <ul aria-label={t('corrections.pending')} className="flex flex-col gap-2">
      {state.corrections.map((c) => (
        <li
          key={c.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-event/60 bg-raised px-3 py-2"
        >
          <p className="min-w-0 flex-1 basis-56 text-sm">
            <span aria-hidden="true" className="mr-1.5 text-event">
              {c.kind === 'note' ? '✎' : '↶'}
            </span>
            {c.kind === 'note'
              ? t('corrections.pendingNote', { text: c.text })
              : t('corrections.pendingBack')}
          </p>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              onResolve(c.id);
            }}
          >
            {t('corrections.settle')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Jugadas deshechas de una misma vuelta atrás, plegadas. */
export function UndoneGroup({
  count,
  reason,
  children,
}: {
  count: number;
  reason: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <details className="rounded-lg border border-dashed border-line px-3 py-2">
      <summary className="cursor-pointer text-sm text-muted">
        {t('corrections.undoneGroup', { count })}
        {reason ? ` · ${reason}` : ''}
      </summary>
      <ol className="mt-3 flex flex-col gap-3">{children}</ol>
    </details>
  );
}
