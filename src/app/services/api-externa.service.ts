import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, retry, shareReplay, throwError, timeout, timer } from 'rxjs';
import { environment } from '../../environments/environment';

/** Tarea tal como la entrega la API externa (JSONPlaceholder). */
interface TareaApiDto {
  userId: number;
  id: number;
  title: string;
  completed: boolean;
}

export interface TareaImportada {
  idExterno: number;
  titulo: string;
  completada: boolean;
}

/**
 * Servicio de integración con APIs externas.
 *  - Importa tareas desde una API REST (JSONPlaceholder).
 *  - Obtiene la dirección de una ubicación (geocodificación inversa con Nominatim/OpenStreetMap).
 * Aplica buenas prácticas: HTTPS, tiempo de espera, reintentos con espera creciente,
 * validación y saneamiento de los datos recibidos, y caché para no repetir solicitudes.
 */
@Injectable({ providedIn: 'root' })
export class ApiExternaService {
  private readonly http = inject(HttpClient);
  private readonly cacheDirecciones = new Map<string, Observable<string | null>>();

  /** Importa `cantidad` tareas pendientes desde la API externa. */
  importarTareas(cantidad = 5): Observable<TareaImportada[]> {
    const limite = Math.min(Math.max(Math.trunc(cantidad), 1), 20);
    const params = new HttpParams().set('_limit', limite).set('completed', 'false');

    return this.http.get<unknown>(environment.apiTareasUrl, { params }).pipe(
      timeout(8000),
      retry({ count: 2, delay: (_e, intento) => timer(intento * 1000) }), // 1 s, 2 s
      map(respuesta => this.validarTareas(respuesta)),
      catchError(error => throwError(() => new Error(this.mensajeError(error)))),
    );
  }

  /** Dirección legible para unas coordenadas; null si la API no responde. */
  obtenerDireccion(latitud: number, longitud: number): Observable<string | null> {
    // Se redondea a 4 decimales (~11 m) para reutilizar resultados cercanos.
    const clave = `${latitud.toFixed(4)},${longitud.toFixed(4)}`;
    const enCache = this.cacheDirecciones.get(clave);
    if (enCache) return enCache;

    const params = new HttpParams()
      .set('format', 'jsonv2')
      .set('lat', latitud.toFixed(6))
      .set('lon', longitud.toFixed(6))
      .set('zoom', 18)
      .set('accept-language', 'es');

    const solicitud$ = this.http
      .get<{ display_name?: unknown; address?: Record<string, string> }>(environment.apiGeocodificacionUrl, { params })
      .pipe(
        timeout(6000),
        map(r => this.formatearDireccion(r)),
        catchError(() => {
          this.cacheDirecciones.delete(clave); // no se guarda en caché un fallo
          return of(null);
        }),
        shareReplay(1),
      );
    this.cacheDirecciones.set(clave, solicitud$);
    return solicitud$;
  }

  /** Descarta elementos que no cumplen el contrato esperado y sanea el texto. */
  validarTareas(respuesta: unknown): TareaImportada[] {
    if (!Array.isArray(respuesta)) {
      throw new Error('Respuesta inesperada de la API');
    }
    return respuesta
      .filter((d): d is TareaApiDto =>
        !!d && typeof d === 'object' &&
        typeof (d as TareaApiDto).id === 'number' &&
        typeof (d as TareaApiDto).title === 'string' &&
        (d as TareaApiDto).title.trim().length > 0)
      .map(d => ({
        idExterno: d.id,
        titulo: this.sanear(d.title).slice(0, 60),
        completada: d.completed === true,
      }));
  }

  private formatearDireccion(r: { display_name?: unknown; address?: Record<string, string> }): string | null {
    const a = r?.address;
    if (a) {
      const calle = [a['road'], a['house_number']].filter(Boolean).join(' ');
      const comuna = a['suburb'] || a['city_district'] || a['town'] || a['city'] || a['village'];
      const texto = [calle, comuna].filter(Boolean).join(', ');
      if (texto) return this.sanear(texto).slice(0, 120);
    }
    return typeof r?.display_name === 'string' ? this.sanear(r.display_name).slice(0, 120) : null;
  }

  /** Elimina caracteres de control y etiquetas HTML que pudieran venir en la respuesta. */
  private sanear(texto: string): string {
    return texto.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  }

  private mensajeError(error: unknown): string {
    if ((error as Error)?.name === 'TimeoutError') return 'La API tardó demasiado en responder.';
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'Sin conexión con la API externa.';
      return `La API respondió con un error (${error.status}).`;
    }
    return (error as Error)?.message || 'Error desconocido al consultar la API.';
  }
}
