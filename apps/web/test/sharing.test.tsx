import { render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { ActorLine, actorText, AuthorLine, inviteUrl } from '../src/campaign/sharing.tsx';
import { fateEvent } from './fixtures.ts';

describe('mesa compartida: quién hizo cada jugada', () => {
  const t = i18next.t.bind(i18next);

  it('una pregunta dice quién preguntó', () => {
    expect(actorText({ kind: 'fateQuestion', actorType: 'user', actorName: 'Ana' }, t)).toBe(
      'Ana preguntó',
    );
  });

  it('el resto de jugadas, de quién son', () => {
    expect(actorText({ kind: 'dice', actorType: 'user', actorName: 'Beto' }, t)).toBe(
      'Jugada de Beto',
    );
  });

  it('si juega Claude por MCP, se dice en nombre de quién', () => {
    expect(actorText({ kind: 'fateQuestion', actorType: 'mcpClient', actorName: 'Ana' }, t)).toBe(
      'Claude (vía Ana) preguntó',
    );
  });

  it('sin nombre (cuenta borrada), «Alguien»', () => {
    expect(actorText({ kind: 'randomEvent', actorType: 'user', actorName: null }, t)).toBe(
      'Jugada de Alguien',
    );
  });

  it('la línea se pinta sobre la tarjeta', () => {
    render(<ActorLine event={{ ...fateEvent(), actorName: 'Ana' }} />);
    expect(screen.getByText('Ana preguntó')).toBeInTheDocument();
  });

  it('y las notas dicen de quién son', () => {
    render(<AuthorLine name="Beto" />);
    expect(screen.getByText('Nota de Beto')).toBeInTheDocument();
  });

  it('el enlace de invitación apunta a /join en esta misma web', () => {
    expect(inviteUrl('abc', 'https://gme.example')).toBe('https://gme.example/join/abc');
  });
});
