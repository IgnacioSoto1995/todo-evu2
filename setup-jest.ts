import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';
import { webcrypto } from 'node:crypto';
import { TextDecoder, TextEncoder } from 'node:util';

setupZoneTestEnv();

// jsdom no trae Web Crypto (crypto.subtle): se usa la implementación de Node,
// que es la misma API estándar que usa el WebView de Android/iOS.
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
Object.assign(globalThis, { TextEncoder, TextDecoder });

// Los mensajes del registro de depuración ([MisTareas] ...) no se muestran durante las
// pruebas (los casos de error los generan a propósito); el resto de la consola se mantiene.
beforeEach(() => {
  for (const nivel of ['debug', 'info', 'warn', 'error'] as const) {
    const original = console[nivel].bind(console);
    jest.spyOn(console, nivel).mockImplementation((msg?: unknown, ...resto: unknown[]) => {
      if (typeof msg === 'string' && msg.startsWith('[MisTareas]')) return;
      original(msg, ...resto);
    });
  }
});
