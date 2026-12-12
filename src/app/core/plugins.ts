import { InjectionToken } from '@angular/core';
import { Camera, CameraPlugin } from '@capacitor/camera';
import { Geolocation, GeolocationPlugin } from '@capacitor/geolocation';
import { Preferences, PreferencesPlugin } from '@capacitor/preferences';
import { Network, NetworkPlugin } from '@capacitor/network';

/**
 * Tokens de inyección para los plugins de Capacitor (patrón Adaptador + DI).
 * Los servicios no importan los plugins directamente: los reciben por inyección.
 * Así, en las pruebas automatizadas se reemplazan por dobles de prueba (mocks)
 * y se pueden simular permisos concedidos, denegados, errores o tiempos de espera.
 */
export const CAMERA = new InjectionToken<CameraPlugin>('CAMERA', {
  providedIn: 'root',
  factory: () => Camera,
});

export const GEOLOCATION = new InjectionToken<GeolocationPlugin>('GEOLOCATION', {
  providedIn: 'root',
  factory: () => Geolocation,
});

export const PREFERENCES = new InjectionToken<PreferencesPlugin>('PREFERENCES', {
  providedIn: 'root',
  factory: () => Preferences,
});

export const NETWORK = new InjectionToken<NetworkPlugin>('NETWORK', {
  providedIn: 'root',
  factory: () => Network,
});
