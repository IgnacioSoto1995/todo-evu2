import { Component, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonLabel, IonButtons,
  IonInput, IonTextarea, IonButton, IonIcon, IonCard, IonCardHeader, IonCardTitle,
  IonCardContent, IonCheckbox, IonBadge, IonNote, IonListHeader, IonToggle, IonThumbnail,
  IonSpinner, IonModal, IonRefresher, IonRefresherContent, IonChip,
  AlertController, ToastController, ActionSheetController, LoadingController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addCircleOutline, createOutline, trashOutline, saveOutline, closeOutline, clipboardOutline,
  cameraOutline, imagesOutline, locationOutline, cloudDoneOutline, cloudOfflineOutline,
  cloudUploadOutline, cloudDownloadOutline, logOutOutline, closeCircle, alertCircleOutline, globeOutline,
} from 'ionicons/icons';

import { TareasService } from '../services/tareas.service';
import { AuthService } from '../services/auth.service';
import { CamaraService, FuenteFoto } from '../services/camara.service';
import { UbicacionService } from '../services/ubicacion.service';
import { ApiExternaService } from '../services/api-externa.service';
import { Tarea, Ubicacion } from '../models/tarea.model';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    FormsModule, DatePipe, DecimalPipe,
    IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonLabel, IonButtons,
    IonInput, IonTextarea, IonButton, IonIcon, IonCard, IonCardHeader, IonCardTitle,
    IonCardContent, IonCheckbox, IonBadge, IonNote, IonListHeader, IonToggle, IonThumbnail,
    IonSpinner, IonModal, IonRefresher, IonRefresherContent, IonChip,
  ],
})
export class HomePage {
  // Inyección de dependencias
  readonly tareasService = inject(TareasService);
  readonly auth = inject(AuthService);
  private readonly camara = inject(CamaraService);
  private readonly ubicacion = inject(UbicacionService);
  private readonly api = inject(ApiExternaService);
  private readonly router = inject(Router);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);
  private readonly actionSheetCtrl = inject(ActionSheetController);
  private readonly loadingCtrl = inject(LoadingController);

  // Datos enlazados al formulario (two-way binding con ngModel)
  titulo = '';
  descripcion = '';
  foto: string | null = null;
  registrarUbicacion = true;

  /** Tarea que se está editando (null = modo "agregar"). */
  enEdicion: Tarea | null = null;
  readonly guardando = signal(false);
  readonly fotoAmpliada = signal<string | null>(null);

  constructor() {
    addIcons({
      addCircleOutline, createOutline, trashOutline, saveOutline, closeOutline, clipboardOutline,
      cameraOutline, imagesOutline, locationOutline, cloudDoneOutline, cloudOfflineOutline,
      cloudUploadOutline, cloudDownloadOutline, logOutOutline, closeCircle, alertCircleOutline, globeOutline,
    });
  }

  // ------------------------------------------------------------ formulario

  async guardar(form: NgForm): Promise<void> {
    if (!this.titulo.trim() || this.guardando()) return;
    this.guardando.set(true);
    try {
      if (this.enEdicion) {
        await this.tareasService.editar(this.enEdicion.id, {
          titulo: this.titulo, descripcion: this.descripcion, foto: this.foto,
        });
        await this.mostrarToast('Tarea actualizada');
      } else {
        const ubicacion = this.registrarUbicacion ? await this.capturarUbicacion() : null;
        await this.tareasService.agregar({
          titulo: this.titulo, descripcion: this.descripcion, foto: this.foto, ubicacion,
        });
        await this.mostrarToast(ubicacion ? 'Tarea agregada con ubicación' : 'Tarea agregada');
      }
      this.limpiarFormulario(form);
    } finally {
      this.guardando.set(false);
    }
  }

  editar(tarea: Tarea): void {
    this.enEdicion = tarea;
    this.titulo = tarea.titulo;
    this.descripcion = tarea.descripcion;
    this.foto = tarea.foto ?? null;
  }

  cancelarEdicion(form: NgForm): void {
    this.limpiarFormulario(form);
  }

  quitarFoto(): void {
    this.foto = null;
  }

  // ------------------------------------------------------------ cámara

  async elegirFuenteFoto(): Promise<void> {
    const hoja = await this.actionSheetCtrl.create({
      header: 'Adjuntar imagen',
      buttons: [
        { text: 'Tomar foto', icon: 'camera-outline', data: 'camara' },
        { text: 'Elegir de la galería', icon: 'images-outline', data: 'galeria' },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await hoja.present();
    const { data } = await hoja.onDidDismiss<FuenteFoto>();
    if (data) await this.adjuntarFoto(data);
  }

  async adjuntarFoto(fuente: FuenteFoto): Promise<void> {
    // Antes del diálogo del sistema se explica para qué se usará el permiso.
    if ((await this.camara.estadoPermiso(fuente)) === 'prompt') {
      const acepta = await this.explicarPermiso(
        fuente === 'camara' ? 'Acceso a la cámara' : 'Acceso a tus fotos',
        'La app usará la imagen solo para adjuntarla a tu tarea. No se guarda en tu galería ni se comparte con terceros.',
      );
      if (!acepta) return;
    }
    const resultado = await this.camara.tomarFoto(fuente);
    if (resultado.ok) {
      this.foto = resultado.dataUrl;
    } else if (resultado.motivo === 'denegado') {
      await this.avisoPermisoDenegado('Cámara', resultado.mensaje);
    } else if (resultado.motivo !== 'cancelado') {
      await this.mostrarToast(resultado.mensaje, 'warning');
    }
  }

  // ------------------------------------------------------------ GPS

  private async capturarUbicacion(): Promise<Ubicacion | null> {
    if ((await this.ubicacion.estadoPermiso()) === 'prompt') {
      const acepta = await this.explicarPermiso(
        'Acceso a tu ubicación',
        'Se registra la ubicación solo en el momento de crear la tarea, para que sepas dónde la anotaste. Puedes desactivarlo con el interruptor del formulario.',
      );
      if (!acepta) {
        this.registrarUbicacion = false;
        return null;
      }
    }
    const resultado = await this.ubicacion.obtenerUbicacion();
    if (!resultado.ok) {
      if (resultado.motivo === 'denegado') this.registrarUbicacion = false;
      await this.mostrarToast(resultado.mensaje, 'warning');
      return null;
    }
    const { latitud, longitud, precision, precisionBaja } = resultado.coordenadas;
    if (precisionBaja) await this.mostrarToast(`Ubicación aproximada (${this.formatoPrecision(precision)})`, 'warning');
    return { latitud, longitud, precision };
  }

  /** Muestra la precisión en m o km; sobre 100 m se indica que es aproximada. */
  formatoPrecision(metros: number): string {
    const texto = metros >= 1000 ? `±${Math.round(metros / 1000).toLocaleString('es-CL')} km` : `±${metros} m`;
    return metros > 100 ? `${texto} (aprox.)` : texto;
  }

  urlMapa(u: Ubicacion): string {
    return `https://www.google.com/maps/search/?api=1&query=${u.latitud},${u.longitud}`;
  }

  // ------------------------------------------------------------ API externa

  async importar(): Promise<void> {
    const carga = await this.loadingCtrl.create({ message: 'Importando tareas…' });
    await carga.present();
    try {
      const importadas = await firstValueFrom(this.api.importarTareas(5));
      const agregadas = await this.tareasService.importar(importadas);
      await this.mostrarToast(
        agregadas ? `${agregadas} tareas importadas` : 'No hay tareas nuevas para importar',
        agregadas ? 'success' : 'dark',
      );
    } catch (e) {
      await this.mostrarToast((e as Error).message, 'danger');
    } finally {
      await carga.dismiss();
    }
  }

  async refrescar(evento: CustomEvent): Promise<void> {
    await this.tareasService.sincronizarPendientes();
    (evento.target as HTMLIonRefresherElement).complete();
  }

  // ------------------------------------------------------------ lista

  async eliminar(tarea: Tarea): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: 'Eliminar tarea',
      message: `¿Seguro que quieres eliminar "${tarea.titulo}"?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            void this.tareasService.eliminar(tarea.id);
            if (this.enEdicion?.id === tarea.id) {
              this.enEdicion = null;
              this.titulo = '';
              this.descripcion = '';
              this.foto = null;
            }
            void this.mostrarToast('Tarea eliminada');
          },
        },
      ],
    });
    await alerta.present();
  }

  alternar(tarea: Tarea): void {
    void this.tareasService.alternarCompletada(tarea.id);
  }

  async cerrarSesion(): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: 'Cerrar sesión',
      message: '¿Quieres salir de tu cuenta?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Salir',
          handler: async () => {
            await this.tareasService.detener();
            await this.auth.cerrarSesion();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await alerta.present();
  }

  // ------------------------------------------------------------ utilidades

  private limpiarFormulario(form: NgForm): void {
    this.enEdicion = null;
    this.foto = null;
    form.resetForm({ titulo: '', descripcion: '', registrarUbicacion: this.registrarUbicacion });
  }

  private async explicarPermiso(titulo: string, mensaje: string): Promise<boolean> {
    const alerta = await this.alertCtrl.create({
      header: titulo,
      message: mensaje,
      buttons: [
        { text: 'Ahora no', role: 'cancel' },
        { text: 'Continuar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  private async avisoPermisoDenegado(periferico: string, mensaje: string): Promise<void> {
    const alerta = await this.alertCtrl.create({
      header: `${periferico} sin permiso`,
      message: mensaje,
      buttons: ['Entendido'],
    });
    await alerta.present();
  }

  private async mostrarToast(mensaje: string, color = 'dark'): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2000, position: 'bottom', color });
    await toast.present();
  }
}
