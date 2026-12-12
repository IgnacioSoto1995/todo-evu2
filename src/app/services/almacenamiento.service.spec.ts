import { TestBed } from '@angular/core/testing';
import { PreferencesPlugin } from '@capacitor/preferences';
import { PREFERENCES } from '../core/plugins';
import { AlmacenamientoService } from './almacenamiento.service';

describe('AlmacenamientoService (Capacitor Preferences)', () => {
  let servicio: AlmacenamientoService;
  let prefs: jasmine.SpyObj<PreferencesPlugin>;

  beforeEach(() => {
    prefs = jasmine.createSpyObj<PreferencesPlugin>('Preferences', ['get', 'set']);
    prefs.set.and.resolveTo();
    TestBed.configureTestingModule({ providers: [{ provide: PREFERENCES, useValue: prefs }] });
    servicio = TestBed.inject(AlmacenamientoService);
  });

  it('guarda el estado en formato JSON bajo una clave por usuario', async () => {
    await servicio.guardar('abc', { tareas: [], eliminacionesPendientes: ['x'] });
    expect(prefs.set).toHaveBeenCalledWith({
      key: 'tareas_abc',
      value: JSON.stringify({ tareas: [], eliminacionesPendientes: ['x'] }),
    });
  });

  it('devuelve un estado vacío si no hay datos', async () => {
    prefs.get.and.resolveTo({ value: null });
    expect(await servicio.cargar('abc')).toEqual({ tareas: [], eliminacionesPendientes: [] });
  });

  it('no falla si los datos guardados están corruptos', async () => {
    prefs.get.and.resolveTo({ value: '{json roto' });
    expect(await servicio.cargar('abc')).toEqual({ tareas: [], eliminacionesPendientes: [] });
  });
});
