/**
 * Pruebas E2E con Appium (UiAutomator2) + WebdriverIO sobre emuladores Android.
 *
 * Variables de entorno (ver README):
 *   DISPOSITIVO      id del emulador segÃºn `adb devices` (por defecto emulator-5554)
 *   ANDROID_VERSION  versiÃ³n de Android del emulador, p. ej. 11 o 15 (opcional)
 *   E2E_EMAIL / E2E_CLAVE  usuario de prueba creado en Firebase Authentication
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const APK = path.resolve(dir, '../android/app/build/outputs/apk/debug/app-debug.apk');

const capacidad = {
  platformName: 'Android',
  'appium:automationName': 'UiAutomator2',
  'appium:udid': process.env.DISPOSITIVO ?? 'emulator-5554',
  'appium:app': APK,
  'appium:appWaitActivity': '*',
  // Reinstala la app en cada sesiÃ³n: cada ejecuciÃ³n parte sin datos ni permisos concedidos.
  'appium:fullReset': true,
  // Los diÃ¡logos de permiso se responden en las pruebas (asÃ­ se prueba el flujo real).
  'appium:autoGrantPermissions': false,
  // Descarga el ChromeDriver que corresponde a la versiÃ³n del WebView del emulador.
  'appium:chromedriverAutodownload': true,
  'appium:newCommandTimeout': 240, 'appium:allowTestPackages': true, 'appium:chromedriverExecutable': process.env.CHROMEDRIVER,
};
if (process.env.ANDROID_VERSION) capacidad['appium:platformVersion'] = process.env.ANDROID_VERSION;

export const config = {
  runner: 'local',
  specs: ['./specs/**/*.e2e.js'],
  maxInstances: 1,
  capabilities: [capacidad],
  logLevel: 'warn',
  bail: 0,
  waitforTimeout: 20000,
  connectionRetryTimeout: 180000,
  connectionRetryCount: 1,
  services: [[
    'appium',
    {
      // Usa el Appium instalado en esta carpeta (node_modules) y guarda su log para depurar.
      args: { allowInsecure: ['uiautomator2:chromedriver_autodownload'], relaxedSecurity: false },
      logPath: './logs',
    },
  ]],
  framework: 'mocha',
  reporters: ['spec'],
  mochaOpts: { ui: 'bdd', timeout: 180000 },

  // Evidencia para el informe/depuraciÃ³n: captura de pantalla cuando una prueba falla.
  afterTest: async function (test, _ctx, { passed }) {
    if (!passed) {
      const nombre = test.title.replace(/[^a-z0-9Ã¡Ã©Ã­Ã³ÃºÃ±]+/gi, '_');
      await browser.saveScreenshot(`./logs/FALLO_${nombre}.png`).catch(() => undefined);
    }
  },
};
