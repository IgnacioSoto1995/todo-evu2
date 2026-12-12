import { TestBed } from '@angular/core/testing';
import { GeolocationPlugin, Position } from '@capacitor/geolocation';
import { GEOLOCATION } from '../core/plugins';
import { UMBRAL_PRECISION_M, UbicacionService } from './ubicacion.service';

function posicion(latitude: number, longitude: number, accuracy: number): Position {
  return {
    timestamp: Date.now(),
    coords: { latitude, longitude, accuracy, altitudeAccuracy: null, altitude: null, speed: null, heading: null },
  };
}

// Coordenadas de referencia: Hospital del Salvador, Providencia (Santiago).
const LAT = -33.437812;
const LNG = -70.627345;

describe('UbicacionService (periférico: GPS)', () => {
  let servicio: UbicacionService;
  let gps: jasmine.SpyObj<GeolocationPlugin>;

  beforeEach(() => {
    gps = jasmine.createSpyObj<GeolocationPlugin>('Geolocation', [
      'checkPermissions', 'requestPermissions', 'getCurrentPosition',
    ]);
    gps.checkPermissions.and.resolveTo({ location: 'granted', coarseLocation: 'granted' });
    TestBed.configureTestingModule({ providers: [{ provide: GEOLOCATION, useValue: gps }] });
    servicio = TestBed.inject(UbicacionService);
  });

  it('obtiene coordenadas precisas con GPS de alta precisión', async () => {
    gps.getCurrentPosition.and.resolveTo(posicion(LAT, LNG, 12.4));

    const r = await servicio.obtenerUbicacion();

    expect(r.ok).toBeTrue();
    if (r.ok) {
      expect(r.coordenadas.latitud).toBeCloseTo(LAT, 6);
      expect(r.coordenadas.longitud).toBeCloseTo(LNG, 6);
      expect(r.coordenadas.precision).toBe(12);
      expect(r.coordenadas.precisionBaja).toBeFalse();
    }
    expect(gps.getCurrentPosition.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ enableHighAccuracy: true, timeout: 10000 }),
    );
  });

  it('redondea las coordenadas a 6 decimales (~0,1 m)', async () => {
    gps.getCurrentPosition.and.resolveTo(posicion(-33.43781234567, -70.62734598765, 5));
    const r = await servicio.obtenerUbicacion();
    expect(r.ok && r.coordenadas.latitud).toBe(-33.437812);
    expect(r.ok && r.coordenadas.longitud).toBe(-70.627346);
  });

  it(`marca como baja precisión las lecturas peores a ${UMBRAL_PRECISION_M} m`, async () => {
    gps.getCurrentPosition.and.resolveTo(posicion(LAT, LNG, 850));
    const r = await servicio.obtenerUbicacion();
    expect(r.ok && r.coordenadas.precisionBaja).toBeTrue();
  });

  it('reintenta con baja precisión cuando el GPS supera el tiempo de espera', async () => {
    gps.getCurrentPosition.and.returnValues(
      Promise.reject({ code: 3, message: 'Timeout expired' }),
      Promise.resolve(posicion(LAT, LNG, 60)),
    );

    const r = await servicio.obtenerUbicacion();

    expect(gps.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(gps.getCurrentPosition.calls.argsFor(1)[0]?.enableHighAccuracy).toBeFalse();
    expect(r.ok).toBeTrue();
  });

  it('informa "tiempo" si también falla el segundo intento', async () => {
    gps.getCurrentPosition.and.rejectWith({ code: 3, message: 'Timeout expired' });
    const r = await servicio.obtenerUbicacion();
    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'tiempo' }));
  });

  it('no consulta el GPS si el permiso está denegado', async () => {
    gps.checkPermissions.and.resolveTo({ location: 'denied', coarseLocation: 'denied' });

    const r = await servicio.obtenerUbicacion();

    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'denegado' }));
    expect(gps.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('solicita el permiso cuando aún no se ha decidido', async () => {
    gps.checkPermissions.and.resolveTo({ location: 'prompt', coarseLocation: 'prompt' });
    gps.requestPermissions.and.resolveTo({ location: 'granted', coarseLocation: 'granted' });
    gps.getCurrentPosition.and.resolveTo(posicion(LAT, LNG, 10));

    const r = await servicio.obtenerUbicacion();

    expect(gps.requestPermissions).toHaveBeenCalledOnceWith({ permissions: ['location'] });
    expect(r.ok).toBeTrue();
  });

  it('detecta el error de permiso del navegador (código 1)', async () => {
    gps.getCurrentPosition.and.rejectWith({ code: 1, message: 'User denied Geolocation' });
    const r = await servicio.obtenerUbicacion();
    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'denegado' }));
  });

  it('informa "no-disponible" cuando el GPS está apagado', async () => {
    gps.getCurrentPosition.and.rejectWith(new Error('location disabled'));
    const r = await servicio.obtenerUbicacion();
    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'no-disponible' }));
  });

  describe('validación de precisión de datos', () => {
    it('acepta coordenadas dentro de los rangos geográficos', () => {
      expect(servicio.validar(LAT, LNG, 10).ok).toBeTrue();
      expect(servicio.validar(90, 180, 0).ok).toBeTrue();
      expect(servicio.validar(-90, -180, 0).ok).toBeTrue();
    });

    it('rechaza latitudes y longitudes fuera de rango', () => {
      expect(servicio.validar(91, LNG, 10).ok).toBeFalse();
      expect(servicio.validar(LAT, -181, 10).ok).toBeFalse();
    });

    it('rechaza valores no numéricos, precisión negativa y la lectura nula 0,0', () => {
      expect(servicio.validar(NaN, LNG, 10).ok).toBeFalse();
      expect(servicio.validar(LAT, Infinity, 10).ok).toBeFalse();
      expect(servicio.validar(LAT, LNG, -1).ok).toBeFalse();
      expect(servicio.validar(0, 0, 10).ok).toBeFalse();
    });
  });
});
