import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from '../src/components/ui.tsx';

describe('Dialog', () => {
  it('Escape lo cierra aunque el foco haya caído al body', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Viaje">
        <button type="button">Tirar</button>
      </Dialog>,
    );
    // Como cuando el botón pulsado se desactiva mientras espera.
    const roll = screen.getByRole('button', { name: 'Tirar' });
    roll.focus();
    roll.blur();
    expect(document.activeElement).toBe(document.body);
    await userEvent.setup().keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });

  it('con dos diálogos abiertos, solo se cierra el de encima', async () => {
    const below = vi.fn();
    const above = vi.fn();
    render(
      <>
        <Dialog open onClose={below} title="Debajo">
          <p>Uno</p>
        </Dialog>
        <Dialog open onClose={above} title="Encima">
          <p>Dos</p>
        </Dialog>
      </>,
    );
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.setup().keyboard('{Escape}');
    expect(above).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });
});
