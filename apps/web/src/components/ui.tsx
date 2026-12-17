/**
 * Componentes base accesibles, sin bibliotecas externas: botones, campos, diálogo y hoja con
 * trampa de foco, pestañas y puntos de peso.
 */
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

export const cx = (...classes: (string | false | null | undefined)[]): string =>
  classes.filter(Boolean).join(' ');

// ── Botones ─────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent text-accent-ink hover:brightness-110 disabled:opacity-50 border border-transparent',
  secondary: 'bg-raised text-ink border border-line hover:border-accent disabled:opacity-50',
  ghost: 'text-ink hover:bg-raised border border-transparent disabled:opacity-50',
  danger: 'bg-danger text-white hover:brightness-110 disabled:opacity-50 border border-transparent',
};
const SIZES: Record<Size, string> = {
  sm: 'px-2.5 py-1 text-sm',
  md: 'px-3.5 py-2 text-sm',
  lg: 'px-5 py-3 text-base',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type === 'submit' ? 'submit' : type === 'reset' ? 'reset' : 'button'}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    />
  );
}

// ── Campos ─────────────────────────────────────────────────────────────────

const inputClass =
  'w-full rounded-lg border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted focus:border-accent focus:outline-none';

interface FieldShell {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Texto pequeño a la derecha de la etiqueta (p. ej. "¿Qué significa?"). */
  aside?: ReactNode;
  className?: string;
}

function Shell({
  id,
  label,
  hint,
  error,
  aside,
  className,
  children,
}: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, hint: unknown, error: unknown): string | undefined =>
  [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;

export function TextField({
  label,
  hint,
  error,
  aside,
  className,
  id: givenId,
  ...rest
}: FieldShell & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>) {
  const autoId = useId();
  const id = givenId ?? autoId;
  return (
    <Shell id={id} label={label} hint={hint} error={error} aside={aside} className={className}>
      <input
        id={id}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...rest}
      />
    </Shell>
  );
}

export function TextArea({
  label,
  hint,
  error,
  aside,
  className,
  id: givenId,
  ...rest
}: FieldShell & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'>) {
  const autoId = useId();
  const id = givenId ?? autoId;
  return (
    <Shell id={id} label={label} hint={hint} error={error} aside={aside} className={className}>
      <textarea
        id={id}
        className={cx(inputClass, 'min-h-20 resize-y')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...rest}
      />
    </Shell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  aside,
  className,
  id: givenId,
  children,
  ...rest
}: FieldShell & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'>) {
  const autoId = useId();
  const id = givenId ?? autoId;
  return (
    <Shell id={id} label={label} hint={hint} error={error} aside={aside} className={className}>
      <select
        id={id}
        className={inputClass}
        aria-describedby={describedBy(id, hint, error)}
        {...rest}
      >
        {children}
      </select>
    </Shell>
  );
}

