/**
 * The One Ring en modo Strider: se crea la campaña desde el onboarding, dos héroes con el creador
 * paso a paso, y en la Mesa se hace una tirada de habilidad y una pregunta a la Tabla de Respuestas.
 * Todo cabe en la pantalla del ordenador y del móvil.
 */
import { expect, type Page, test } from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, openLists, watchErrors } from './helpers.ts';

const next = (page: Page) => page.getByRole('button', { name: 'Siguiente' }).click();

async function createHero(
  page: Page,
  hero: { culture: RegExp; row: number; name: string; player: string },
): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Nuevo héroe' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Hoja en vivo' })).toBeVisible();

  // 1. Cultura · 2. Atributos · 3. Habilidad favorecida · 4. Competencias.
  await page.getByRole('radio', { name: hero.culture }).click();
  await next(page);
  await page.getByRole('radio', { name: new RegExp(`^Fila ${String(hero.row)}`) }).click();
  await next(page);
  await next(page);
  await next(page);

  // 5. Rasgos: sin elegir dos no se avanza, y se explica por qué.
  await next(page);
  await expect(page.getByText('Corrige lo marcado para seguir.')).toBeVisible();
  const features = page.getByRole('checkbox');
  await features.nth(0).click();
  await features.nth(1).click();
  await next(page);

  // 6. Vocación (Capitán por defecto): dos de sus tres habilidades.
  const favoured = page.getByRole('group', { name: /Habilidades favorecidas/ });
  await favoured.getByRole('checkbox').nth(0).click();
  await favoured.getByRole('checkbox').nth(1).click();
  await next(page);

  // 7. Experiencia previa: el presupuesto baja al comprar un rango.
  await expect(page.getByText(/Te quedan 15 de 15 puntos/)).toBeVisible();
  await page
    .getByRole('button', { name: /^Subir / })
    .first()
    .click();
  await expect(page.getByText(/Te quedan 1[0-4] de 15 puntos/)).toBeVisible();
  await next(page);

  // 8. Equipo: una daga (siempre se puede usar).
  await page
    .getByRole('group', { name: 'Armas (una por competencia)' })
    .getByRole('checkbox')
    .first()
    .click();
  await expect(page.getByText(/Carga total: \d+/)).toBeVisible();
  await next(page);

  // 9. Recompensa y Virtud: los valores por defecto valen (la Recompensa va al arma).
  await next(page);

  // 10. Nombre y jugador · 11. Revisión.
  await page.getByRole('textbox', { name: 'Nombre del héroe' }).fill(hero.name);
  await page.getByRole('textbox', { name: 'Jugador' }).fill(hero.player);
  await next(page);
  await expect(page.getByText('Todo encaja con las reglas.')).toBeVisible();
  await expectFitsScreen(page, `creador (${hero.name})`);
  await page.getByRole('button', { name: 'Crear héroe' }).click();
  await expect(page.getByRole('heading', { name: 'La Compañía del Poney' })).toBeVisible();
  await expect(page.getByText(hero.name, { exact: true })).toBeVisible();
}

