/** Utilidades comunes para las pruebas E2E de la app híbrida (WebView de Ionic + Android nativo). */

export const EMAIL = process.env.E2E_EMAIL;
export const CLAVE = process.env.E2E_CLAVE;

/** Cambia al contexto WEBVIEW (la interfaz Ionic/Angular). */
export async function aWebview() {
  await browser.waitUntil(
    async () => (await browser.getContexts()).some(c => String(c).startsWith('WEBVIEW')),
    { timeout: 30000, timeoutMsg: 'El WebView de la app no apareció (¿APK debug instalado?)' },
  );
  const webview = (await browser.getContexts()).find(c => String(c).startsWith('WEBVIEW'));
  await browser.switchContext(webview);
}

/** Cambia al contexto nativo (diálogos de permisos de Android, app de cámara). */
export async function aNativo() {
  await browser.switchContext('NATIVE_APP');
}

/** Escribe en un ion-input/ion-textarea identificado por data-testid. */
export async function escribir(testId, texto) {
  const campo = await $(`[data-testid="${testId}"] input, [data-testid="${testId}"] textarea`);
  await campo.waitForDisplayed();
  await campo.setValue(texto);
}

/** Toca un elemento identificado por data-testid. */
export async function tocar(testId) {
  const el = await $(`[data-testid="${testId}"]`);
  await el.waitForClickable();
  await el.click();
}

/** Toca un botón dentro de un ion-alert o ion-action-sheet por su texto. */
export async function tocarBotonDialogo(contenedor, texto) {
  // XPath: los selectores de texto de WebdriverIO (button*=) no funcionan dentro del WebView.
  const boton = await $(`//${contenedor}//button[contains(normalize-space(.), "${texto}")]`);
  await boton.waitForDisplayed();
  await boton.click();
  await browser.pause(400); // animación de cierre de Ionic
}

/** Acepta el diálogo de permisos del sistema Android (cualquier versión 6–15). */
export async function aceptarPermisoAndroid() {
  await aNativo();
  const permitir = await $(
    'android=new UiSelector().resourceIdMatches(".*permission_allow(_foreground_only|_one_time)?_button")',
  );
  if (await permitir.waitForDisplayed({ timeout: 10000 }).catch(() => false)) {
    await permitir.click();
  }
  await aWebview();
}

/** Inicia sesión con el usuario de prueba si la app está en la pantalla de login. */
export async function iniciarSesion() {
  if (!EMAIL || !CLAVE) throw new Error('Define E2E_EMAIL y E2E_CLAVE (usuario de prueba de Firebase)');
  await aWebview();
  const usuario = await $('[data-testid="usuario"]');
  if (await usuario.isExisting()) return;
  await escribir('email', EMAIL);
  await escribir('clave', CLAVE);
  await tocar('btn-ingresar');
  await expect($('[data-testid="usuario"]')).toHaveText(EMAIL, { wait: 20000 });
}

/** Crea una tarea desde el formulario. */
export async function crearTarea(titulo, { conUbicacion }) {
  await escribir('titulo', titulo);
  const toggle = await $('[data-testid="toggle-ubicacion"]');
  const activo = (await toggle.getAttribute('aria-checked')) === 'true'
    || (await toggle.getAttribute('class'))?.includes('toggle-checked');
  if (activo !== conUbicacion) await toggle.click();
  await tocar('btn-guardar');
}

/** Devuelve el ion-item de la lista que contiene el título indicado. */
export async function tareaEnLista(titulo) {
  const item = await $(`//ion-item[@data-testid="tarea"][.//h2[contains(normalize-space(.), "${titulo}")]]`);
  await item.waitForDisplayed({ timeout: 30000 });
  return item;
}
