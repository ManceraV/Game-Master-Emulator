/**
 * Cuando el GM elige algo de tus listas (foco de un evento aleatorio, tirada en una lista), la
 * tarjeta lo cita: «El GM eligió a Grima de tu lista de Personajes». Si la lista estaba vacía, lo
 * dice y sugiere llenarla, porque de ahí salen los eventos.
 */
import { Trans } from 'react-i18next';
import type { ListKind, OracleEvent } from '../lib/types.ts';
import type { ElementName } from './event-helpers.ts';

type ListPick = Extract<OracleEvent, { kind: 'listRoll' }>['value'];

export function ListCitation({
  list,
  pick,
  elementName,
}: {
  list: ListKind;
  pick: ListPick;
  elementName: ElementName;
}) {
  if (pick.kind === 'element') {
    const name = elementName(pick.elementId);
    if (!name) return null;
    return (
      <p className="text-sm">
        <Trans
          i18nKey={`table.cite.picked.${list}`}
          values={{ name }}
          components={{ b: <strong className="font-semibold text-accent" /> }}
        />
      </p>
    );
  }
  if (pick.kind === 'emptyList') {
    return (
      <p className="text-sm text-muted">
        <Trans i18nKey={`table.cite.empty.${list}`} components={{ b: <strong /> }} />
      </p>
    );
  }
  return (
    <p className="text-sm text-muted">
      <Trans i18nKey={`table.cite.choose.${list}`} components={{ b: <strong /> }} />
    </p>
  );
}
