import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { confirmsTitle, DeleteCampaignDialog } from '../src/campaign/campaign-actions.tsx';
import { ToastProvider } from '../src/components/toast.tsx';

describe('eliminar una campaña', () => {
  it('el título confirma aunque cambien mayúsculas o espacios', () => {
    expect(confirmsTitle('Prueba', 'Prueba')).toBe(true);
    expect(confirmsTitle('  prueba ', 'Prueba')).toBe(true);
    expect(confirmsTitle('test  one ring', 'Test One Ring')).toBe(true);
    expect(confirmsTitle('Prueb', 'Prueba')).toBe(false);
    expect(confirmsTitle('   ', 'Prueba')).toBe(false);
  });

  it('explica por qué el botón está desactivado y se activa al escribir el título', async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <DeleteCampaignDialog
            campaign={{ id: 'c1', title: 'Prueba', archivedAt: null }}
            open
            onClose={() => undefined}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Eliminar' });
    expect(button).toBeDisabled();
    expect(screen.getByText(/El botón se activa al escribir el título/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /Escribe «Prueba»/ }), 'prueba');
    expect(button).toBeEnabled();
    expect(screen.getByText('Listo: ya puedes eliminarla.')).toBeInTheDocument();
  });
});
