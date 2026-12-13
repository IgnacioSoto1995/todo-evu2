import { aNativo, aWebview, aceptarPermisoAndroid, crearTarea, iniciarSesion, tareaEnLista, tocar, tocarBotonDialogo } from '../helpers.js';

/** Toca un botón de la app de cámara del emulador si aparece (los ids cambian según la versión). */
async function tocarSiAparece(selectorUi, espera = 8000) {
  const el = await $(`android=new UiSelector().${selectorUi}`);
  if (await el.waitForDisplayed({ timeout: espera }).catch(() => false)) {
    await el.click();
    return true;
  }
  return false;
}

describe('Periférico cámara en el emulador', () => {
  before(iniciarSesion);

  it('toma una foto con la cámara virtual y la adjunta a la tarea', async () => {
    await tocar('btn-foto');
    await tocarBotonDialogo('ion-action-sheet', 'Tomar foto');

    if (await $('ion-alert').isDisplayed().catch(() => false)) {
      await tocarBotonDialogo('ion-alert', 'Continuar');
      await aceptarPermisoAndroid();
    }

    // App de cámara del emulador (escena virtual 3D o webcam del PC).
    await aNativo();
    await tocarSiAparece('textMatches("(?i)(next|siguiente|no thanks|ok|entendido)")', 4000); // primer uso
    const disparo = await tocarSiAparece('resourceIdMatches(".*shutter_button.*")', 15000);
    expect(disparo).toBe(true);
    await tocarSiAparece('resourceIdMatches(".*(done_button|btn_done|confirm).*")', 15000);
    await aWebview();

    const preview = await $('[data-testid="preview-foto"]');
    await preview.waitForDisplayed({ timeout: 20000 });
    // La imagen llega comprimida como JPEG (data URL), lista para validarse y guardarse.
    await expect(preview).toHaveAttribute('src', expect.stringMatching(/^data:image\/jpeg;base64,/));

    const titulo = `E2E Cámara ${Date.now()}`;
    await crearTarea(titulo, { conUbicacion: false });
    const tarea = await tareaEnLista(titulo);
    await expect(tarea.$('ion-thumbnail img')).toBeDisplayed();
  });
});
