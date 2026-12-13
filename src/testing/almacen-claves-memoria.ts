import { AlmacenClaves } from '../app/core/almacen-claves';

/** Almacén de claves en memoria para las pruebas (jsdom no tiene IndexedDB). */
export function crearAlmacenClavesMemoria(): AlmacenClaves & { claves: Map<string, CryptoKey> } {
  const claves = new Map<string, CryptoKey>();
  return {
    claves,
    obtener: async id => claves.get(id),
    guardar: async (id, clave) => void claves.set(id, clave),
  };
}
