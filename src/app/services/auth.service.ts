import { Injectable, inject, signal } from '@angular/core';
import {
  User, createUserWithEmailAndPassword, onAuthStateChanged,
  signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { FIREBASE_AUTH } from '../core/firebase';

export interface Usuario {
  uid: string;
  email: string | null;
}

/**
 * Autenticación de usuarios con Firebase Authentication (correo y contraseña).
 * Las contraseñas nunca se guardan en la app: Firebase las procesa en su servidor
 * y entrega un token de sesión que se renueva automáticamente.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(FIREBASE_AUTH);

  readonly usuario = signal<Usuario | null>(null);

  /** Se resuelve cuando Firebase informa el estado inicial de la sesión. */
  readonly listo: Promise<void>;

  constructor() {
    this.listo = new Promise(resolve => {
      onAuthStateChanged(this.auth, (u: User | null) => {
        this.usuario.set(u ? { uid: u.uid, email: u.email } : null);
        resolve();
      });
    });
  }

  async iniciarSesion(email: string, clave: string): Promise<void> {
    this.validarCredenciales(email, clave);
    try {
      await signInWithEmailAndPassword(this.auth, email.trim(), clave);
    } catch (e) {
      throw new Error(mensajeErrorAuth(e));
    }
  }

  async registrar(email: string, clave: string): Promise<void> {
    this.validarCredenciales(email, clave);
    try {
      await createUserWithEmailAndPassword(this.auth, email.trim(), clave);
    } catch (e) {
      throw new Error(mensajeErrorAuth(e));
    }
  }

  async cerrarSesion(): Promise<void> {
    await signOut(this.auth);
  }

  private validarCredenciales(email: string, clave: string): void {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Ingresa un correo válido.');
    }
    if (clave.length < 6) {
      throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }
  }
}

/** Traduce los códigos de error de Firebase a mensajes comprensibles (sin exponer detalles internos). */
export function mensajeErrorAuth(error: unknown): string {
  const codigo = (error as { code?: string })?.code ?? '';
  switch (codigo) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta con ese correo.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil (mínimo 6 caracteres).';
    case 'auth/invalid-email':
      return 'El correo no es válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet.';
    default:
      return 'No se pudo completar la operación. Inténtalo nuevamente.';
  }
}
