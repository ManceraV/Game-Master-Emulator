import { label } from '@gme/content';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, cx, TextArea } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import type {
  AdventureState,
  FirstSceneStrategy,
  MeaningTables,
  Scene,
  StartFirstSceneBody,
} from '../lib/types.ts';
import { useSceneLists } from './list-sets-ui.tsx';

const STRATEGIES: readonly FirstSceneStrategy[] = ['idea', 'randomEvent', 'meaning', 'fourW'];

/** Fase `needsFirstScene`: elegir cómo empieza la aventura. */
export function FirstScenePanel({
  onStart,
  pending,
  tables,
  prepared = false,
  idea: bookIdea = '',
}: {
  onStart: (body: StartFirstSceneBody) => void;
  pending: boolean;
  tables: MeaningTables | undefined;
  /** Aventura preparada: el libro ya dice cómo empieza. */
  prepared?: boolean;
  /** Aventura de la biblioteca (D35): su primera escena, ya escrita como idea. */
  idea?: string;
}) {
  const { t } = useTranslation();
  const [strategy, setStrategy] = useState<FirstSceneStrategy>(prepared ? 'idea' : 'randomEvent');
  const [idea, setIdea] = useState(bookIdea);
  const [selected, setSelected] = useState<string[]>([]);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const body: StartFirstSceneBody = { strategy };
    if (strategy === 'idea' && idea.trim()) body.idea = idea.trim();
    if (strategy === 'meaning' && selected.length > 0) body.meaningTableIds = selected;
    onStart(body);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold">{t('table.firstScene.title')}</h2>
        <p className="text-sm text-muted">
          {prepared ? t('prepared.firstSceneIntro') : t('table.firstScene.intro')}
        </p>
      </div>
      <div
        role="radiogroup"
        aria-label={t('table.firstScene.title')}
        className="grid gap-2 sm:grid-cols-4"
      >
        {STRATEGIES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={strategy === s}
            onClick={() => {
              setStrategy(s);
            }}
            className={cx(
              'gme-card flex flex-col items-start gap-1 px-3 py-2 text-left hover:border-accent',
              strategy === s && 'border-accent bg-raised',
            )}
          >
            <span className="font-semibold">{t(`onboarding.firstScene.strategies.${s}.name`)}</span>
            <span className="text-xs text-muted">
              {t(`onboarding.firstScene.strategies.${s}.description`)}
            </span>
          </button>
        ))}
      </div>
      {strategy === 'idea' ? (
        <TextArea
          label={t('onboarding.firstScene.idea')}
          placeholder={t('onboarding.firstScene.ideaPlaceholder')}
          value={idea}
          maxLength={2000}
          onChange={(e) => {
            setIdea(e.target.value);
          }}
        />
      ) : null}
      {strategy === 'meaning' && tables ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t('onboarding.firstScene.tables')}</legend>
          <div className="grid max-h-40 gap-1 overflow-y-auto sm:grid-cols-2">
            {tables.tables.map((table) => (
              <Checkbox
                key={table.id}
                label={table.name}
                checked={selected.includes(table.id)}
                onChange={() => {
                  setSelected((list) =>
                    list.includes(table.id)
                      ? list.filter((x) => x !== table.id)
                      : [...list, table.id].slice(0, 4),
                  );
                }}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
      <Button type="submit" variant="primary" size="lg" className="self-end" disabled={pending}>
        {t('table.firstScene.start')}
      </Button>
    </form>
  );
}

/** Fase `betweenScenes`: proponer la siguiente escena y probarla contra el Caos. */
export function NextScenePanel({
  onStart,
  pending,
  prepared = false,
  state,
}: {
  /** `useLists`: las listas que cambian para esta escena (p. 169). */
  onStart: (expectedScene: string, useLists: string[]) => Promise<unknown>;
  pending: boolean;
  /** Aventura preparada: la escena no se altera ni se interrumpe (p. 162). */
  prepared?: boolean;
  /** Con varias listas, deja elegir las de la escena. */
  state?: AdventureState;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const sceneLists = useSceneLists(state);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    void onStart(text.trim(), sceneLists.useLists).then(
      () => {
        setText('');
        sceneLists.reset();
      },
      () => undefined,
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextArea
        label={t('table.nextScene.title')}
        hint={prepared ? t('prepared.nextSceneHint') : t('table.nextScene.hint')}
        placeholder={
          prepared ? t('prepared.nextScenePlaceholder') : t('table.nextScene.placeholder')
        }
        value={text}
        maxLength={2000}
        required
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      {sceneLists.field}
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || !text.trim()}
      >
        {t('table.nextScene.submit')}
      </Button>
    </form>
  );
}

/** Estado de la escena abierta, con la tabla de ajustes si se alteró. */
export function SceneBanner({
  scene,
  onAdjust,
  pending,
}: {
  scene: Scene;
  onAdjust: () => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm',
        scene.type === 'interrupt'
          ? 'border-event'
          : scene.type === 'altered'
            ? 'border-accent'
            : 'border-line',
      )}
    >
      <span className="font-semibold">
        {t('table.scene', { number: scene.number })} · {label('sceneType', scene.type, locale)}
      </span>
      <span
        className={cx(
          'text-muted',
          // En el móvil, solo el estado que pide hacer algo: el resto ocupa sitio sin aportar.
          (scene.type === 'first' || scene.type === 'expected') && 'max-sm:hidden',
        )}
      >
        {t(`table.sceneStatus.${scene.type}`)}
      </span>
      {scene.type === 'altered' ? (
        <Button size="sm" className="ml-auto" disabled={pending} onClick={onAdjust}>
          {t('table.sceneStatus.adjustmentTable')}
        </Button>
      ) : null}
    </div>
  );
}
