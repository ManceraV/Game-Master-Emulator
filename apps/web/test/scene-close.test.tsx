import { presetSettings } from '@gme/engine';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EndSceneBody, OracleEvent } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import { buildEndSceneBody, previewChaos, SceneClosePanel } from '../src/table/scene-close.tsx';
import { fateEvent, makeState, THREAD_A, THREAD_B } from './fixtures.ts';

type ListRollEvent = Extract<OracleEvent, { kind: 'listRoll' }>;

const listRoll = (elementId: string, seq: number): ListRollEvent => ({
  ...fateEvent({ seq, id: `00000000-0000-4000-8000-00000000000${String(seq)}` }),
  kind: 'listRoll',
  input: { list: 'threads' },
  value: { kind: 'element', elementId, line: seq },
});

function renderPanel(state = makeState()) {
  const onSubmit = vi.fn<(body: EndSceneBody) => void>();
  const events = [listRoll(THREAD_A, 1), listRoll(THREAD_B, 2)];
  render(
    <SceneClosePanel
      state={state}
      events={events}
      elementName={elementNameLookup(state)}
      onSubmit={onSubmit}
      pending={false}
    />,
  );
  return { onSubmit, user: userEvent.setup() };
}

describe('cierre de escena', () => {
  it('envía el resumen, los cambios de listas y el control', async () => {
    const { onSubmit, user } = renderPanel();

    const threadA = screen.getByRole('radiogroup', { name: 'Cambio para Encontrar al traidor' });
    await user.click(within(threadA).getByRole('radio', { name: 'Fue importante' }));

    // B ya tiene 3 entradas: no se puede reforzar.
    const threadB = screen.getByRole('radiogroup', { name: 'Cambio para Salir de la ciudad' });
    expect(within(threadB).getByRole('radio', { name: 'Ya tiene 3 entradas' })).toBeDisabled();
    await user.click(within(threadB).getByRole('radio', { name: 'Ya no es relevante' }));

    await user.type(screen.getByRole('textbox', { name: 'Nuevo hilo' }), 'Huir del dragón');
    const summary = screen.getByRole('textbox', { name: /Resumen para el diario/ });
    await user.clear(summary);
    await user.type(summary, '  Llegamos a la torre.  ');

    // Sin responder al control no se cierra.
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Indica si tu PJ tuvo el control.');
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('radio', { name: 'No, las cosas se le fueron de las manos' }),
    );
    expect(screen.getByText('El Caos pasará de 5 a 6.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      summary: 'Llegamos a la torre.',
      listUpdates: [
        { op: 'reinforce', list: 'threads', elementId: THREAD_A },
        { op: 'remove', list: 'threads', elementId: THREAD_B },
        { op: 'create', list: 'threads', name: 'Huir del dragón' },
      ],
      pcInControl: false,
    });
  });

  it('en modo aleatorio no exige la respuesta de control', async () => {
    const state = makeState({
      ruleSettings: { ...presetSettings('classic'), chaosAdjustment: 'random' },
    });
    const { onSubmit, user } = renderPanel(state);
    expect(screen.getByText(/En modo aleatorio/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).not.toHaveProperty('pcInControl');
  });
});

describe('buildEndSceneBody', () => {
  it('ignora "sin cambios" y no refuerza por encima de 3 entradas', () => {
    const body = buildEndSceneBody(makeState(), {
      summary: '',
      choices: { [THREAD_A]: 'none', [THREAD_B]: 'important' },
      newThreads: '',
      newCharacters: ' Lía \n\n',
      pcInControl: true,
    });
    expect(body).toEqual({
      summary: '',
      listUpdates: [{ op: 'create', list: 'characters', name: 'Lía' }],
      pcInControl: true,
    });
  });
});

describe('previewChaos', () => {
  it('sube sin control, baja con control y respeta el rango', () => {
    expect(previewChaos(5, 'standard', false)).toBe(6);
    expect(previewChaos(5, 'standard', true)).toBe(4);
    expect(previewChaos(9, 'standard', false)).toBe(9);
    expect(previewChaos(5, 'standard', null)).toBeNull();
    expect(previewChaos(5, 'random', true)).toBeNull();
  });
});
