/**
 * Lo que lee Claude como GM en la web (D37): las mismas instrucciones y guías que por el conector
 * MCP, más lo propio de jugar dentro de la app. Va en inglés, como todo lo que lee Claude (lo
 * entiende mejor y narra en el idioma de la mesa).
 *
 * El texto no cambia de un mensaje a otro: así la API lo guarda en caché y cada llamada cuesta
 * menos. Lo que cambia (la escena, las listas, el caos) lo lee Claude con las tools.
 */
import { serverInstructions } from '../mcp/guide.ts';
import type { Toolbox } from './toolbox.ts';

const WEB_RULES = (locale: 'es' | 'en') =>
  [
    '# Playing inside the app',
    'You are the Game Master inside the Game Master Emulator web app, not in a claude.ai chat. The players write to you in a chat panel at the table, and the plain text of your reply appears in that chat for all of them.',
    '- Each player message arrives as "Name: text". Several players may write before you answer: answer them together.',
    '- This session is bound to one campaign and one adventure, given in the first message. Use those ids. list_campaigns, create_campaign and start_adventure are not available here: if the players want another adventure, the campaign owner starts it from the app.',
    '- Tell the story with gm_narrate, so it goes into the adventure log and is read aloud. Keep your chat reply short: what you need from the players, a question or a ruling, not a second copy of the narration.',
    '- The players also play in the app between your turns (they roll, write notes, answer the oracle). When in doubt, read the current state with get_adventure_state or read_events instead of trusting your memory.',
    '- When you need the players to decide or act, ask and end your turn. Never play their characters for them.',
    '- If a tool fails, read the error, fix the input and try once more; if it still fails, tell the players in one line and go on.',
    ...(locale === 'es'
      ? [
          '- Write in Latin American Spanish: use «tú» and «ustedes», never «vosotros». Plain words, no technical terms.',
        ]
      : []),
  ].join('\n');

/** El sistema de reglas de la campaña tiene su guía en `<prefijo>_how_to_play` (p. ej. `tor_…`). */
export const rulesetGuideTool = (ruleset: string): string =>
  `${ruleset.split('-')[0] ?? ruleset}_how_to_play`;

export async function systemPrompt(
  toolbox: Toolbox,
  locale: 'es' | 'en',
  ruleset: string,
): Promise<string> {
  // Las instrucciones del conector, menos la línea que manda a buscar campañas: aquí ya está fijada.
  const instructions = serverInstructions(locale)
    .split('\n')
    .filter((line) => !line.startsWith('Start with list_campaigns'))
    .join('\n');
  const method = await toolbox.read('how_to_gm');
  const rules = ruleset === 'generic' ? null : await toolbox.read(rulesetGuideTool(ruleset));
  return [instructions, WEB_RULES(locale), method, rules].filter(Boolean).join('\n\n');
}

export interface TableInfo {
  campaignId: string;
  campaignTitle: string;
  ruleset: string;
  rpgSystem: string;
  adventureId: string;
  adventureNumber: number;
  adventureTitle: string;
  players: string[];
}

/** La presentación de la partida: va una vez, al principio de la conversación. */
export function tableIntro(info: TableInfo): string {
  return [
    `Campaign "${info.campaignTitle}" (campaignId ${info.campaignId}, ruleset "${info.ruleset}", RPG: ${info.rpgSystem}).`,
    `Adventure #${String(info.adventureNumber)} "${info.adventureTitle}" (adventureId ${info.adventureId}).`,
    `At the table: ${info.players.join(', ')}.`,
    'Read the adventure state before you start, then answer the players.',
  ].join('\n');
}
