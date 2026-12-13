import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.ipss.mistareas',
  appName: 'Mis Tareas',
  webDir: 'dist/todo-app/browser',
  // Muestra en Logcat los mensajes de la consola del WebView (etiqueta Capacitor/Console).
  loggingBehavior: 'debug',
  server: {
    // EVU3 (depuración): si el WebView es demasiado antiguo, se muestra esta página
    // en vez de una pantalla en blanco.
    errorPath: 'webview-antiguo.html',
  },
  android: {
    // Ionic 8 / Angular 19 requieren Chrome 89+. En el emulador Android 10 (WebView 74)
    // la app quedaba en blanco por "SyntaxError: Unexpected token ?" (detectado con chrome://inspect).
    minWebViewVersion: 89,
    // Permite inspeccionar el WebView desde chrome://inspect y que Appium cambie al contexto WEBVIEW.
    // Capacitor lo activa en builds debug; se deja explícito y se desactiva en el APK de release.
    webContentsDebuggingEnabled: process.env['NODE_ENV'] !== 'production',
  },
};

export default config;
