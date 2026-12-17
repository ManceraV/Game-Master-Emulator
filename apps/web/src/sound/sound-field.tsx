/** El interruptor de los sonidos, su volumen y un botón para probarlos: en Ajustes y en la Mesa. */
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, RangeField } from '../components/ui.tsx';
import type { SoundCue } from './cues.ts';
import { sampleSound, soundSupported, updateSound, useSound } from './engine.ts';

/** Un puñado de dados y, al pararse, un éxito. */
const SAMPLE: readonly (readonly [after: number, cue: SoundCue])[] = [
  [0, { kind: 'rattle', dice: 3 }],
  [650, { kind: 'sign', sign: 'success' }],
];

export function SoundField() {
  const { t } = useTranslation();
  const sound = useSound();
  if (!soundSupported()) return <p className="text-sm text-muted">{t('sound.unsupported')}</p>;
  return (
    <div className="flex flex-col gap-3">
      <Checkbox
        label={t('sound.on')}
        hint={t('sound.hint')}
        checked={sound.on}
        onChange={(e) => {
          updateSound({ on: e.target.checked });
        }}
      />
      <RangeField
        label={t('sound.volume')}
        min={0}
        max={1}
        value={sound.volume}
        disabled={!sound.on}
        onChange={(volume) => {
          updateSound({ volume });
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        disabled={!sound.on}
        onClick={() => {
          void sampleSound(SAMPLE);
        }}
      >
        {t('sound.test')}
      </Button>
    </div>
  );
}
