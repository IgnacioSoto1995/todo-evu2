import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonCard, IonCardContent, IonInput, IonInputPasswordToggle, IonButton, IonIcon,
  IonSegment, IonSegmentButton, IonLabel, IonText, IonSpinner, IonNote,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkboxOutline, logInOutline, personAddOutline, warningOutline } from 'ionicons/icons';
import { AuthService } from '../services/auth.service';
import { firebaseConfigurado } from '../core/firebase';

@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [
    FormsModule, IonContent, IonCard, IonCardContent, IonInput, IonInputPasswordToggle, IonButton,
    IonIcon, IonSegment, IonSegmentButton, IonLabel, IonText, IonSpinner, IonNote,
  ],
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly firebaseConfigurado = firebaseConfigurado;
  modo: 'ingresar' | 'registrar' = 'ingresar';
  email = '';
  clave = '';
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    addIcons({ checkboxOutline, logInOutline, personAddOutline, warningOutline });
  }

  async enviar(): Promise<void> {
    this.error.set(null);
    this.cargando.set(true);
    try {
      if (this.modo === 'ingresar') {
        await this.auth.iniciarSesion(this.email, this.clave);
      } else {
        await this.auth.registrar(this.email, this.clave);
      }
      this.clave = '';
      await this.router.navigateByUrl('/home', { replaceUrl: true });
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }
}