test('una Compañía de The One Ring: héroes, tirada y Tabla de Respuestas', async ({ page }) => {
  const errors = watchErrors(page);
  await devLogin(page, 'Frodo');

  await test.step('crear la campaña con el modo Strider', async () => {
    await page.getByRole('link', { name: 'Nueva campaña' }).first().click();
    await next(page);
    // Aparece la primera, sin tener que escribir nada…
    const rules = page.getByRole('radiogroup', { name: 'Reglas' }).getByRole('radio');
    await expect(rules.first()).toHaveAccessibleName(/The One Ring — modo Strider \(sin GM\)/);
    // …y también al buscarla por su nombre.
    await page.getByRole('textbox', { name: /Sistema de rol/ }).fill('anillo');
    await page.getByRole('button', { name: 'The One Ring — modo Strider (sin GM)' }).click();
    await expect(rules.first()).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText(/Reglas incluidas: creador de personajes/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Título' }).fill('La Compañía del Poney');
    await expectFitsScreen(page, 'onboarding TOR');
    await page.getByRole('button', { name: 'Empezar ya con valores por defecto' }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]+\/heroes\/new$/);
  });

  await test.step('crear dos héroes con el creador', async () => {
    await createHero(page, { culture: /^Bardianos/, row: 2, name: 'Bain', player: 'Ana' });
    await page.getByRole('link', { name: 'Crear héroe' }).click();
    await createHero(page, { culture: /^Elfos de Lindon/, row: 4, name: 'Lindir', player: 'Leo' });
    await expectFitsScreen(page, 'Compañía');
  });

  await test.step('abrir la Mesa y preguntar al destino', async () => {
    await page.getByRole('link', { name: 'Ir a la Mesa' }).click();
    await expect(page).toHaveURL(/\/adventures\/[0-9a-f-]+$/);
    await dismissPlayGuide(page);
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    await page.getByRole('textbox', { name: 'Pregunta al destino' }).fill('¿Hay luz en la posada?');
    await page.getByRole('radio', { name: /^Probable/ }).click();
    await page.getByRole('button', { name: 'Preguntar' }).click();
    const answer = log.getByRole('article', { name: 'Tirada del sistema' }).last();
    await expect(answer).toContainText('¿Hay luz en la posada?');
    await expect(answer).toContainText(/Sí|No/);
    await expectFitsScreen(page, 'Mesa TOR');
  });

  await test.step('tirada de habilidad', async () => {
    await page
      .getByRole('button', { name: 'Tirada', exact: true })
      .filter({ visible: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Tirada' });
    await dialog.getByRole('radio', { name: /^Lindir/ }).click();
    await expect(dialog.getByText(/NO \d+ · 1 dado de Proeza/)).toBeVisible();
    await dialog
      .getByRole('textbox', { name: 'Qué intenta (opcional)' })
      .fill('Oír tras la puerta');
    // El riesgo dice antes de tirar qué pasará si falla.
    await dialog.getByRole('radio', { name: 'Arriesgada' }).click();
    await expect(
      dialog.getByText('Si falla: no lo logra y además surge un problema nuevo.'),
    ).toBeVisible();
    await expectFitsScreen(page, 'diálogo de tirada');
    await dialog.getByRole('button', { name: 'Tirar', exact: true }).click();
    await expect(dialog).toBeHidden();
    const log = page.getByRole('log', { name: 'Registro de la escena' });
    const roll = log.getByRole('article', { name: 'Tirada del sistema' }).filter({
      hasText: 'Oír tras la puerta',
    });
    await expect(roll).toContainText('Lindir');
    await expect(roll).toContainText(/Éxito|Fallo/);
    // La tarjeta dice qué significa: lo consigue (y las ventajas, si hay iconos) o el fallo arriesgado.
    await expect(roll).toContainText(/Lo consigue|surge un problema nuevo/);
    await roll.getByText('Ver tiradas').click();
    await expect(roll.getByText(/Dado de Proeza:/)).toBeVisible();
    if (await roll.getByText(/surge un problema nuevo/).isVisible()) {
      // Tras un fallo se puede intentar de otra forma: mismo héroe y objetivo, otra habilidad.
      await roll.getByRole('button', { name: 'Intentarlo de otra forma' }).click();
      await expect(dialog.getByText(/Antes probó con Alerta y falló/)).toBeVisible();
      await expect(dialog.getByRole('textbox', { name: 'Qué intenta (opcional)' })).toHaveValue(
        'Oír tras la puerta',
      );
      await dialog.getByRole('button', { name: 'Cerrar' }).click();
      await expect(dialog).toBeHidden();
    }
  });

  await test.step('abrir la hoja de un héroe desde la Compañía', async () => {
    await openLists(page);
    await page.getByRole('link', { name: 'Bain', exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { name: 'Hoja de Bain' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Estado en juego' })).toBeVisible();
    await page.getByRole('button', { name: 'Bajar Aguante' }).click();
    await page.getByRole('button', { name: 'Guardar estado' }).click();
    await expect(page.getByText('Estado guardado')).toBeVisible();
    await expectFitsScreen(page, 'hoja del héroe');
  });

  expect(errors).toEqual([]);
});
