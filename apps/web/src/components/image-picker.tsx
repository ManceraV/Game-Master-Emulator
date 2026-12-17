/** Botón para elegir una imagen del equipo (D29): la reduce y la entrega como `data:`. */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readImageFile } from '../lib/image-file.ts';
import { useToast } from './toast.tsx';
import { Button } from './ui.tsx';

export function ImagePicker({
  label,
  maxSide,
  disabled = false,
  onPick,
}: {
  label: string;
  /** Píxeles del lado mayor con los que se queda. */
  maxSide: number;
  disabled?: boolean;
  onPick: (dataUrl: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const read = (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    readImageFile(file, maxSide)
      .then(onPick, () => {
        toast.notify(t('portraits.unreadable'));
      })
      .finally(() => {
        setReading(false);
      });
  };

  return (
    <>
      <Button
        disabled={disabled || reading}
        onClick={() => {
          input.current?.click();
        }}
      >
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={label}
        onChange={(e) => {
          read(e.target.files?.[0]);
          // Elegir otra vez el mismo archivo también cuenta.
          e.target.value = '';
        }}
      />
    </>
  );
}
