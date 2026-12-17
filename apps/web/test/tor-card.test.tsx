import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { OracleEvent, SystemRollEventT } from '../src/lib/types.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { WhyPanel } from '../src/table/why-panel.tsx';
import { CAMPAIGN_ID, fateEvent } from './fixtures.ts';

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

  describe('tirada de habilidad: qué hacer con el resultado', () => {
    const HERO = '77777777-7777-4777-8777-777777777777';

    function skillRoll(
      result: { success: boolean; icons: number; kept: number | 'eye' | 'rune' },
      input: object = {},
    ): OracleEvent {
      return systemRoll(
        {
          action: 'roll',
          heroId: HERO,
          kind: 'skill',
          skill: 'stealth',
          intent: 'Cruzar el patio sin que nos oigan',
          magical: false,
          ...input,
        },
        {
          action: 'roll',
          heroId: HERO,
          heroName: 'Bain',
          kind: 'skill',
          feat: { mode: 'normal', rolled: [result.kept], kept: result.kept },
          dice: 2,
          successDice: [6, 6],
          counted: [6, 6],
          icons: result.icons,
          total: 20,
          tn: 14,
          success: result.success,
          automatic: result.kept === 'rune' ? 'rune' : null,
          degree: result.success
            ? result.icons === 0
              ? 'success'
              : result.icons === 1
                ? 'great'
                : 'extraordinary'
            : null,
          hopeSpent: 0,
          favoured: 'normal',
          weary: false,
          miserable: false,
          shadowGained: null,
          virtues: [],
          virtueShadow: 0,
          eye: null,
        },
      );
    }

    /** La Mesa ya tiene cargada la Compañía del héroe (con o sin tablas de Fortuna). */
    function withCompany(children: ReactNode, useFortuneTables = true) {
      const client = new QueryClient();
      client.setQueryData(['torCompany', CAMPAIGN_ID], {
        campaignId: CAMPAIGN_ID,
        useFortuneTables,
        heroes: [{ id: HERO, name: 'Bain' }],
      });
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    }

    it('con iconos, la tarjeta ofrece una ventaja por icono', () => {
      render(
        withCompany(
          <EventCard
            event={skillRoll({ success: true, icons: 2, kept: 8 })}
            elementName={elementName}
          />,
        ),
      );
      const card = screen.getByRole('article');
      expect(within(card).getByText('Elige 2 ventajas:')).toBeInTheDocument();
      expect(within(card).getByText('Sin que lo noten')).toBeInTheDocument();
      expect(within(card).getByText('Más rápido')).toBeInTheDocument();
      // Con un solo héroe en la Compañía no hay compañero al que cubrir.
      expect(within(card).queryByText('Cubrir a un compañero')).toBeNull();
      expect(within(card).queryByRole('button', { name: 'Intentarlo de otra forma' })).toBeNull();
    });

    it('la runa avisa de la tarjeta de Fortuna que viene detrás', () => {
      const event = skillRoll({ success: true, icons: 0, kept: 'rune' });
      const { unmount } = render(
        withCompany(<EventCard event={event} elementName={elementName} />),
      );
      expect(screen.getByText(/la tarjeta siguiente trae un giro a favor/)).toBeInTheDocument();
      unmount();
      // Sin tablas de Fortuna en la Compañía, no hay tarjeta que esperar.
      render(withCompany(<EventCard event={event} elementName={elementName} />, false));
      expect(screen.queryByText(/la tarjeta siguiente/)).toBeNull();
    });

    it('un fallo explica el riesgo y deja intentarlo de otra forma', async () => {
      const onTorRetry = vi.fn<(event: SystemRollEventT) => void>();
      const event = skillRoll({ success: false, icons: 0, kept: 'eye' }, { risk: 'hazardous' });
      render(
        withCompany(<EventCard event={event} elementName={elementName} onTorRetry={onTorRetry} />),
      );
      const card = screen.getByRole('article');
      expect(within(card).getByText(/surge un problema nuevo/)).toBeInTheDocument();
      expect(
        within(card).getByText(/la tarjeta siguiente trae un giro en contra/),
      ).toBeInTheDocument();
      await userEvent.click(within(card).getByRole('button', { name: 'Intentarlo de otra forma' }));
      expect(onTorRetry).toHaveBeenCalledWith(event);
    });

    it('«¿Por qué?» dice qué hacer ahora', () => {
      const event = skillRoll({ success: false, icons: 0, kept: 4 });
      render(withCompany(<WhyPanel event={event} elementName={elementName} />));
      expect(
        screen.getByText(/Elige entre fallar sin más o lograrlo con un contratiempo/),
      ).toBeInTheDocument();
    });

    it('la Fortuna automática dice de dónde viene', () => {
      const event = systemRoll(
        { action: 'fortune', table: 'fortune', heroId: HERO, automatic: true },
        { action: 'fortune', table: 'fortune', face: 3, entry: 3, heroId: HERO, eye: null },
      );
      render(<EventCard event={event} elementName={elementName} />);
      expect(screen.getByText('Por la runa de la tirada anterior.')).toBeInTheDocument();
    });
  });
});
