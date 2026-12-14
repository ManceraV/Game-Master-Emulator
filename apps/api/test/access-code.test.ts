import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

const CODE = 'codigo-de-la-mesa-2026';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({ ACCESS_CODE: CODE });
});
afterAll(() => t.close());

const codeLogin = (client: Client, code: string, name: string) =>
  client.post(api('/auth/access-code'), { code, name });

describe('Entrar con código de acceso', () => {
  it('lo anuncia en la configuración de login', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/auth/config') });
    expect(response.json()).toMatchObject({ accessCode: true });
  });

  it('con el código correcto abre sesión; el mismo nombre vuelve a la misma cuenta', async () => {
    const first = new Client(t.app);
    const login = await codeLogin(first, CODE, 'Ana  López');
    expect(login.statusCode).toBe(200);
    const user = login.json<{ user: { id: string; displayName: string; providers: string[] } }>()
      .user;
    expect(user.displayName).toBe('Ana López');
    expect(user.providers).toEqual([]);

    const again = new Client(t.app);
    const second = await codeLogin(again, CODE, 'ana lópez');
    expect(second.json<{ user: { id: string } }>().user.id).toBe(user.id);

    const other = await codeLogin(new Client(t.app), CODE, 'Bea');
    expect(other.json<{ user: { id: string } }>().user.id).not.toBe(user.id);
  });

  it('con un código incorrecto responde 401 y no abre sesión', async () => {
    const client = new Client(t.app);
    const response = await codeLogin(client, 'otro-codigo-cualquiera', 'Ana');
    expect(response.statusCode).toBe(401);
    expect(client.cookie).toBeNull();
  });

  it('limita los intentos por minuto', async () => {
    const client = new Client(t.app);
    const statuses: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await codeLogin(client, `intento-fallido-${i}`, 'Eve')).statusCode);
    }
    expect(statuses).toContain(429);
  });

  it('sin ACCESS_CODE la ruta no existe', async () => {
    const plain = await createTestApp();
    try {
      const response = await codeLogin(new Client(plain.app), CODE, 'Ana');
      expect(response.statusCode).toBe(404);
    } finally {
      await plain.close();
    }
  });
});
