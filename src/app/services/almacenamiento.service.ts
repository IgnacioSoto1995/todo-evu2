import { Injectable, inject } from '@angular/core';
import { PREFERENCES } from '../core/plugins';
import { Tarea } from '../models/tarea.model';
import { CifradoService } from './cifrado.service';

export interface EstadoLocal {
  tareas: Tarea[];
  /** IDs eliminados sin conexión que aún deben borrarse en el servidor. */
  eliminacionesPendientes: string[];
}

const VACIO = (): EstadoLocal => ({ tareas: [], eliminacionesPendientes: [] });

/**
 * Almacenamiento local con Capacitor Preferences (SharedPreferences en Android,
 * UserDefaults en iOS, localStorage en la web). Permite usar la app sin internet.
 * Cada usuario tiene su propia clave y, desde la EVU3, los datos se guardan
 * CIFRADOS con AES-GCM 256 (ver CifradoService).
 */
@Injectable({ providedIn: 'root' })
export class AlmacenamientoService {
  private readonly prefs = inject(PREFERENCES);
  private readonly cifrado = inject(CifradoService);

  private clave(uid: string): string {
    return `tareas_${uid}`;
  }

  async cargar(uid: string): Promise<EstadoLocal> {
    const { value } = await this.prefs.get({ key: this.clave(uid) });
    if (!value) return VACIO();
    try {
      // Compatibilidad: los datos guardados por la versión anterior (EVU2) están en texto
      // plano; se leen igual y quedan cifrados en el siguiente guardado.
      const json = this.cifrado.esCifrado(value) ? await this.cifrado.descifrar(uid, value) : value;
      const datos = JSON.parse(json) as Partial<EstadoLocal>;
      return {
        tareas: Array.isArray(datos.tareas) ? datos.tareas : [],
        eliminacionesPendientes: Array.isArray(datos.eliminacionesPendientes) ? datos.eliminacionesPendientes : [],
      };
    } catch {
      // Datos corruptos o alterados: se parte vacío y se recupera desde Firestore.
      return VACIO();
    }
  }

  async guardar(uid: string, estado: EstadoLocal): Promise<void> {
    const cifrado = await this.cifrado.cifrar(uid, JSON.stringify(estado));
    await this.prefs.set({ key: this.clave(uid), value: cifrado });
  }
}
