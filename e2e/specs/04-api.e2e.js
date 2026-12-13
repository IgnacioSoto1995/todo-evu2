import { iniciarSesion, tocar } from '../helpers.js';

describe('Integración con API externa en el emulador', () => {
  before(iniciarSesion);

  it('importa tareas desde JSONPlaceholder y las marca con la etiqueta API', async () => {
    await tocar('btn-importar');
    const etiqueta = await $('ion-badge.etiqueta');
    await etiqueta.waitForDisplayed({ timeout: 30000 });
    await expect(etiqueta).toHaveText(/API/);
  });
});
