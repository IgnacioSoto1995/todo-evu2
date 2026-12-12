import { InjectionToken } from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, initializeFirestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';

/** true cuando se reemplazaron los valores de ejemplo de environment.ts. */
export const firebaseConfigurado = !environment.firebaseConfig.apiKey.startsWith('TU_');

let app: FirebaseApp | null = null;
function obtenerApp(): FirebaseApp {
  return (app ??= initializeApp(environment.firebaseConfig));
}

export const FIREBASE_AUTH = new InjectionToken<Auth>('FIREBASE_AUTH', {
  providedIn: 'root',
  factory: () => getAuth(obtenerApp()),
});

export const FIRESTORE = new InjectionToken<Firestore>('FIRESTORE', {
  providedIn: 'root',
  // ignoreUndefinedProperties evita errores al guardar campos opcionales vacíos.
  factory: () => initializeFirestore(obtenerApp(), { ignoreUndefinedProperties: true }),
});
