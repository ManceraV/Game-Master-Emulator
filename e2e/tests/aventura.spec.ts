/**
 * Criterio de la fase 1 (docs/01 §1.12): se juega una aventura completa en solitario, en el
 * ordenador y en el móvil. Recorre el onboarding, preguntas, dados, explicaciones, cierre de
 * escena, la escena siguiente, el diario, la exportación verificable y el final de la aventura.
 */
import { readFileSync } from 'node:fs';
import { AdventureLog, ledgerBodyOf, verifyChain } from '@gme/contracts';
import { expect, test } from '@playwright/test';
import { dismissPlayGuide, expectFitsScreen, openGmTool, watchErrors } from './helpers.ts';

test('una aventura completa, de la puerta de entrada al final', async ({ page }) => {
  const errors = watchErrors(page);

  await test.step('entrar', async () => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Mara');
    await page.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
    await expect(page.getByRole('heading', { name: 'Tus campañas' })).toBeVisible();
    await expectFitsScreen(page, 'inicio');
  });

  await test.step('onboarding en cinco pasos', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await expect(page.getByRole('radio', { name: /^Aventura/ })).toBeChecked();
    await expectFitsScreen(page, 'onboarding');
    await page.getByRole('button', { name: 'Siguiente' }).click();

    await page.getByRole('textbox', { name: 'Título' }).fill('La Cripta de Ébano');
    await page.getByRole('button', { name: 'Dungeons & Dragons 5e' }).click();
    await page.getByRole('button', { name: 'Horror' }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();

    await page.getByRole('textbox', { name: 'Nombre' }).fill('Mara');
    await page
      .getByRole('textbox', { name: 'Concepto en una línea' })
      .fill('Cazadora de reliquias');
    await page.getByRole('button', { name: 'Siguiente' }).click();

    await expect(page.getByRole('radio', { name: /^Clásico/ })).toBeChecked();
    await page.getByRole('button', { name: 'Siguiente' }).click();

    await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await page
      .getByRole('textbox', { name: 'Hilos iniciales' })
      .fill('Encontrar a mi hermano\nRomper la maldición');
    await page.getByRole('textbox', { name: 'Personajes iniciales' }).fill('El sacerdote');
    await page.getByRole('button', { name: 'Empezar a jugar' }).click();
  });

  const log = page.getByRole('log', { name: 'Registro de la escena' });

  await test.step('la Mesa abre con la guía y la primera escena explicada', async () => {
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    // Quien entra por primera vez ve cómo se juega antes de nada.
    await dismissPlayGuide(page);
    const start = log.getByRole('article', { name: 'Primera escena' });
    await expect(start).toContainText('Has pedido que el GM te sorprenda');
    const surprise = log.getByRole('article', { name: 'Evento Aleatorio' }).first();
    await expect(surprise).toContainText('¡Algo inesperado!');
    await expect(surprise).toContainText('Cómo interpretarlo');
    // Las tiradas quedan plegadas: lo primero es qué significa para la historia.
    await expect(surprise.getByText(/^Foco/)).toBeHidden();
    await surprise.getByText('Ver tiradas').click();
    await expect(surprise.getByText(/^Foco/)).toBeVisible();
    await expectFitsScreen(page, 'la Mesa');
  });

  await test.step('preguntar al GM y ver por qué', async () => {
    await page.getByRole('textbox', { name: 'Pregunta al GM' }).fill('¿Está abierta la cripta?');
    await page.getByRole('radio', { name: /^Probable/ }).click();
    await expect(page.getByRole('radio', { name: /^Probable/ })).toBeChecked();
    await page.getByRole('button', { name: 'Tirar', exact: true }).click();

    const card = log.getByRole('article', { name: 'Pregunta de Destino' }).last();
    await expect(card).toContainText('¿Está abierta la cripta?');
    await expect(card).toContainText(/(Sí|No)/);
    await expect(card).toContainText('Probabilidad: Probable · Caos 5');
    await expect(card).toContainText('Verificado');
    await card.getByText('Ver tiradas').click();
    await expect(card.getByText(/Probable con Caos 5 da 65 %; salió \d+ → /)).toBeVisible();

    await card.getByRole('button', { name: '¿Por qué?' }).click();
    // En el móvil la explicación es una hoja; en el ordenador, el panel de la derecha.
    const why = page
      .getByRole('dialog', { name: '¿Por qué?' })
      .or(page.getByRole('complementary', { name: '¿Por qué?' }));
    await expect(why).toContainText(/un Sí necesitaba sacar 65 o menos en un dado de 100 caras/);
    await expect(why.getByRole('heading', { name: 'Qué hacer ahora' })).toBeVisible();
    // El detalle técnico, con la regla del libro, está a un clic.
    await expect(why.getByRole('heading', { name: 'Paso a paso' })).toBeHidden();
    await why.getByText('Detalle técnico').click();
    await expect(why.getByRole('heading', { name: 'Paso a paso' })).toBeVisible();
    await expect(why.getByText(/Probable con Caos 5: Sí con 65 o menos/)).toBeVisible();
    const sheet = page.getByRole('dialog');
    if (await sheet.isVisible()) await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  await test.step('tirar dados del sistema', async () => {
    await openGmTool(page, 'Dados');
    const dialog = page.getByRole('dialog', { name: 'Tirar dados' });
    await dialog.getByRole('textbox', { name: 'Dados' }).fill('2d6+1');
    await dialog.getByRole('textbox', { name: 'Para qué' }).fill('Forzar la reja');
    await dialog.getByRole('button', { name: 'Tirar' }).click();
    await expect(dialog).toBeHidden();
    await expect(log).toContainText('Forzar la reja');
  });

  await test.step('cerrar la escena: el Caos sube y entra un hilo nuevo', async () => {
    await page.getByRole('button', { name: 'Cerrar escena' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cerrar la escena 1' });
    await expect(dialog.getByRole('textbox', { name: 'Resumen para el diario' })).not.toBeEmpty();
    await dialog
      .getByRole('textbox', { name: 'Resumen para el diario' })
      .fill('Mara llega a la cripta y la encuentra abierta.');
    await dialog
      .getByRole('textbox', { name: 'Nuevo hilo' })
      .fill('Descubrir quién maldijo la cripta');
    await dialog.getByRole('radio', { name: /^No, las cosas/ }).check();
    await dialog.getByRole('button', { name: 'Cerrar escena' }).click();
    await expect(dialog).toBeHidden();

    const end = log.getByRole('article', { name: 'Cierre de escena' });
    await expect(end).toContainText('Caos 5 → 6');
    await expect(end).toContainText('Descubrir quién maldijo la cripta');
  });

  await test.step('probar la escena siguiente', async () => {
    await page
      .getByRole('textbox', { name: '¿Cómo crees que empieza la siguiente escena?' })
      .fill('Bajamos a la cripta con antorchas');
    await page.getByRole('button', { name: 'Probar la escena' }).click();
    const test = log.getByRole('article', { name: 'Prueba de escena' });
    await expect(test).toContainText(/escena 2/i);
    await test.getByText('Ver tiradas').click();
    await expect(test.getByText(/1d10 = \d+/)).toBeVisible();
    await expectFitsScreen(page, 'escena 2');

    // La guía se puede volver a abrir desde la cabecera.
    await page.getByRole('button', { name: 'Cómo se juega' }).click();
    await dismissPlayGuide(page);
  });

  await test.step('el diario guarda el resumen y las notas', async () => {
    await page.getByRole('link', { name: 'Diario' }).click();
    await expect(page.getByRole('heading', { name: /^Diario/ })).toBeVisible();
    await expect(
      page.getByText('Mara llega a la cripta y la encuentra abierta.').first(),
    ).toBeVisible();
    await page
      .getByRole('textbox', { name: 'Añadir entrada' })
      .fill('Hay una llave bajo el altar.');
    await page.getByRole('button', { name: 'Añadir', exact: true }).click();
    await expect(page.getByText('Hay una llave bajo el altar.')).toBeVisible();
    await expectFitsScreen(page, 'diario');
  });

  await test.step('el registro exportado se verifica sin conexión', async () => {
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar registro verificable' }).click();
    const file = await (await downloading).path();
    const exported = AdventureLog.parse(JSON.parse(readFileSync(file, 'utf8')));
    expect(exported.format).toBe('gme-oracle-log/v1');
    const kinds = exported.events.map((event) => event.kind);
    expect(kinds).toEqual(
      expect.arrayContaining(['firstScene', 'fateQuestion', 'dice', 'sceneEnd', 'sceneTest']),
    );
    const result = await verifyChain(
      exported.events.map((event) => ({
        body: ledgerBodyOf(event),
        prevHash: event.prevHash,
        hash: event.hash,
        signature: event.signature,
      })),
      exported.publicKey.spki,
    );
    expect(result.problems).toEqual([]);
    expect(result.valid).toBe(true);
  });

  await test.step('terminar la aventura', async () => {
    await page.getByRole('link', { name: 'Volver a la mesa' }).click();
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Terminar aventura' }).click();
    await expect(page.getByText('Esta aventura terminó.', { exact: false })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Pregunta al GM' })).toBeHidden();
  });

  expect(errors).toEqual([]);
});
