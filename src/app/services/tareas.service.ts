import { Injectable, computed, inject, signal } from '@angular/core';
import { PluginListenerHandle } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import { NETWORK } from '../core/plugins';
import { registro } from '../core/registro';
import { DatosTarea, OrigenTarea, Tarea } from '../models/tarea.model';
import { AlmacenamientoService } from './almacenamiento.service';
import { ApiExternaService, TareaImportada } from './api-externa.service';
import { TareasRemotasService } from './tareas-remotas.service';

export type EstadoSync = 'sin-conexion' | 'pendiente' | 'sincronizado' | 'error';

/**
 * Servicio de tareas (patrón Servicio + Inyección de Dependencias).
 * Unidad 2: estrategia "offline first".
 *  1. Cada cambio se aplica primero en memoria y en el almacenamiento local (Preferences).
 *  2. Luego se envía a Firestore. Si no hay conexión, la tarea queda marcada como pendiente.
 *  3. Al volver la conexión se suben los pendientes. Los cambios de otros dispositivos
 *     llegan en tiempo real (onSnapshot) y los conflictos se resuelven con
 *     "gana la última modificación" (campo actualizadaEn).
 */
@Injectable({ providedIn: 'root' })
export class TareasService {
  private readonly almacen = inject(AlmacenamientoService);
  private readonly remoto = inject(TareasRemotasService);
  private readonly api = inject(ApiExternaService);
  private readonly red = inject(NETWORK);

  private uid: string | null = null;
  private desuscribirRemoto?: () => void;
  private oyenteRed?: PluginListenerHandle;

  private readonly _tareas = signal<Tarea[]>([]);
  private readonly _eliminacionesPendientes = signal<string[]>([]);
  readonly enLinea = signal(true);
  readonly errorSync = signal<string | null>(null);

  readonly tareas = this._tareas.asReadonly();
  readonly total = computed(() => this._tareas().length);
  readonly pendientes = computed(() => this._tareas().filter(t => !t.completada).length);
  readonly estadoSync = computed<EstadoSync>(() => {
    if (!this.enLinea()) return 'sin-conexion';
    if (this.errorSync()) return 'error';
    const hayPendientes =
      this._tareas().some(t => !t.sincronizada) || this._eliminacionesPendientes().length > 0;
    return hayPendientes ? 'pendiente' : 'sincronizado';
  });

  /** Carga las tareas locales del usuario y activa la sincronización en tiempo real. */
  async iniciar(uid: string): Promise<void> {
    if (this.uid === uid) return;
    await this.detener();
    this.uid = uid;

    const local = await this.almacen.cargar(uid);
    this._tareas.set(ordenar(local.tareas));
    this._eliminacionesPendientes.set(local.eliminacionesPendientes);

    try {
      const estado = await this.red.getStatus();
      this.enLinea.set(estado.connected);
      this.oyenteRed = await this.red.addListener('networkStatusChange', s => {
        this.enLinea.set(s.connected);
        registro.info('Red', s.connected ? 'Conexión recuperada: sincronizando pendientes' : 'Sin conexión: modo offline');
        if (s.connected) void this.sincronizarPendientes();
      });
    } catch {
      this.enLinea.set(true);
    }

    this.desuscribirRemoto = this.remoto.escuchar(
      uid,
      remotas => {
        this.errorSync.set(null);
        void this.fusionar(remotas);
      },
      () => this.errorSync.set('No se pudo conectar con el servidor.'),
    );

    if (this.enLinea()) await this.sincronizarPendientes();
  }

  /** Detiene la sincronización y limpia los datos en memoria (al cerrar sesión). */
  async detener(): Promise<void> {
    this.desuscribirRemoto?.();
    this.desuscribirRemoto = undefined;
    await this.oyenteRed?.remove();
    this.oyenteRed = undefined;
    this.uid = null;
    this._tareas.set([]);
    this._eliminacionesPendientes.set([]);
    this.errorSync.set(null);
  }

  async agregar(datos: DatosTarea, origen: OrigenTarea = 'local', id = generarId()): Promise<Tarea> {
    const ahora = Date.now();
    const nueva: Tarea = {
      id,
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      completada: false,
      fechaCreacion: new Date(ahora).toISOString(),
      actualizadaEn: ahora,
      foto: datos.foto ?? null,
      ubicacion: datos.ubicacion ?? null,
      origen,
      sincronizada: false,
    };
    this._tareas.update(lista => [nueva, ...lista]);
    await this.persistir();
    void this.subir(nueva);
    if (nueva.ubicacion && !nueva.ubicacion.direccion) void this.completarDireccion(nueva.id);
    return nueva;
  }

  async editar(id: string, cambios: Partial<DatosTarea>): Promise<void> {
    await this.modificar(id, t => ({
      ...t,
      ...cambios,
      titulo: (cambios.titulo ?? t.titulo).trim(),
      descripcion: (cambios.descripcion ?? t.descripcion).trim(),
    }));
  }

