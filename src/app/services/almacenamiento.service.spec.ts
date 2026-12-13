import { TestBed } from '@angular/core/testing';
import { PreferencesPlugin } from '@capacitor/preferences';
import { ALMACEN_CLAVES } from '../core/almacen-claves';
import { PREFERENCES } from '../core/plugins';
import { crearAlmacenClavesMemoria } from '../../testing/almacen-claves-memoria';
import { crearMock } from '../../testing/mocks';
import { AlmacenamientoService, EstadoLocal } from './almacenamiento.service';

describe('AlmacenamientoService (Capacitor Preferences + cifrado)', () => {
  let servicio: AlmacenamientoService;
  let prefs: jest.Mocked<PreferencesPlugin>;
  const ESTADO: EstadoLocal = {
    tareas: [{
      id: 't1', titulo: 'Retirar exámenes', descripcion: '', completada: false,
      fechaCreacion: '2026-12-12T10:00:00.000Z', actualizadaEn: 1, origen: 'local', sincronizada: true,
      ubicacion: { latitud: -33.437, longitud: -70.627, precision: 12 },
    }],
    eliminacionesPendientes: ['x'],
  };

  beforeEach(() => {
    prefs = crearMock<PreferencesPlugin>(['get', 'set']);
    prefs.set.mockResolvedValue();
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES, useValue: prefs },
        { provide: ALMACEN_CLAVES, useValue: crearAlmacenClavesMemoria() },
      ],
    });
    servicio = TestBed.inject(AlmacenamientoService);
  });

  const valorGuardado = () => prefs.set.mock.lastCall![0].value;

  it('guarda el estado cifrado bajo una clave por usuario', async () => {
    await servicio.guardar('abc', ESTADO);
    expect(prefs.set.mock.lastCall![0].key).toBe('tareas_abc');
    expect(valorGuardado().startsWith('v1:')).toBe(true);
    expect(valorGuardado()).not.toContain('Retirar');
    expect(valorGuardado()).not.toContain('-33.437');
  });

  it('recupera el estado al volver a cargarlo', async () => {
    await servicio.guardar('abc', ESTADO);
    prefs.get.mockResolvedValue({ value: valorGuardado() });
    expect(await servicio.cargar('abc')).toEqual(ESTADO);
  });

  it('lee datos antiguos sin cifrar (migración desde la EVU2)', async () => {
    prefs.get.mockResolvedValue({ value: JSON.stringify(ESTADO) });
    expect(await servicio.cargar('abc')).toEqual(ESTADO);
  });

  it('devuelve un estado vacío si no hay datos', async () => {
    prefs.get.mockResolvedValue({ value: null });
    expect(await servicio.cargar('abc')).toEqual({ tareas: [], eliminacionesPendientes: [] });
  });

  it('no falla si los datos guardados están corruptos', async () => {
    prefs.get.mockResolvedValue({ value: '{json roto' });
    expect(await servicio.cargar('abc')).toEqual({ tareas: [], eliminacionesPendientes: [] });
  });

  it('descarta datos cifrados que fueron alterados', async () => {
    await servicio.guardar('abc', ESTADO);
    const alterado = valorGuardado().slice(0, -4) + 'AAAA';
    prefs.get.mockResolvedValue({ value: alterado });
    expect(await servicio.cargar('abc')).toEqual({ tareas: [], eliminacionesPendientes: [] });
  });
});
