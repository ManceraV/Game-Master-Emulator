import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../src/components/theme-toggle.tsx';
import {
  getTheme,
  initialTheme,
  resetThemeForTests,
  setTheme,
  THEME_KEY,
} from '../src/lib/theme.ts';

const systemPrefers = (light: boolean) => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: light && query === '(prefers-color-scheme: light)' })),
  );
};

beforeEach(() => {
  systemPrefers(false);
  resetThemeForTests();
  delete document.documentElement.dataset['theme'];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tema', () => {
  it('por defecto es oscuro', () => {
    expect(initialTheme()).toBe('dark');
  });

  it('respeta la preferencia del sistema si no hay tema guardado', () => {
    systemPrefers(true);
    expect(initialTheme()).toBe('light');
  });

  it('guarda el tema elegido y lo recupera al recargar', () => {
    setTheme('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    resetThemeForTests();
    expect(getTheme()).toBe('light');
  });

  it('el botón alterna y persiste el tema', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    const button = screen.getByRole('button', { name: 'Cambiar tema: Tema claro' });

    await user.click(button);
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(screen.getByRole('button', { name: 'Cambiar tema: Tema oscuro' })).toBeInTheDocument();

    await user.click(button);
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });
});
