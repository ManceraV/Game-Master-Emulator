import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OracleEvent } from '../src/lib/types.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { WhyPanel } from '../src/table/why-panel.tsx';
import { fateEvent } from './fixtures.ts';

const elementName = () => undefined;

/** Evento `systemRoll` sobre la base de un evento cualquiera del registro. */
function systemRoll(input: object, value: object): OracleEvent {
  return {
    ...fateEvent(),
    kind: 'systemRoll',
    input,
    value,
    trace: [],
    rolls: [],
  } as unknown as OracleEvent;
}

describe('tarjetas de The One Ring', () => {
  it('la Tabla de Respuestas muestra la pregunta y la respuesta', () => {
    const event = systemRoll(
      { action: 'telling', question: '¿Hay luz en la posada?', chance: 'likely' },
      { action: 'telling', chance: 'likely', threshold: 4, face: 7, answer: 'yes', extreme: false },
    );
    render(<EventCard event={event} elementName={elementName} />);
    const card = screen.getByRole('article');
    expect(within(card).getByText('¿Hay luz en la posada?')).toBeInTheDocument();
    expect(within(card).getByText(/Pregunta al destino · Probable/)).toBeInTheDocument();
    expect(within(card).getAllByText('Sí').length).toBeGreaterThan(0);
  });

  it('una acción que esta web no conoce se muestra sin romper la Mesa', () => {
    const event = systemRoll({ action: 'stance', stance: 'forward' }, { action: 'stance' });
    render(<EventCard event={event} elementName={elementName} />);
    expect(screen.getByRole('article')).toBeInTheDocument();
    expect(screen.getAllByText('Tirada del sistema').length).toBeGreaterThan(0);
    render(<WhyPanel event={event} elementName={elementName} />);
  });
});
