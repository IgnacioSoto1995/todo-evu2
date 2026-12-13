import { InjectionToken } from '@angular/core';

/**
 * Lugar donde se guardan las claves de cifrado del dispositivo.
 * Se inyecta mediante un token para poder reemplazarlo en las pruebas.
 */
export interface AlmacenClaves {
  obtener(id: string): Promise<CryptoKey | undefined>;
  guardar(id: string, clave: CryptoKey): Promise<void>;
}

const BD = 'mis-tareas-seguridad';
const TABLA = 'claves';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BD, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLA);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function operar<T>(modo: IDBTransactionMode, accion: (t: IDBObjectStore) => IDBRequest): Promise<T> {
  const bd = await abrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = accion(bd.transaction(TABLA, modo).objectStore(TABLA));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  } finally {
    bd.close();
  }
}

/**
 * Implementación con IndexedDB. La clave AES se crea como NO extraíble:
 * IndexedDB guarda el objeto CryptoKey, pero ningún código JavaScript puede
 * leer sus bytes; solo puede pedirle al navegador/WebView que cifre o descifre.
 */
export const almacenIndexedDb: AlmacenClaves = {
  obtener: id => operar<CryptoKey | undefined>('readonly', t => t.get(id)),
  guardar: async (id, clave) => void (await operar('readwrite', t => t.put(clave, id))),
};

export const ALMACEN_CLAVES = new InjectionToken<AlmacenClaves>('ALMACEN_CLAVES', {
  providedIn: 'root',
  factory: () => almacenIndexedDb,
});
