/**
 * Modelo de datos de una tarea (ampliado en la Unidad 2).
 * Se usan tipos serializables (string, number) para poder guardar la tarea
 * en el almacenamiento local (Capacitor Preferences) y en Firestore.
 */
export interface Ubicacion {
  latitud: number;
  longitud: number;
  /** Precisión estimada en metros entregada por el GPS. */
  precision: number;
  /** Dirección legible obtenida desde la API de geocodificación (dato adicional). */
  direccion?: string | null;
}

export type OrigenTarea = 'local' | 'api';

export interface Tarea {
  id: string;
  titulo: string;
  descripcion: string;
  completada: boolean;
  /** Fecha de creación en formato ISO 8601. */
  fechaCreacion: string;
  /** Marca de tiempo (ms) de la última modificación; resuelve conflictos de sincronización. */
  actualizadaEn: number;
  /** Imagen capturada con la cámara, comprimida, en formato data URL (JPEG). */
  foto?: string | null;
  /** Ubicación GPS donde se creó la tarea. */
  ubicacion?: Ubicacion | null;
  /** Indica si la tarea se creó en la app o se importó desde la API externa. */
  origen: OrigenTarea;
  /** false = tiene cambios locales que aún no llegan al servidor. */
  sincronizada: boolean;
}

/** Datos que el usuario ingresa al crear o editar una tarea. */
export interface DatosTarea {
  titulo: string;
  descripcion: string;
  foto?: string | null;
  ubicacion?: Ubicacion | null;
}
