/**
 * Lo que se ve de la voz del GM (D15): el botón y el panel «Voz del GM» de la cabecera, el aviso de
 * narración nueva cuando el navegador pide un clic, y el cuerpo de la tarjeta de cada narración.
 */
import { plainNarration } from '@gme/content';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, cx, Dialog, SelectField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import type { NarrationEventT } from '../../lib/types.ts';
import { CastSection } from './cast-ui.tsx';
import { voicesFor } from './engines.ts';
import { useGmVoice } from './gm-voice.tsx';

/** Botón de la cabecera: abre el panel. Marcado si esta pantalla narra. */
export function VoiceButton() {
  const { t } = useTranslation();
  const voice = useGmVoice();
  const [open, setOpen] = useState(false);
  if (!voice) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="whitespace-nowrap"
        aria-label={t('voice.title')}
        title={t('voice.title')}
        onClick={() => {
          setOpen(true);
        }}
      >
        <span aria-hidden="true">{voice.settings.enabled ? '🔊' : '🔈'}</span>
        <span aria-hidden="true" className="max-md:hidden">
          {t('voice.button')}
        </span>
      </Button>
      <VoiceDialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

/** Las voces del navegador llegan tarde en Chrome (`voiceschanged`). */
function useBrowserVoices(supported: boolean): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    supported ? window.speechSynthesis.getVoices() : [],
  );
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => {
      setVoices(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', load);
    return () => {
      synth.removeEventListener('voiceschanged', load);
    };
  }, [supported]);
  return voices;
}

function VoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const voice = useGmVoice();
  const voices = useBrowserVoices(voice?.browserSupported ?? false);
  if (!voice) return null;
  const { settings, update, server } = voice;
  const ours = voicesFor(voices, locale);
  const serverLine = !server?.provider
    ? t('voice.serverOff')
    : server.available
      ? t('voice.serverOn', {
          model: server.model ?? '',
          used: server.creditsUsed.toLocaleString(locale),
          limit: server.creditsLimit.toLocaleString(locale),
        })
      : t('voice.serverSpent');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('voice.title')}
      footer={
        <>
          {voice.speaking ? (
            <Button variant="ghost" onClick={voice.stop}>
              {t('voice.stop')}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => {
              voice.sample(t('voice.sample'));
            }}
          >
            {t('voice.test')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">{t('voice.explain')}</p>
        <Checkbox
          label={t('voice.enabled')}
          hint={t('voice.enabledHint')}
          checked={settings.enabled}
          onChange={(e) => {
            update({ enabled: e.target.checked });
          }}
        />
        <section className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
          <h3 className="text-sm font-semibold">{t('voice.serverTitle')}</h3>
          <p className="text-sm">{serverLine}</p>
          {server?.provider ? (
            <Checkbox
              label={t('voice.server')}
              hint={t('voice.serverHint')}
              checked={settings.server}
              onChange={(e) => {
                update({ server: e.target.checked });
              }}
            />
          ) : null}
        </section>
        <section className="flex flex-col gap-3 rounded-lg border border-line px-3 py-2">
          <h3 className="text-sm font-semibold">{t('voice.browserTitle')}</h3>
          {!voice.browserSupported ? (
            <p className="text-sm text-no">{t('voice.unsupported')}</p>
          ) : ours.length === 0 ? (
            <p className="text-sm text-muted">{t('voice.noVoices')}</p>
          ) : (
            <SelectField
              label={t('voice.browserVoice')}
              hint={t('voice.browserHint')}
              value={settings.voiceURI ?? ''}
              onChange={(e) => {
                update({ voiceURI: e.target.value || null });
              }}
            >
              <option value="">{t('voice.bestVoice', { name: ours[0]?.name ?? '' })}</option>
              {ours.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </SelectField>
          )}
          <Range
            label={t('voice.rate')}
            min={0.6}
            max={1.4}
            value={settings.rate}
            onChange={(rate) => {
              update({ rate });
            }}
          />
        </section>
        <Range
          label={t('voice.volume')}
          min={0}
          max={1}
          value={settings.volume}
          onChange={(volume) => {
            update({ volume });
          }}
        />
        <CastSection campaignId={voice.campaignId} />
      </div>
    </Dialog>
  );
}

function Range({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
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
        className="accent-[var(--gme-accent)]"
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </label>
  );
}

/** Narraciones nuevas que esperan un clic: el navegador no deja hablar sin un gesto antes. */
export function VoiceBanner() {
  const { t } = useTranslation();
  const voice = useGmVoice();
  if (!voice || voice.waiting === 0) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 border-b border-accent bg-accent/10 px-4 py-2 text-sm"
    >
      <span>{t('voice.waiting', { count: voice.waiting })}</span>
      <Button size="sm" variant="primary" onClick={voice.resume}>
        {t('voice.listen')}
      </Button>
    </div>
  );
}

/** El cuerpo de la tarjeta de una narración: el texto sin marcas y sus botones. */
export function NarrationBody({ event }: { event: NarrationEventT }) {
  const { t } = useTranslation();
  const voice = useGmVoice();
  const speaking = voice?.speaking === event.id;
  const text = event.value.plain || plainNarration(event.input.text);
  return (
    <>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">
        <span aria-hidden="true">🎙 </span>
        {t('table.cards.narration')}
      </p>
      <div className={cx('flex flex-col gap-2 font-display text-lg leading-relaxed')}>
        {text.split(/\n{2,}/).map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>
      {voice ? (
        <div className="flex gap-2">
          {speaking ? (
            <Button size="sm" variant="ghost" onClick={voice.stop}>
              <span aria-hidden="true">■ </span>
              {t('voice.stop')}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                voice.play(event);
              }}
            >
              <span aria-hidden="true">▶ </span>
              {t('voice.listen')}
            </Button>
          )}
        </div>
      ) : null}
    </>
  );
}
