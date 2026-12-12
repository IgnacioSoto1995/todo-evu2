import { Injectable, inject } from '@angular/core';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { FIRESTORE } from '../core/firebase';
import { Tarea } from '../models/tarea.model';

/**
 * Repositorio remoto (patrón Repository) sobre Cloud Firestore.
 * Ruta de los datos: usuarios/{uid}/tareas/{idTarea}. Las reglas de seguridad
 * (firestore.rules) garantizan que cada usuario solo lea y escriba sus propias tareas.
 */
@Injectable({ providedIn: 'root' })
export class TareasRemotasService {
  private readonly db = inject(FIRESTORE);

  /** Escucha los cambios en tiempo real. Devuelve la función para dejar de escuchar. */
  escuchar(uid: string, alCambiar: (tareas: Tarea[]) => void, alFallar: (e: Error) => void): () => void {
    return onSnapshot(
      collection(this.db, 'usuarios', uid, 'tareas'),
      // includeMetadataChanges: avisa también cuando una escritura local es confirmada por el servidor.
      { includeMetadataChanges: true },
      snap =>
        alCambiar(
          snap.docs.map(d => ({ ...(d.data() as Tarea), id: d.id, sincronizada: !d.metadata.hasPendingWrites })),
        ),
      error => alFallar(error),
    );
  }

  async guardar(uid: string, tarea: Tarea): Promise<void> {
    // No se envía el indicador local "sincronizada".
    const { sincronizada, ...datos } = tarea;
    await setDoc(doc(this.db, 'usuarios', uid, 'tareas', tarea.id), datos);
  }

  async eliminar(uid: string, id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'usuarios', uid, 'tareas', id));
  }
}
