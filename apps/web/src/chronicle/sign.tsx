/** La señal de un momento clave, dibujada en pequeño para el margen. La runa es la de los dados. */
import type { Moment } from './book.ts';

const PATHS: Readonly<Record<Moment['sign'], string>> = {
  triumph: 'M0-1 .22-.22 1 0 .22.22 0 1-.22.22-1 0-.22-.22Z',
  disaster: 'M-.7-.7.7.7M.7-.7-.7.7',
  rune: 'M0 1V-1M-.62-.28 0-.85.62-.28M-.45.35H.45',
  eye: 'M-1 0Q0-1.1 1 0 0 1.1-1 0ZM0-.5Q.28 0 0 .5-.28 0 0-.5Z',
  fallen: 'M0-1V.55M-.4-.5H.4M-.75 1Q0 .45.75 1',
};

export function SignMark({ sign }: { sign: Moment['sign'] }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-1.25 -1.25 2.5 2.5"
      className="size-3.5 shrink-0"
      fill={sign === 'triumph' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={0.22}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[sign]} />
    </svg>
  );
}
