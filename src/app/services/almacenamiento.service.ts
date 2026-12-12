import { Injectable, inject } from '@angular/core';
import { PREFERENCES } from '../core/plugins';
import { Tarea } from '../models/tarea.model';

export interface EstadoLocal {
  tareas: Tarea[];
  /** IDs eliminados sin conexión que aún deben borrarse en el servidor. */
  eliminacionesPendientes: string[];
}

/**
 * Almacenamiento local con Capacitor Preferences (SharedPreferences en Android,
 * UserDefaults en iOS, localStorage en la web). Permite usar la app sin internet.
 * Cada usuario tiene su propia clave, por lo que las tareas no se mezclan.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenamientoService {
  private readonly prefs = inject(PREFERENCES);

  private clave(uid: string): string {
    return `tareas_${uid}`;
  }

  async cargar(uid: string): Promise<EstadoLocal> {
    const { value } = await this.prefs.get({ key: this.clave(uid) });
    if (!value) return { tareas: [], eliminacionesPendientes: [] };
    try {
      const datos = JSON.parse(value) as Partial<EstadoLocal>;
      return {
        tareas: Array.isArray(datos.tareas) ? datos.tareas : [],
        eliminacionesPendientes: Array.isArray(datos.eliminacionesPendientes) ? datos.eliminacionesPendientes : [],
      };
    } catch {
      return { tareas: [], eliminacionesPendientes: [] }; // datos corruptos: se parte vacío
    }
  }

  async guardar(uid: string, estado: EstadoLocal): Promise<void> {
    await this.prefs.set({ key: this.clave(uid), value: JSON.stringify(estado) });
  }
}
