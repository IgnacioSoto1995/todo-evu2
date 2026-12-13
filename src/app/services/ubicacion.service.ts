import { Injectable, inject } from '@angular/core';
import { GEOLOCATION } from '../core/plugins';
import { registro } from '../core/registro';
import { EstadoPermiso } from './camara.service';

export interface Coordenadas {
  latitud: number;
  longitud: number;
  precision: number;
  /** true si la precisión es peor que el umbral recomendado. */
  precisionBaja: boolean;
}

export type ResultadoUbicacion =
  | { ok: true; coordenadas: Coordenadas }
  | { ok: false; motivo: 'denegado' | 'no-disponible' | 'tiempo' | 'invalida'; mensaje: string };

/** Sobre este valor (metros) la lectura se marca como de baja precisión. */
export const UMBRAL_PRECISION_M = 100;

/**
 * Servicio de geolocalización (periférico GPS).
 * Encapsula @capacitor/geolocation: gestiona permisos, obtiene la posición con
 * alta precisión, reintenta con baja precisión si hay timeout y valida los datos.
 */
@Injectable({ providedIn: 'root' })
export class UbicacionService {
  private readonly gps = inject(GEOLOCATION);

  async estadoPermiso(): Promise<EstadoPermiso> {
    try {
      const estado = await this.gps.checkPermissions();
      return this.normalizar(estado.location);
    } catch (error) {
      // En Android lanza error si los servicios de ubicación están apagados.
      return 'prompt';
    }
  }

  async solicitarPermiso(): Promise<EstadoPermiso> {
    try {
      const estado = await this.gps.requestPermissions({ permissions: ['location'] });
      return this.normalizar(estado.location);
    } catch {
      return 'prompt'; // web: el navegador pregunta al pedir la posición
    }
  }

  obtenerUbicacion(): Promise<ResultadoUbicacion> {
    return registro.medir('GPS', 'obtenerUbicacion', () => this.ubicar(),
      r => (r.ok ? `ok, precisión ${r.coordenadas.precision} m` : r.motivo));
  }

  private async ubicar(): Promise<ResultadoUbicacion> {
    let permiso = await this.estadoPermiso();
    if (permiso === 'prompt') {
      permiso = await this.solicitarPermiso();
    }
    if (permiso === 'denied') {
      return {
        ok: false,
        motivo: 'denegado',
        mensaje: 'Permiso de ubicación denegado. La tarea se guardará sin ubicación.',
      };
    }

    try {
      // 1er intento: GPS de alta precisión.
      return await this.leer(true, 10000);
    } catch (error) {
      if (this.codigo(error) === 'tiempo') {
        try {
          // 2do intento: red/wifi (más rápido, menos preciso).
          return await this.leer(false, 8000);
        } catch (error2) {
          return this.aError(error2);
        }
      }
      return this.aError(error);
    }
  }

  /** Valida que las coordenadas sean numéricas y estén dentro de los rangos geográficos. */
  validar(latitud: number, longitud: number, precision: number): ResultadoUbicacion {
    const valido =
      Number.isFinite(latitud) && Number.isFinite(longitud) && Number.isFinite(precision) &&
      latitud >= -90 && latitud <= 90 && longitud >= -180 && longitud <= 180 &&
      precision >= 0 && !(latitud === 0 && longitud === 0); // 0,0 = lectura nula típica
    if (!valido) {
      return { ok: false, motivo: 'invalida', mensaje: 'El GPS entregó coordenadas no válidas.' };
    }
    return {
      ok: true,
      coordenadas: {
        latitud: Number(latitud.toFixed(6)),
        longitud: Number(longitud.toFixed(6)),
        precision: Math.round(precision),
        precisionBaja: precision > UMBRAL_PRECISION_M,
      },
    };
  }

  private async leer(altaPrecision: boolean, timeout: number): Promise<ResultadoUbicacion> {
    const pos = await this.gps.getCurrentPosition({
      enableHighAccuracy: altaPrecision,
      timeout,
      maximumAge: 30000, // acepta una lectura de hasta 30 s para ahorrar batería
    });
    return this.validar(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
  }

  private codigo(error: unknown): 'denegado' | 'tiempo' | 'no-disponible' {
    const e = error as { code?: number | string; message?: string };
    const texto = String(e?.message ?? '').toLowerCase();
    if (e?.code === 1 || texto.includes('denied') || texto.includes('permission')) return 'denegado';
    if (e?.code === 3 || texto.includes('timeout') || texto.includes('timed out')) return 'tiempo';
    return 'no-disponible';
  }

  private aError(error: unknown): ResultadoUbicacion {
    const motivo = this.codigo(error);
    const mensajes = {
      denegado: 'Permiso de ubicación denegado. La tarea se guardará sin ubicación.',
      tiempo: 'No se pudo obtener la ubicación a tiempo.',
      'no-disponible': 'Ubicación no disponible. Verifica que el GPS esté activado.',
    };
    return { ok: false, motivo, mensaje: mensajes[motivo] };
  }

  private normalizar(valor: string | undefined): EstadoPermiso {
    if (valor === 'granted') return 'granted';
    if (valor === 'denied') return 'denied';
    return 'prompt';
  }
}
