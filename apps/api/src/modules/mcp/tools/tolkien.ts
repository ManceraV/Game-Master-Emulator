/**
 * Tool MCP del glosario de la Tierra Media (docs/07 §Glosario). Solo lectura y sin base de datos:
 * devuelve las mismas entradas que el panel "Glosario" de la web, para que Claude explique los
 * términos de Tolkien con definiciones coherentes con la app y sin spoilers.
 */
import {
  searchTolkienGlossary,
  TOLKIEN_CATEGORIES,
  TOLKIEN_CATEGORY_NAMES,
  tolkienCategoryCounts,
  tolkienEntry,
  type TolkienEntry,
} from '@gme/content';
import { z } from 'zod';
import { type McpToolModule, ok, READ_ONLY } from './kit.ts';

export const GLOSSARY_TOOL_DESCRIPTION =
  'Middle-earth glossary (peoples, places, figures, creatures, objects, history and The One Ring game terms), spoiler-free as of Third Age 2965, in Spanish or English with the original English name. ' +
  'Players may know nothing about Tolkien: when you narrate a name they may not know (the Shire, Rangers, Barrow-wights…), gloss it in half a sentence inside the narration without breaking immersion ' +
  '("…the Rangers, grim wanderers who guard these lands in secret…"). Call this tool to get definitions consistent with what the players see in the app’s Glossary panel, or when they ask "what is X?". ' +
  'Search by name or alias in either language; with no query and no category it lists the categories.';

/** Entrada en formato compacto para el modelo. */
function entrySummary(entry: TolkienEntry, locale: 'es' | 'en') {
  return {
    id: entry.id,
    name: entry.name,
    original: entry.originalName === entry.name ? undefined : entry.originalName,
    category: TOLKIEN_CATEGORY_NAMES[locale][entry.category],
    short: entry.short,
    long: entry.long,
    inPlay: entry.inPlay ?? undefined,
    related: entry.related.map((id) => tolkienEntry(id, locale)?.name ?? id),
    readMore: entry.link ?? undefined,
  };
}

export const tolkienTools: McpToolModule = (server, ctx) => {
  server.registerTool(
    'tor_glossary',
    {
      title: 'Middle-earth glossary',
      description: GLOSSARY_TOOL_DESCRIPTION,
      inputSchema: {
        query: z
          .string()
          .max(80)
          .optional()
          .describe('Name or word to look up, in Spanish or English ("Comarca", "Shire", "orcs").'),
        category: z
          .enum(TOLKIEN_CATEGORIES)
          .optional()
          .describe('Restrict to one category; alone, lists the whole category.'),
        locale: z
          .enum(['es', 'en'])
          .optional()
          .describe("Language of the definitions; defaults to the user's language."),
        limit: z.number().int().min(1).max(30).optional().describe('Maximum entries (default 5).'),
      },
      annotations: READ_ONLY,
    },
    (args) => {
      const locale = args.locale ?? ctx.locale;
      const query = args.query?.trim() ?? '';
      if (!query && !args.category) {
        const counts = tolkienCategoryCounts();
        const categories = TOLKIEN_CATEGORIES.map((id) => ({
          id,
          name: TOLKIEN_CATEGORY_NAMES[locale][id],
          entries: counts[id],
        }));
        return Promise.resolve(
          ok(
            'Middle-earth glossary categories. Pass a query (a name in Spanish or English) or a category.',
            { categories },
          ),
        );
      }
      const limit = args.limit ?? 5;
      const found = searchTolkienGlossary(query, locale, args.category);
      const entries = found.slice(0, limit).map((e) => entrySummary(e, locale));
      const what = query ? `"${query}"` : `category ${args.category ?? ''}`;
      const summary =
        found.length === 0
          ? `No glossary entry for ${what}. Explain it briefly in your own words, spoiler-free.`
          : `${found.length} entr${found.length === 1 ? 'y' : 'ies'} for ${what}${
              found.length > limit ? ` (showing ${limit})` : ''
            }. Use them to gloss names briefly inside your narration.`;
      return Promise.resolve(ok(summary, { entries }));
    },
  );
};
