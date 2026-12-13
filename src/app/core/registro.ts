import { environment } from '../../environments/environment';

/**
 * Registro de depuración (logging) de la app.
 *
 * Todos los mensajes llevan el prefijo [MisTareas][módulo] para poder filtrarlos:
 *  - En Chrome DevTools (chrome://inspect → WebView del emulador): filtro "MisTareas".
 *  - En Logcat de Android Studio: Capacitor reenvía la consola con la etiqueta
 *    "Capacitor/Console"; filtro: tag:Capacitor/Console MisTareas
 *
 * En producción solo se registran advertencias y errores, nunca datos personales
 * (no se imprimen fotos, coordenadas exactas ni correos).
 */
const PREFIJO = '[MisTareas]';
const detallado = !environment.production;

export const registro = {
  debug(modulo: string, mensaje: string, datos?: unknown): void {
    if (detallado) console.debug(`${PREFIJO}[${modulo}] ${mensaje}`, datos ?? '');
  },
  info(modulo: string, mensaje: string, datos?: unknown): void {
    if (detallado) console.info(`${PREFIJO}[${modulo}] ${mensaje}`, datos ?? '');
  },
  warn(modulo: string, mensaje: string, datos?: unknown): void {
    console.warn(`${PREFIJO}[${modulo}] ${mensaje}`, datos ?? '');
  },
  error(modulo: string, mensaje: string, error?: unknown): void {
    console.error(`${PREFIJO}[${modulo}] ${mensaje}`, error ?? '');
  },

  /**
   * Mide cuánto tarda una operación (rendimiento) y registra su resultado.
   * También deja una marca en la pestaña Performance de DevTools (performance.measure).
   */
  async medir<T>(modulo: string, operacion: string, fn: () => Promise<T>, resumen?: (r: T) => string): Promise<T> {
    const inicio = performance.now();
    performance.mark?.(`${operacion}-inicio`);
    try {
      const resultado = await fn();
      const ms = Math.round(performance.now() - inicio);
      registro.info(modulo, `${operacion} terminó en ${ms} ms${resumen ? ` → ${resumen(resultado)}` : ''}`);
      return resultado;
    } catch (e) {
      registro.error(modulo, `${operacion} falló tras ${Math.round(performance.now() - inicio)} ms`, e);
      throw e;
    } finally {
      try { performance.measure?.(`MisTareas: ${operacion}`, `${operacion}-inicio`); } catch { /* sin soporte */ }
    }
  },
};
