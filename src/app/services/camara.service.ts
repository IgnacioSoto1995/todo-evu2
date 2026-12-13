import { Injectable, inject } from '@angular/core';
import { CameraResultType, CameraSource } from '@capacitor/camera';
import { CAMERA } from '../core/plugins';
import { registro } from '../core/registro';

export type EstadoPermiso = 'granted' | 'denied' | 'prompt';
export type FuenteFoto = 'camara' | 'galeria';

export type ResultadoFoto =
  | { ok: true; dataUrl: string; bytes: number }
  | { ok: false; motivo: 'denegado' | 'cancelado' | 'invalida' | 'error'; mensaje: string };

/** Tiempo máximo para decodificar la imagen antes de comprimirla. */
export const TIEMPO_MAX_DECODIFICAR_MS = 5000;

/** Tamaño máximo aceptado para una foto (Firestore admite documentos de hasta 1 MiB). */
export const MAX_BYTES_FOTO = 700 * 1024;

/**
 * Servicio de cámara (periférico).
 * Encapsula el plugin @capacitor/camera: verifica y solicita el permiso,
 * captura la imagen con compresión y valida el resultado antes de entregarlo.
 */
@Injectable({ providedIn: 'root' })
export class CamaraService {
  private readonly camara = inject(CAMERA);

  /** Consulta el estado del permiso sin mostrar ningún diálogo al usuario. */
  async estadoPermiso(fuente: FuenteFoto = 'camara'): Promise<EstadoPermiso> {
    try {
      const estado = await this.camara.checkPermissions();
      const valor = fuente === 'camara' ? estado.camera : estado.photos;
      return this.normalizar(valor);
    } catch {
      // En navegadores sin Permissions API el navegador preguntará al usar la cámara.
      return 'prompt';
    }
  }

  /** Solicita el permiso al sistema operativo (diálogo nativo). */
  async solicitarPermiso(fuente: FuenteFoto = 'camara'): Promise<EstadoPermiso> {
    try {
      const estado = await this.camara.requestPermissions({
        permissions: [fuente === 'camara' ? 'camera' : 'photos'],
      });
      return this.normalizar(fuente === 'camara' ? estado.camera : estado.photos);
    } catch {
      // En la web requestPermissions no está implementado: el navegador pregunta al capturar.
      return 'prompt';
    }
  }

  /**
   * Captura una foto. Solo se llama a la cámara si el permiso no está denegado
   * (principio de mínimo privilegio: se pide el permiso en el momento en que se necesita).
   */
  tomarFoto(fuente: FuenteFoto = 'camara'): Promise<ResultadoFoto> {
    return registro.medir('Camara', `tomarFoto(${fuente})`, () => this.capturar(fuente),
      r => (r.ok ? `ok, ${Math.round(r.bytes / 1024)} KB` : r.motivo));
  }

  private async capturar(fuente: FuenteFoto): Promise<ResultadoFoto> {
    let permiso = await this.estadoPermiso(fuente);
    if (permiso === 'prompt') {
      permiso = await this.solicitarPermiso(fuente);
    }
    if (permiso === 'denied') {
      return {
        ok: false,
        motivo: 'denegado',
        mensaje:
          'El permiso de cámara está denegado. Puedes habilitarlo en Ajustes → Aplicaciones → Mis Tareas → Permisos.',
      };
    }

    try {
      const foto = await this.camara.getPhoto({
        source: fuente === 'camara' ? CameraSource.Camera : CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
        quality: 60, // compresión JPEG para reducir el tamaño
        width: 1024, // redimensiona manteniendo la proporción
        correctOrientation: true,
        saveToGallery: false, // no se guardan copias fuera de la app (privacidad)
        allowEditing: false,
      });
      // En la web la galería entrega el archivo original: se comprime siempre en la app.
      const comprimida = foto.dataUrl ? await this.comprimir(foto.dataUrl) : foto.dataUrl;
      return this.validar(comprimida);
    } catch (error) {
      const texto = String((error as Error)?.message ?? error).toLowerCase();
      if (texto.includes('cancel')) {
        return { ok: false, motivo: 'cancelado', mensaje: 'Captura cancelada.' };
      }
      if (texto.includes('denied') || texto.includes('permission')) {
        return { ok: false, motivo: 'denegado', mensaje: 'No se concedió acceso a la cámara.' };
      }
      return { ok: false, motivo: 'error', mensaje: 'No se pudo acceder a la cámara.' };
    }
  }

  /**
   * Redimensiona la imagen a un ancho máximo y la recodifica como JPEG.
   * Si no se puede decodificar, devuelve la original para que la validación la rechace.
   */
  async comprimir(dataUrl: string, anchoMax = 1024, calidad = 0.6): Promise<string> {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        // Si la imagen nunca dispara onload/onerror, la promesa no se debe quedar colgada
        // (error detectado al ejecutar las pruebas en Jest/jsdom; ver informe EVU3).
        const espera = setTimeout(() => reject(new Error('timeout-imagen')), TIEMPO_MAX_DECODIFICAR_MS);
        i.onload = () => { clearTimeout(espera); resolve(i); };
        i.onerror = e => { clearTimeout(espera); reject(e); };
        i.src = dataUrl;
      });
      const escala = Math.min(1, anchoMax / img.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
      const ctx = canvas.getContext('2d');
      if (!ctx) return dataUrl;
      ctx.fillStyle = '#ffffff'; // fondo blanco para PNG con transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', calidad);
    } catch (e) {
      registro.warn('Camara', 'No se pudo comprimir la imagen; se valida la original', e);
      return dataUrl;
    }
  }

  /** Comprueba que la imagen tenga un formato válido y no supere el tamaño permitido. */
  validar(dataUrl: string | undefined): ResultadoFoto {
    if (!dataUrl || !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return { ok: false, motivo: 'invalida', mensaje: 'La imagen recibida no tiene un formato válido.' };
    }
    const base64 = dataUrl.split(',')[1];
    const relleno = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
    const bytes = Math.floor((base64.length * 3) / 4) - relleno;
    if (bytes > MAX_BYTES_FOTO) {
      return { ok: false, motivo: 'invalida', mensaje: 'La imagen es demasiado grande (máx. 700 KB).' };
    }
    return { ok: true, dataUrl, bytes };
  }

  private normalizar(valor: string | undefined): EstadoPermiso {
    if (valor === 'granted' || valor === 'limited') return 'granted';
    if (valor === 'denied') return 'denied';
    return 'prompt';
  }
}