  async alternarCompletada(id: string): Promise<void> {
    await this.modificar(id, t => ({ ...t, completada: !t.completada }));
  }

  async eliminar(id: string): Promise<void> {
    this._tareas.update(lista => lista.filter(t => t.id !== id));
    this._eliminacionesPendientes.update(ids => [...new Set([...ids, id])]);
    await this.persistir();
    void this.borrarRemoto(id);
  }

  /** Agrega tareas importadas desde la API externa evitando duplicados. Devuelve cuántas se agregaron. */
  async importar(importadas: TareaImportada[]): Promise<number> {
    const existentes = new Set(this._tareas().map(t => t.id));
    let agregadas = 0;
    for (const item of importadas) {
      const id = `api-${item.idExterno}`;
      if (existentes.has(id)) continue;
      await this.agregar({ titulo: item.titulo, descripcion: 'Importada desde API externa' }, 'api', id);
      agregadas++;
    }
    return agregadas;
  }

  /** Sube todo lo pendiente (creaciones, ediciones y eliminaciones hechas sin conexión). */
  async sincronizarPendientes(): Promise<void> {
    if (!this.uid) return;
    registro.debug('Sync', `Pendientes: ${this._tareas().filter(x => !x.sincronizada).length} cambios, ${this._eliminacionesPendientes().length} eliminaciones`);
    for (const id of this._eliminacionesPendientes()) await this.borrarRemoto(id);
    for (const t of this._tareas().filter(x => !x.sincronizada)) await this.subir(t);
  }

  /** Combina las tareas del servidor con las locales (gana la modificación más reciente). */
  async fusionar(remotas: Tarea[]): Promise<void> {
    const eliminadas = new Set(this._eliminacionesPendientes());
    const locales = new Map(this._tareas().map(t => [t.id, t]));
    const resultado = new Map<string, Tarea>();

    for (const r of remotas) {
      if (eliminadas.has(r.id)) continue;
      const l = locales.get(r.id);
      resultado.set(r.id, l && !l.sincronizada && l.actualizadaEn > r.actualizadaEn ? l : r);
    }
    // Las locales aún no subidas se conservan; las ya sincronizadas que no vienen
    // del servidor fueron eliminadas desde otro dispositivo.
    for (const l of locales.values()) {
      if (!resultado.has(l.id) && !l.sincronizada) resultado.set(l.id, l);
    }
    this._tareas.set(ordenar([...resultado.values()]));
    await this.persistir();
  }

  // ---------------------------------------------------------------- privados

  private async modificar(id: string, fn: (t: Tarea) => Tarea): Promise<void> {
    let modificada: Tarea | undefined;
    this._tareas.update(lista =>
      lista.map(t => {
        if (t.id !== id) return t;
        modificada = { ...fn(t), actualizadaEn: Date.now(), sincronizada: false };
        return modificada;
      }),
    );
    await this.persistir();
    if (modificada) void this.subir(modificada);
  }

  private async subir(tarea: Tarea): Promise<void> {
    const uid = this.uid;
    if (!uid || !this.enLinea()) return;
    try {
      await this.remoto.guardar(uid, tarea);
      this._tareas.update(lista =>
        lista.map(t =>
          t.id === tarea.id && t.actualizadaEn === tarea.actualizadaEn ? { ...t, sincronizada: true } : t,
        ),
      );
      await this.persistir();
    } catch (e) {
      registro.error('Sync', `No se pudo subir la tarea ${tarea.id}`, e);
      this.errorSync.set('Algunos cambios no se pudieron sincronizar.');
    }
  }

  private async borrarRemoto(id: string): Promise<void> {
    const uid = this.uid;
    if (!uid || !this.enLinea()) return;
    try {
      await this.remoto.eliminar(uid, id);
      this._eliminacionesPendientes.update(ids => ids.filter(x => x !== id));
      await this.persistir();
    } catch (e) {
      registro.error('Sync', `No se pudo eliminar la tarea ${id} en el servidor`, e);
      this.errorSync.set('Algunos cambios no se pudieron sincronizar.');
    }
  }

  /** Dato adicional: consulta la dirección de la ubicación y la agrega a la tarea. */
  private async completarDireccion(id: string): Promise<void> {
    const t = this._tareas().find(x => x.id === id);
    if (!t?.ubicacion || !this.enLinea()) return;
    const direccion = await firstValueFrom(this.api.obtenerDireccion(t.ubicacion.latitud, t.ubicacion.longitud));
    if (direccion) {
      await this.modificar(id, x => ({ ...x, ubicacion: x.ubicacion ? { ...x.ubicacion, direccion } : null }));
    }
  }

  private async persistir(): Promise<void> {
    if (!this.uid) return;
    await this.almacen.guardar(this.uid, {
      tareas: this._tareas(),
      eliminacionesPendientes: this._eliminacionesPendientes(),
    });
  }
}

function ordenar(lista: Tarea[]): Tarea[] {
  return [...lista].sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
}

function generarId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
