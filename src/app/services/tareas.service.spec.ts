import { TestBed } from '@angular/core/testing';
import { NetworkPlugin } from '@capacitor/network';
import { PreferencesPlugin } from '@capacitor/preferences';
import { of } from 'rxjs';
import { ALMACEN_CLAVES } from '../core/almacen-claves';
import { NETWORK, PREFERENCES } from '../core/plugins';
import { crearAlmacenClavesMemoria } from '../../testing/almacen-claves-memoria';
import { AlmacenamientoService } from './almacenamiento.service';
import { Tarea } from '../models/tarea.model';
import { ApiExternaService } from './api-externa.service';
import { TareasRemotasService } from './tareas-remotas.service';
import { TareasService } from './tareas.service';
import { crearMock } from '../../testing/mocks';

/** Preferences en memoria (sustituye al almacenamiento del dispositivo). */
function crearPreferencesFalso() {
  const datos = new Map<string, string>();
  return {
    datos,
    plugin: {
      get: async ({ key }: { key: string }) => ({ value: datos.get(key) ?? null }),
      set: async ({ key, value }: { key: string; value: string }) => void datos.set(key, value),
    } as unknown as PreferencesPlugin,
  };
}

/** Plugin Network falso que permite simular la pérdida y recuperación de la conexión. */
function crearRedFalsa(conectado: boolean) {
  let oyente: ((s: { connected: boolean }) => void) | undefined;
  return {
    cambiar: (c: boolean) => oyente?.({ connected: c }),
    plugin: {
      getStatus: async () => ({ connected: conectado, connectionType: conectado ? 'wifi' : 'none' }),
      addListener: async (_e: string, fn: (s: { connected: boolean }) => void) => {
        oyente = fn;
        return { remove: async () => (oyente = undefined) };
      },
    } as unknown as NetworkPlugin,
  };
}

const esperar = () => new Promise(r => setTimeout(r, 0));

