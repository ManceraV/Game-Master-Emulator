import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

let t: TestApp;
let access: string;

beforeAll(async () => {
  t = await createTestApp();
  const client = new Client(t.app);
  await client.devLogin('Narradora');
  ({ accessToken: access } = await connectMcp(t.app, client));
});
afterAll(() => t.close());

const call = async (args: Record<string, unknown>) => {
  const response = await mcp(t.app, access, 'tools/call', {
    name: 'tor_glossary',
    arguments: args,
  });
  return {
    text: toolText(response),
    isError: response.json<{ result: { isError?: boolean } }>().result.isError === true,
  };
};

describe('Glosario de la Tierra Media por MCP', () => {
  it('se anuncia como tool de solo lectura que enseña a glosar sin romper la inmersión', async () => {
    const list = await mcp(t.app, access, 'tools/list');
    const tool = list
      .json<{
        result: {
          tools: { name: string; description: string; annotations?: { readOnlyHint?: boolean } }[];
        };
      }>()
      .result.tools.find((x) => x.name === 'tor_glossary');
    expect(tool?.annotations?.readOnlyHint).toBe(true);
    expect(tool?.description).toContain('spoiler-free');
    expect(tool?.description).toContain('without breaking immersion');
  });

  it('busca en español o en inglés y devuelve el nombre original', async () => {
    const es = await call({ query: 'shire', locale: 'es' });
    expect(es.isError).toBe(false);
    expect(es.text).toContain('"name":"La Comarca"');
    expect(es.text).toContain('"original":"The Shire"');
    expect(es.text).toContain('tolkiengateway.net');

    const en = await call({ query: 'Comarca', locale: 'en' });
    expect(en.text).toContain('"name":"The Shire"');
  });

  it('sin texto lista las categorías; con categoría la devuelve entera', async () => {
    const cats = await call({ locale: 'es' });
    expect(cats.text).toContain('Lugares');
    const figures = await call({ category: 'figures', locale: 'en', limit: 30 });
    expect(figures.text).toContain('Gandalf the Grey');
  });

  it('si no encuentra nada lo dice y pide explicarlo sin spoilers', async () => {
    const none = await call({ query: 'zzzz' });
    expect(none.isError).toBe(false);
    expect(none.text).toContain('No glossary entry');
  });
});
