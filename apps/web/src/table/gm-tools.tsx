/**
 * Herramientas del GM bajo la barra de pregunta: cada una con su nombre y para qué sirve. En el
 * ordenador se ven como tarjetas; en el móvil, un botón abre una hoja con las mismas tarjetas.
 */
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cx, Dialog } from '../components/ui.tsx';
import { CorrectButton } from './corrections.tsx';
import type { DialogKind } from './play-dialogs.tsx';

type Tool = Extract<DialogKind, 'event' | 'meaning' | 'npc' | 'list' | 'dice'>;
const ILLUSTRATE_ICON = '🎨';

const TOOLS: readonly { id: Tool; icon: string }[] = [
  { id: 'event', icon: '⚡' },
  { id: 'meaning', icon: '✦' },
  { id: 'npc', icon: '☺' },
  { id: 'list', icon: '🎲' },
  { id: 'dice', icon: '⚄' },
];

function ToolCard({
  tool,
  icon,
  onClick,
  className,
  hintClassName,
}: {
  tool: Tool | 'illustrate';
  icon: string;
  onClick: () => void;
  className?: string;
  hintClassName?: string;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t(`table.actions.${tool}`)}
      aria-describedby={hintId}
      className={cx(
        'flex min-w-0 flex-col items-start gap-0.5 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-left transition-colors hover:border-accent hover:bg-raised focus-visible:border-accent',
        className,
      )}
    >
      <span className="flex items-center gap-1.5 text-sm leading-tight font-semibold">
        <span aria-hidden="true" className={tool === 'event' ? 'text-event' : 'text-accent'}>
          {icon}
        </span>
        {t(`table.actions.${tool}`)}
      </span>
      <span id={hintId} className={cx('text-xs leading-snug text-muted', hintClassName)}>
        {t(`table.actions.${tool}Hint`)}
      </span>
    </button>
  );
}

export function GmTools({
  onOpen,
  onCorrect,
  onIllustrate,
  onCloseScene,
}: {
  onOpen: (tool: Tool) => void;
  /** Corregir al GM o volver atrás (D24). */
  onCorrect: () => void;
  /** Ilustrar un momento (D26). */
  onIllustrate: () => void;
  onCloseScene: () => void;
}) {
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div role="group" aria-label={t('table.actions.label')} className="flex flex-col gap-2">
      {/* Ordenador: las cinco herramientas a la vista; en el móvil, un botón abre la hoja. */}
      <div className="flex items-center gap-2">
        <p className="hidden text-xs text-muted sm:block">{t('table.actions.intro')}</p>
        <Button
          size="sm"
          className="sm:hidden"
          aria-haspopup="dialog"
          onClick={() => {
            setSheetOpen(true);
          }}
        >
          <span aria-hidden="true" className="text-event">
            ⚡
          </span>
          {t('table.actions.more')}
        </Button>
        <span className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="max-sm:hidden"
            aria-haspopup="dialog"
            title={t('table.actions.illustrateHint')}
            onClick={onIllustrate}
          >
            <span aria-hidden="true">{ILLUSTRATE_ICON}</span>
            {t('table.actions.illustrate')}
          </Button>
          <CorrectButton onClick={onCorrect} />
        </span>
        <Button
          size="sm"
          variant="primary"
          title={t('table.actions.closeSceneHint')}
          onClick={onCloseScene}
        >
          {t('table.actions.closeScene')}
        </Button>
      </div>
      <div className="hidden grid-cols-5 gap-2 sm:grid">
        {TOOLS.map(({ id, icon }) => (
          <ToolCard
            key={id}
            tool={id}
            icon={icon}
            hintClassName="short:hidden"
            onClick={() => {
              onOpen(id);
            }}
          />
        ))}
      </div>
      <Dialog
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
        }}
        title={t('table.actions.more')}
        placement="bottom"
      >
        <p className="mb-3 text-sm text-muted">{t('table.actions.intro')}</p>
        <div className="grid grid-cols-1 gap-2">
          {TOOLS.map(({ id, icon }) => (
            <ToolCard
              key={id}
              tool={id}
              icon={icon}
              className="py-3"
              onClick={() => {
                setSheetOpen(false);
                onOpen(id);
              }}
            />
          ))}
          <ToolCard
            tool="illustrate"
            icon={ILLUSTRATE_ICON}
            className="py-3"
            onClick={() => {
              setSheetOpen(false);
              onIllustrate();
            }}
          />
        </div>
      </Dialog>
    </div>
  );
}
