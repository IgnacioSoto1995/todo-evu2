import { aNativo, aWebview, aceptarPermisoAndroid, crearTarea, iniciarSesion, tareaEnLista, tocarBotonDialogo } from '../helpers.js';

// Hospital del Salvador, Providencia (ubicación simulada en el emulador).
const LAT = -33.4372;
const LNG = -70.6192;

describe('Periférico GPS en el emulador', () => {
  before(async () => {
    await iniciarSesion();
    // Appium fija la ubicación del emulador (equivale a Extended controls → Location).
    await aNativo();
    await browser.setGeoLocation({ latitude: LAT, longitude: LNG, altitude: 570 });
    await aWebview();
  });

  it('registra la ubicación simulada al crear una tarea', async () => {
    const titulo = `E2E GPS ${Date.now()}`;
    await crearTarea(titulo, { conUbicacion: true });

    // Primera vez: explicación propia de la app y luego el diálogo del sistema.
    if (await $('ion-alert').isDisplayed().catch(() => false)) {
      await tocarBotonDialogo('ion-alert', 'Continuar');
      await aceptarPermisoAndroid();
    }

    const tarea = await tareaEnLista(titulo);
    const ubicacion = await tarea.$('[data-testid="ubicacion"]');
    await ubicacion.waitForDisplayed({ timeout: 30000 });
    // Muestra las coordenadas o la dirección obtenida desde la API de geocodificación.
    await expect(ubicacion).toHaveText(/-33[.,]43|Providencia|Santiago/i, { wait: 15000 });
    await expect(tarea.$('.precision')).toBeExisting();
  });

  it('guarda la tarea sin ubicación cuando el interruptor está apagado', async () => {
    const titulo = `E2E sin GPS ${Date.now()}`;
    await crearTarea(titulo, { conUbicacion: false });
    const tarea = await tareaEnLista(titulo);
    await expect(tarea.$('[data-testid="ubicacion"]')).not.toBeExisting();
  });
});
