import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '../src/table/event-card.tsx';
import { fateEvent } from './fixtures.ts';

const elementName = () => undefined;

describe('tarjeta de Pregunta al Destino', () => {
  it('muestra la pregunta, la respuesta y la tirada', () => {
    render(<EventCard event={fateEvent()} elementName={elementName} />);
    const card = screen.getByRole('article');
    expect(within(card).getByText('¿Está abierta la puerta?')).toBeInTheDocument();
    expect(within(card).getByText('Sí')).toBeInTheDocument();
    expect(within(card).getAllByText(/d100 = 23/).length).toBeGreaterThan(0);
    expect(within(card).getByText('#7')).toBeInTheDocument();
    expect(card).not.toHaveAttribute('data-retconned');
    // Dados del servidor: sin la marca de dados físicos.
    expect(within(card).queryByText('Dados físicos')).not.toBeInTheDocument();
  });

  it('un Sí excepcional se dice como lo diría un GM y se explica', () => {
    const event = fateEvent();
    event.value = { ...event.value, answer: 'exceptionalYes', rawAnswer: 'exceptionalYes' };
    render(<EventCard event={event} elementName={elementName} />);
    expect(screen.getByText('Sí, y además…')).toBeInTheDocument();
    expect(screen.getByText(/con más fuerza/)).toBeInTheDocument();
  });

  it('las tiradas quedan plegadas en «Ver tiradas»', async () => {
    const user = userEvent.setup();
    render(<EventCard event={fateEvent()} elementName={elementName} />);
    const details = screen.getByText('Ver tiradas').closest('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
    await user.click(screen.getByText('Ver tiradas'));
    expect(details).toHaveAttribute('open');
    expect(within(details as HTMLElement).getAllByText(/23/).length).toBeGreaterThan(0);
  });

  it('el método de comprobación muestra los 2d10', () => {
    const event = fateEvent();
    event.value = {
      ...event.value,
      answer: 'no',
      rawAnswer: 'no',
      method: 'check',
      chart: null,
      check: { dice: [3, 4], modifier: -1, total: 6 },
    };
    render(<EventCard event={event} elementName={elementName} />);
    expect(screen.getByText('No')).toBeInTheDocument();
    // El texto del contenido puede repetir la tirada; basta con que aparezca.
    expect(screen.getAllByText(/2d10 = 3 \+ 4/).length).toBeGreaterThan(0);
  });

  it('marca las tiradas con dados físicos', () => {
    render(<EventCard event={fateEvent({ rollSource: 'manual' })} elementName={elementName} />);
    expect(screen.getByText('Dados físicos')).toBeInTheDocument();
  });

  it('una tarjeta anulada queda tachada con el motivo y sin la acción de retcon', async () => {
    const user = userEvent.setup();
    const onRetcon = vi.fn();
    const onAddToJournal = vi.fn();
    const event = fateEvent({
      retconnedBy: {
        eventId: '77777777-7777-4777-8777-777777777777',
        reason: 'Me equivoqué de odds',
      },
    });
    render(
      <EventCard
        event={event}
        elementName={elementName}
        onRetcon={onRetcon}
        onAddToJournal={onAddToJournal}
      />,
    );
    const card = screen.getByRole('article');
    expect(card).toHaveAttribute('data-retconned', 'true');
    expect(screen.getByText('Anulado: Me equivoqué de odds')).toBeInTheDocument();
    expect(screen.getByText('¿Está abierta la puerta?').closest('.line-through')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Acciones de la tarjeta' }));
    expect(screen.getByRole('button', { name: 'Añadir al diario' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retcon' })).not.toBeInTheDocument();
  });

  it('las acciones llaman a sus manejadores', async () => {
    const user = userEvent.setup();
    const onWhy = vi.fn();
    const onRetcon = vi.fn();
    const event = fateEvent();
    render(<EventCard event={event} elementName={elementName} onWhy={onWhy} onRetcon={onRetcon} />);
    await user.click(screen.getByRole('button', { name: '¿Por qué?' }));
    expect(onWhy).toHaveBeenCalledWith(event);
    await user.click(screen.getByRole('button', { name: 'Acciones de la tarjeta' }));
    await user.click(screen.getByRole('button', { name: 'Retcon' }));
    expect(onRetcon).toHaveBeenCalledWith(event);
  });
});
