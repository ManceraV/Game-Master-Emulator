import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TolkienGlossaryButton } from '../src/tor/tolkien-glossary.tsx';

async function openGlossary() {
  const user = userEvent.setup();
  render(<TolkienGlossaryButton />);
  await user.click(screen.getByRole('button', { name: /Glosario/ }));
  const dialog = screen.getByRole('dialog', { name: 'Glosario de la Tierra Media' });
  return { user, dialog };
}

describe('glosario de la Tierra Media', () => {
  it('abre un panel con el buscador enfocado y todas las entradas', async () => {
    const { dialog } = await openGlossary();
    const search = within(dialog).getByRole('searchbox', { name: /Buscar/ });
    expect(search).toHaveFocus();
    expect(within(dialog).getByText(/\d+ entradas/)).toBeInTheDocument();
  });

  it('busca en inglés y muestra el nombre en español con el original', async () => {
    const { user, dialog } = await openGlossary();
    await user.type(within(dialog).getByRole('searchbox'), 'shire');
    const first = within(dialog).getAllByRole('listitem')[0];
    expect(first).toHaveTextContent('La Comarca');
    expect(first).toHaveTextContent('en inglés: The Shire');
  });

  it('despliega una entrada, enlaza a Tolkien Gateway y navega a un relacionado', async () => {
    const { user, dialog } = await openGlossary();
    await user.type(within(dialog).getByRole('searchbox'), 'Bree');
    const toggle = within(dialog).getByRole('button', { name: /^Bree/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const link = within(dialog).getByRole('link', { name: /Tolkien Gateway/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    await user.click(within(dialog).getByRole('button', { name: 'El Poney Pisador' }));
    expect(within(dialog).getByRole('searchbox')).toHaveValue('El Poney Pisador');
    const target = within(dialog).getByRole('button', { name: /^El Poney Pisador/ });
    expect(target).toHaveAttribute('aria-expanded', 'true');
    expect(target).toHaveFocus();
  });

  it('filtra por categoría y avisa cuando no hay resultados', async () => {
    const { user, dialog } = await openGlossary();
    await user.click(within(dialog).getByRole('button', { name: 'Criaturas y enemigos' }));
    expect(within(dialog).getByRole('button', { name: 'Criaturas y enemigos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(dialog).getByText('Orcos')).toBeInTheDocument();
    expect(within(dialog).queryByText('La Comarca')).not.toBeInTheDocument();

    await user.type(within(dialog).getByRole('searchbox'), 'zzzz');
    expect(within(dialog).getByText(/Nada con «zzzz»/)).toBeInTheDocument();
  });
});
