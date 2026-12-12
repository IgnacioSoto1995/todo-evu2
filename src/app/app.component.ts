import { Component, effect, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { AuthService } from './services/auth.service';
import { TareasService } from './services/tareas.service';

@Component({
  selector: 'app-root',
  template: `
    <ion-app>
      <ion-router-outlet></ion-router-outlet>
    </ion-app>
  `,
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly auth = inject(AuthService);
  private readonly tareas = inject(TareasService);

  constructor() {
    // Al iniciar o cerrar sesión se cargan o se limpian las tareas del usuario.
    effect(() => {
      const usuario = this.auth.usuario();
      if (usuario) void this.tareas.iniciar(usuario.uid);
      else void this.tareas.detener();
    });
  }
}