export function Checkbox({
  label,
  hint,
  className,
  ...rest
}: { label: ReactNode; hint?: ReactNode; className?: string } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'className'
>) {
  const id = useId();
  return (
    <div className={cx('flex items-start gap-2', className)}>
      <input id={id} type="checkbox" className="mt-1 size-4 accent-[var(--gme-accent)]" {...rest} />
      <div>
        <label htmlFor={id} className="text-sm text-ink">
          {label}
        </label>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

/** Deslizador con su valor al lado. */
export function RangeField({
  label,
  min,
  max,
  value,
  disabled,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="flex justify-between">
        {label}
        <span className="font-mono text-xs text-muted">{value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.05}
        value={value}
        disabled={disabled}
        className="accent-[var(--gme-accent)]"
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </label>
  );
}

// ── Diálogo y hoja ─────────────────────────────────────────────────────────

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = ref.current;
    const first =
      node?.querySelector<HTMLElement>('[data-autofocus]') ??
      node?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node)?.focus();
    return () => {
      previous?.focus();
    };
  }, [open]);

  // Si el botón pulsado se desactiva mientras espera (una tirada, por ejemplo), el foco cae al
  // <body> y las teclas ya no llegan al diálogo. El de encima lo recupera: Escape lo cierra y
  // Tab vuelve a recorrerlo.
  useEffect(() => {
    if (!open) return;
    const onStrayKey = (event: globalThis.KeyboardEvent) => {
      const node = ref.current;
      if (!node || document.activeElement !== document.body) return;
      const modals = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (modals[modals.length - 1] !== node) return;
      node.focus();
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onStrayKey);
    return () => {
      document.removeEventListener('keydown', onStrayKey);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (event.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  return { ref, onKeyDown };
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** `center` (modal), `bottom` (hoja inferior en móvil) o `side` (panel lateral). */
  placement?: 'center' | 'bottom' | 'side';
  footer?: ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  placement = 'center',
  footer,
  className,
}: DialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const { ref, onKeyDown } = useFocusTrap(open, onClose);
  if (!open) return null;

  const panel = {
    center: 'm-auto max-h-[90dvh] w-[min(36rem,calc(100vw-2rem))] rounded-2xl gme-reveal',
    // En el celular, la hoja y el panel llegan al borde y su contenido se aparta de la barra.
    bottom:
      'mt-auto max-h-[85dvh] w-full rounded-t-2xl gme-sheet-bottom gme-safe-x gme-safe-bottom',
    side: 'ml-auto h-full w-[min(30rem,100vw)] gme-sheet-side gme-safe-top gme-safe-bottom gme-safe-right',
  }[placement];

  return createPortal(
    <div
      className={cx(
        'fixed inset-0 z-50 flex bg-black/55 backdrop-blur-[2px]',
        placement === 'center' && 'gme-safe-x gme-safe-top gme-safe-bottom',
      )}
      onMouseDown={onClose}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        className={cx(
          'flex flex-col overflow-hidden border border-line bg-surface shadow-2xl focus:outline-none',
          panel,
          className,
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 id={titleId} className="font-display text-lg font-semibold">
            {title}
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={t('app.close')}>
            <span aria-hidden="true">✕</span>
          </Button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

// ── Pestañas ───────────────────────────────────────────────────────────────

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: readonly { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const baseId = useId();
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    if (next) {
      onChange(next.id);
      document.getElementById(`${baseId}-${next.id}`)?.focus();
    }
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto border-b border-line"
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          id={`${baseId}-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => {
            onChange(tab.id);
          }}
          onKeyDown={(e) => {
            move(e, index);
          }}
          className={cx(
            '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap',
            tab.id === value
              ? 'border-accent font-semibold text-ink'
              : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// ── Pequeñas piezas ────────────────────────────────────────────────────────

/** Peso de un elemento en su lista: ●●○ (máximo 3). */
export function WeightDots({ count, label }: { count: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="font-mono text-xs tracking-tight text-accent">
      {'●'.repeat(Math.min(count, 3))}
      <span className="text-line">{'○'.repeat(Math.max(0, 3 - count))}</span>
    </span>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-muted">
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-line border-t-accent"
      />
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="gme-card flex flex-col items-center gap-3 px-6 py-10 text-center">
      <p className="font-display text-xl">{title}</p>
      {children ? <p className="max-w-md text-sm text-muted">{children}</p> : null}
      {action}
    </div>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs text-muted',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <h1 className="font-display text-3xl font-semibold tracking-tight">{children}</h1>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

// ── Menú de acciones (⋯) ────────────────────────────────────────────────────

export interface MenuAction {
  label: string;
  run: () => void;
  /** Acción destructiva: se pinta en rojo. */
  danger?: boolean;
}

/** Botón «⋯» con un menú desplegable; se cierra con Escape o al pulsar fuera. */
export function ActionsMenu({ actions, label }: { actions: MenuAction[]; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('mousedown', close);
    };
  }, [open]);
  if (actions.length === 0) return null;
  return (
    <div
      ref={ref}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        ⋯
      </Button>
      {open ? (
        <ul
          id={menuId}
          className="gme-card absolute right-0 z-20 mt-1 flex min-w-48 flex-col py-1 shadow-xl"
        >
          {actions.map((action) => (
            <li key={action.label}>
              <button
                type="button"
                className={cx(
                  'w-full px-3 py-2 text-left text-sm hover:bg-raised',
                  action.danger && 'text-danger',
                )}
                onClick={() => {
                  setOpen(false);
                  action.run();
                }}
              >
                {action.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