describe('TareasService (almacenamiento local + sincronización)', () => {
  let servicio: TareasService;
  let remoto: jest.Mocked<TareasRemotasService>;
  let api: jest.Mocked<ApiExternaService>;
  let prefs: ReturnType<typeof crearPreferencesFalso>;
  let red: ReturnType<typeof crearRedFalsa>;
  let emitirRemoto: (t: Tarea[]) => void;

  function configurar(conectado = true) {
    prefs = crearPreferencesFalso();
    red = crearRedFalsa(conectado);
    remoto = crearMock<TareasRemotasService>(['escuchar', 'guardar', 'eliminar']);
    remoto.escuchar.mockImplementation((_uid, alCambiar) => {
      emitirRemoto = alCambiar;
      return () => undefined;
    });
    remoto.guardar.mockResolvedValue();
    remoto.eliminar.mockResolvedValue();
    api = crearMock<ApiExternaService>(['obtenerDireccion', 'importarTareas']);
    api.obtenerDireccion.mockReturnValue(of('Avenida Salvador 364, Providencia'));

    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES, useValue: prefs.plugin },
        { provide: ALMACEN_CLAVES, useValue: crearAlmacenClavesMemoria() },
        { provide: NETWORK, useValue: red.plugin },
        { provide: TareasRemotasService, useValue: remoto },
        { provide: ApiExternaService, useValue: api },
      ],
    });
    servicio = TestBed.inject(TareasService);
  }

  /** Lo guardado en el dispositivo está cifrado: se lee a través del servicio. */
  const guardadoLocal = () => TestBed.inject(AlmacenamientoService).cargar('u1');

  it('guarda la tarea en el dispositivo y la sincroniza con el servidor', async () => {
    configurar(true);
    await servicio.iniciar('u1');

    const t = await servicio.agregar({ titulo: '  Comprar pan ', descripcion: '' });
    await esperar();

    expect(t.titulo).toBe('Comprar pan');
    expect((await guardadoLocal()).tareas[0].id).toBe(t.id);
    expect(remoto.guardar).toHaveBeenCalledWith('u1', expect.objectContaining({ id: t.id }));
    expect(servicio.tareas()[0].sincronizada).toBe(true);
    expect(servicio.estadoSync()).toBe('sincronizado');
  });

  it('adjunta foto y ubicación, y completa la dirección con la API', async () => {
    configurar(true);
    await servicio.iniciar('u1');

    await servicio.agregar({
      titulo: 'Con periféricos', descripcion: '', foto: 'data:image/jpeg;base64,AAAA',
      ubicacion: { latitud: -33.4378, longitud: -70.6273, precision: 10 },
    });
    await esperar();

    const t = servicio.tareas()[0];
    expect(t.foto).toContain('data:image/jpeg');
    expect(api.obtenerDireccion).toHaveBeenCalledWith(-33.4378, -70.6273);
    expect(t.ubicacion?.direccion).toBe('Avenida Salvador 364, Providencia');
  });

  it('sin conexión guarda localmente y sube los cambios al reconectar', async () => {
    configurar(false);
    await servicio.iniciar('u1');

    await servicio.agregar({ titulo: 'Offline', descripcion: '' });
    await esperar();
    expect(remoto.guardar).not.toHaveBeenCalled();
    expect(servicio.estadoSync()).toBe('sin-conexion');
    expect((await guardadoLocal()).tareas[0].sincronizada).toBe(false);

    red.cambiar(true);
    await esperar();
    await esperar();
    expect(remoto.guardar).toHaveBeenCalledTimes(1);
    expect(servicio.estadoSync()).toBe('sincronizado');
  });

  it('las eliminaciones sin conexión quedan en cola hasta reconectar', async () => {
    configurar(false);
    await servicio.iniciar('u1');
    const t = await servicio.agregar({ titulo: 'Borrar', descripcion: '' });

    await servicio.eliminar(t.id);
    expect((await guardadoLocal()).eliminacionesPendientes).toEqual([t.id]);

    red.cambiar(true);
    await esperar();
    await esperar();
    expect(remoto.eliminar).toHaveBeenCalledWith('u1', t.id);
    expect((await guardadoLocal()).eliminacionesPendientes).toEqual([]);
  });

  it('marca error de sincronización si el servidor rechaza la escritura', async () => {
    configurar(true);
    remoto.guardar.mockRejectedValue(new Error('permission-denied'));
    await servicio.iniciar('u1');

    await servicio.agregar({ titulo: 'Falla', descripcion: '' });
    await esperar();

    expect(servicio.tareas()[0].sincronizada).toBe(false);
    expect(servicio.estadoSync()).toBe('error');
  });

  it('recupera las tareas guardadas al volver a abrir la app', async () => {
    configurar(false);
    await servicio.iniciar('u1');
    await servicio.agregar({ titulo: 'Persistente', descripcion: '' });
    await servicio.detener();
    expect(servicio.total()).toBe(0);

    await servicio.iniciar('u1');
    expect(servicio.tareas()[0].titulo).toBe('Persistente');
  });

  it('mantiene separadas las tareas de cada usuario', async () => {
    configurar(false);
    await servicio.iniciar('u1');
    await servicio.agregar({ titulo: 'De u1', descripcion: '' });
    await servicio.iniciar('u2');
    expect(servicio.total()).toBe(0);
  });

  describe('sincronización en tiempo real (fusión)', () => {
    const base: Tarea = {
      id: 'a', titulo: 'Remota', descripcion: '', completada: false,
      fechaCreacion: '2026-11-20T10:00:00.000Z', actualizadaEn: 1000, origen: 'local', sincronizada: true,
    };

    it('muestra las tareas que llegan desde otro dispositivo', async () => {
      configurar(true);
      await servicio.iniciar('u1');
      emitirRemoto([base]);
      await esperar();
      expect(servicio.tareas().map(t => t.titulo)).toEqual(['Remota']);
    });

    it('gana el cambio local si es más reciente que el del servidor', async () => {
      configurar(false);
      await servicio.iniciar('u1');
      emitirRemoto([base]);
      await esperar();
      await servicio.editar('a', { titulo: 'Editada offline' });

      emitirRemoto([{ ...base, titulo: 'Versión antigua', actualizadaEn: 500 }]);
      await esperar();
      expect(servicio.tareas()[0].titulo).toBe('Editada offline');
    });

    it('gana el servidor si su cambio es más reciente', async () => {
      configurar(true);
      await servicio.iniciar('u1');
      emitirRemoto([base]);
      await esperar();
      emitirRemoto([{ ...base, titulo: 'Cambiada en otro equipo', actualizadaEn: Date.now() + 10000 }]);
      await esperar();
      expect(servicio.tareas()[0].titulo).toBe('Cambiada en otro equipo');
    });

    it('quita las tareas eliminadas desde otro dispositivo', async () => {
      configurar(true);
      await servicio.iniciar('u1');
      emitirRemoto([base]);
      await esperar();
      emitirRemoto([]);
      await esperar();
      expect(servicio.total()).toBe(0);
    });
  });

  it('importa tareas de la API sin duplicarlas', async () => {
    configurar(true);
    await servicio.iniciar('u1');
    const lote = [
      { idExterno: 1, titulo: 'Uno', completada: false },
      { idExterno: 2, titulo: 'Dos', completada: false },
    ];
    expect(await servicio.importar(lote)).toBe(2);
    expect(await servicio.importar(lote)).toBe(0);
    expect(servicio.total()).toBe(2);
    expect(servicio.tareas().every(t => t.origen === 'api')).toBe(true);
  });
});
