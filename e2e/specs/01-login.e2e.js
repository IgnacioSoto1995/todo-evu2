import { EMAIL, aWebview, escribir, iniciarSesion, tocar } from '../helpers.js';

describe('Autenticación (Firebase) en el emulador', () => {
  before(aWebview);

  it('rechaza una contraseña incorrecta con un mensaje genérico', async () => {
    await escribir('email', EMAIL ?? 'prueba@correo.cl');
    await escribir('clave', 'claveIncorrecta123');
    await tocar('btn-ingresar');
    const error = await $('[data-testid="error-login"]');
    await error.waitForDisplayed({ timeout: 20000 });
    // El mensaje no debe revelar si el correo existe (buena práctica de seguridad).
    await expect(error).not.toHaveText(/no existe|no registrado/i);
  });

  it('inicia sesión con el usuario de prueba y muestra su lista de tareas', async () => {
    await iniciarSesion();
    await expect($('ion-title')).toHaveText('Mis Tareas');
  });
});
