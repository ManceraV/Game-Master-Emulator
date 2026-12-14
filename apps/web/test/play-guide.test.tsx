import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PlayGuide, usePlayGuide } from '../src/table/play-guide.tsx';

function Harness() {
  const guide = usePlayGuide();
  return (
    <>
      <button type="button" onClick={guide.show}>
        Reabrir
      </button>
      <PlayGuide open={guide.open} onClose={guide.close} />
    </>
  );
}

describe('guía «Cómo se juega»', () => {
  it('sale la primera vez, se cierra y no vuelve sola', async () => {
    const user = userEvent.setup();
    const first = render(<Harness />);
    const dialog = screen.getByRole('dialog', { name: 'Cómo se juega' });
    expect(dialog).toHaveTextContent('Pregunta al GM');
    expect(dialog).toHaveTextContent('Cierra la escena');
    await user.click(screen.getByRole('button', { name: '¡A jugar!' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Otra visita: ya no se abre sola, pero se puede reabrir.
    first.unmount();
    render(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reabrir' }));
    expect(screen.getByRole('dialog', { name: 'Cómo se juega' })).toBeInTheDocument();
  });
});
