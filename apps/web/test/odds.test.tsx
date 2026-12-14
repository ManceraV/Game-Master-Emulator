import { presetSettings, ODDS } from '@gme/engine';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { oddsFromDigit, QuestionBar } from '../src/table/question-bar.tsx';

const settings = presetSettings('classic');

function setup() {
  const onAsk = vi.fn(() => Promise.resolve());
  const user = userEvent.setup();
  render(<QuestionBar chaosFactor={5} settings={settings} onAsk={onAsk} />);
  const radios = screen.getAllByRole('radio');
  const checkedIndex = () => radios.findIndex((r) => r.getAttribute('aria-checked') === 'true');
  return { onAsk, user, radios, checkedIndex };
}

describe('selector de probabilidad', () => {
  it('ofrece las 9 probabilidades con 50/50 por defecto', () => {
    const { radios, checkedIndex } = setup();
    expect(radios).toHaveLength(9);
    expect(checkedIndex()).toBe(ODDS.indexOf('fiftyFifty'));
    // Solo la opción elegida entra en el orden de tabulación.
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
  });

  it('las teclas 1–9 eligen la probabilidad', async () => {
    const { user, radios, checkedIndex } = setup();
    radios[4]?.focus();
    await user.keyboard('7');
    expect(checkedIndex()).toBe(6);
    expect(radios[6]).toHaveFocus();
    await user.keyboard('1');
    expect(checkedIndex()).toBe(0);
  });

  it('las flechas se mueven y se detienen en los extremos', async () => {
    const { user, radios, checkedIndex } = setup();
    radios[4]?.focus();
    await user.keyboard('{ArrowRight}');
    expect(checkedIndex()).toBe(5);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(checkedIndex()).toBe(3);
    await user.keyboard('{End}{ArrowRight}');
    expect(checkedIndex()).toBe(8);
    await user.keyboard('{Home}{ArrowLeft}');
    expect(checkedIndex()).toBe(0);
  });

  it('las teclas numéricas funcionan fuera de los campos de texto', async () => {
    const { user, checkedIndex } = setup();
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard('3');
    expect(checkedIndex()).toBe(2);
  });

  it('escribir números en la pregunta no cambia la probabilidad', async () => {
    const { user, checkedIndex } = setup();
    await user.type(screen.getByRole('textbox'), '¿Hay 3 guardias?');
    expect(checkedIndex()).toBe(ODDS.indexOf('fiftyFifty'));
  });

  it('Intro en la pregunta envía la probabilidad elegida', async () => {
    const { user, radios, onAsk } = setup();
    radios[4]?.focus();
    await user.keyboard('7{ArrowRight}');
    await user.type(screen.getByRole('textbox'), '¿Está abierta la puerta?{Enter}');
    expect(onAsk).toHaveBeenCalledWith({ question: '¿Está abierta la puerta?', odds: ODDS[7] });
  });

  it('Intro sobre el selector también envía', async () => {
    const { user, radios, onAsk } = setup();
    await user.type(screen.getByRole('textbox'), '¿Llueve?');
    radios[4]?.focus();
    await user.keyboard('2{Enter}');
    expect(onAsk).toHaveBeenCalledWith({ question: '¿Llueve?', odds: ODDS[1] });
  });

  it('no envía una pregunta vacía', async () => {
    const { user, onAsk } = setup();
    await user.type(screen.getByRole('textbox'), '   {Enter}');
    expect(onAsk).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('envía las tiradas manuales y la regla de rol', async () => {
    const { user, onAsk } = setup();
    // Las opciones avanzadas están plegadas: primero se abren.
    await user.click(screen.getByText('Opciones'));
    await user.click(screen.getByRole('checkbox', { name: 'Es una regla de mi juego' }));
    await user.click(screen.getByRole('checkbox', { name: 'Tiro mis propios dados' }));
    expect(screen.getByText('Opciones (2 activas)')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Lo que sacaste en el d100' }), '42');
    await user.type(screen.getAllByRole('textbox')[0] as HTMLElement, '¿Acierto?{Enter}');
    expect(onAsk).toHaveBeenCalledWith({
      question: '¿Acierto?',
      odds: 'fiftyFifty',
      asRpgRule: true,
      manualRolls: [42],
    });
  });

  it('oddsFromDigit', () => {
    expect(oddsFromDigit('1')).toBe(ODDS[0]);
    expect(oddsFromDigit('9')).toBe(ODDS[8]);
    expect(oddsFromDigit('0')).toBeNull();
    expect(oddsFromDigit('a')).toBeNull();
  });
});
