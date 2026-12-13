import { Injectable, inject } from '@angular/core';
import { ALMACEN_CLAVES } from '../core/almacen-claves';

/** Prefijo que identifica el formato cifrado (permite cambiar el algoritmo en el futuro). */
export const PREFIJO_CIFRADO = 'v1:';
const LARGO_IV = 12; // 96 bits, recomendado para AES-GCM

/**
 * Cifrado de los datos que se guardan en el dispositivo.
 *
 * - Algoritmo: AES-GCM de 256 bits (Web Crypto API, nativa del WebView de Android/iOS).
 *   GCM cifra y además autentica: si alguien modifica el texto cifrado, el descifrado falla.
 * - Cada usuario tiene su propia clave, generada al azar y guardada como no extraíble.
 * - Cada operación usa un vector de inicialización (IV) aleatorio nuevo.
 *
 * Así, aunque alguien copie el almacenamiento de la app (SharedPreferences en Android
 * o localStorage en la web), solo verá texto ilegible, sin títulos, fotos ni ubicaciones.
 */
@Injectable({ providedIn: 'root' })
export class CifradoService {
  private readonly almacen = inject(ALMACEN_CLAVES);
  private readonly claves = new Map<string, Promise<CryptoKey>>();

  async cifrar(uid: string, texto: string): Promise<string> {
    const clave = await this.clave(uid);
    const iv = crypto.getRandomValues(new Uint8Array(LARGO_IV));
    const cifrado = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: this.contexto(uid) },
      clave,
      new TextEncoder().encode(texto),
    );
    const paquete = new Uint8Array(LARGO_IV + cifrado.byteLength);
    paquete.set(iv);
    paquete.set(new Uint8Array(cifrado), LARGO_IV);
    return PREFIJO_CIFRADO + aBase64(paquete);
  }

  /** Lanza un error si el dato fue alterado o se cifró con otra clave/usuario. */
  async descifrar(uid: string, paquete: string): Promise<string> {
    if (!paquete.startsWith(PREFIJO_CIFRADO)) throw new Error('formato-desconocido');
    const bytes = deBase64(paquete.slice(PREFIJO_CIFRADO.length));
    const clave = await this.clave(uid);
    const plano = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, LARGO_IV), additionalData: this.contexto(uid) },
      clave,
      bytes.slice(LARGO_IV),
    );
    return new TextDecoder().decode(plano);
  }

  esCifrado(valor: string): boolean {
    return valor.startsWith(PREFIJO_CIFRADO);
  }

  /** Obtiene (o crea la primera vez) la clave del usuario. Se guarda en caché en memoria. */
  private clave(uid: string): Promise<CryptoKey> {
    let clave = this.claves.get(uid);
    if (!clave) {
      clave = this.obtenerOCrear(uid);
      clave.catch(() => this.claves.delete(uid));
      this.claves.set(uid, clave);
    }
    return clave;
  }

  private async obtenerOCrear(uid: string): Promise<CryptoKey> {
    const id = `tareas_${uid}`;
    const existente = await this.almacen.obtener(id);
    if (existente) return existente;
    const nueva = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // no extraíble
      ['encrypt', 'decrypt'],
    );
    await this.almacen.guardar(id, nueva);
    return nueva;
  }

  /** Datos asociados: amarran el cifrado al usuario (no sirve copiar datos de otro usuario). */
  private contexto(uid: string): Uint8Array {
    return new TextEncoder().encode(`mis-tareas:${uid}`);
  }
}

function aBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function deBase64(texto: string): Uint8Array {
  const s = atob(texto);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}
