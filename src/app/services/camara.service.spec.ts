import { TestBed } from '@angular/core/testing';
import { CameraPlugin, CameraSource } from '@capacitor/camera';
import { CAMERA } from '../core/plugins';
import { CamaraService, MAX_BYTES_FOTO } from './camara.service';

/** Imagen JPEG mínima válida (1x1 px) en formato data URL. */
const FOTO_VALIDA =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';

describe('CamaraService (periférico: cámara)', () => {
  let servicio: CamaraService;
  let camara: jasmine.SpyObj<CameraPlugin>;

  beforeEach(() => {
    camara = jasmine.createSpyObj<CameraPlugin>('Camera', ['checkPermissions', 'requestPermissions', 'getPhoto']);
    TestBed.configureTestingModule({ providers: [{ provide: CAMERA, useValue: camara }] });
    servicio = TestBed.inject(CamaraService);
  });

  it('captura una foto cuando el permiso ya está concedido', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.and.resolveTo({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(r.ok).toBeTrue();
    if (r.ok) {
      expect(r.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
      expect(r.bytes).toBeGreaterThan(0);
    }
    expect(camara.requestPermissions).not.toHaveBeenCalled();
  });

  it('usa compresión, redimensiona y no guarda copias en la galería', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.and.resolveTo({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    await servicio.tomarFoto('camara');

    const opciones = camara.getPhoto.calls.mostRecent().args[0];
    expect(opciones.source).toBe(CameraSource.Camera);
    expect(opciones.quality).toBeLessThanOrEqual(70);
    expect(opciones.width).toBe(1024);
    expect(opciones.saveToGallery).toBeFalse();
  });

  it('usa la galería como fuente cuando se solicita', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'prompt', photos: 'granted' });
    camara.getPhoto.and.resolveTo({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    await servicio.tomarFoto('galeria');

    expect(camara.getPhoto.calls.mostRecent().args[0].source).toBe(CameraSource.Photos);
  });

  it('solicita el permiso solo cuando su estado es "prompt"', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'prompt', photos: 'prompt' });
    camara.requestPermissions.and.resolveTo({ camera: 'granted', photos: 'prompt' });
    camara.getPhoto.and.resolveTo({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(camara.requestPermissions).toHaveBeenCalledOnceWith({ permissions: ['camera'] });
    expect(r.ok).toBeTrue();
  });

  it('no abre la cámara si el permiso está denegado', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'denied', photos: 'denied' });

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'denegado' }));
    expect(camara.getPhoto).not.toHaveBeenCalled();
  });

  it('informa "denegado" si el usuario rechaza el diálogo del sistema', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'prompt', photos: 'prompt' });
    camara.requestPermissions.and.resolveTo({ camera: 'denied', photos: 'prompt' });

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'denegado' }));
    expect(camara.getPhoto).not.toHaveBeenCalled();
  });

  it('trata la cancelación del usuario sin mostrarla como error', async () => {
    camara.checkPermissions.and.resolveTo({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.and.rejectWith(new Error('User cancelled photos app'));

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'cancelado' }));
  });

  it('funciona en navegadores sin Permissions API (fallback a "prompt")', async () => {
    camara.checkPermissions.and.rejectWith(new Error('Permissions API not available'));
    camara.requestPermissions.and.rejectWith(new Error('Not implemented on web.'));
    camara.getPhoto.and.resolveTo({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(r.ok).toBeTrue();
  });

  it('comprime imágenes grandes de la galería (caso navegador)', async () => {
    // Imagen de 4000x3000 px con ruido: sin comprimir supera ampliamente el límite.
    const lienzo = document.createElement('canvas');
    lienzo.width = 4000;
    lienzo.height = 3000;
    const ctx = lienzo.getContext('2d')!;
    const datos = ctx.createImageData(4000, 3000);
    for (let i = 0; i < datos.data.length; i++) datos.data[i] = (i * 7919) % 256;
    ctx.putImageData(datos, 0, 0);
    const original = lienzo.toDataURL('image/png');
    expect(original.length).toBeGreaterThan(MAX_BYTES_FOTO);

    camara.checkPermissions.and.resolveTo({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.and.resolveTo({ dataUrl: original, format: 'png', saved: false });

    const r = await servicio.tomarFoto('galeria');

    expect(r.ok).toBeTrue();
    if (r.ok) {
      expect(r.bytes).toBeLessThanOrEqual(MAX_BYTES_FOTO);
      const img = new Image();
      await new Promise(res => { img.onload = res; img.src = r.dataUrl; });
      expect(img.naturalWidth).toBe(1024);
      expect(img.naturalHeight).toBe(768);
    }
  });

  it('rechaza datos que no son una imagen válida', () => {
    expect(servicio.validar(undefined).ok).toBeFalse();
    expect(servicio.validar('data:text/html;base64,PHNjcmlwdD4=').ok).toBeFalse();
    expect(servicio.validar('no-es-una-imagen').ok).toBeFalse();
  });

  it('rechaza imágenes que superan el tamaño máximo', () => {
    const grande = 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil((MAX_BYTES_FOTO + 10) * 4 / 3));
    const r = servicio.validar(grande);
    expect(r).toEqual(jasmine.objectContaining({ ok: false, motivo: 'invalida' }));
  });

  it('calcula correctamente el tamaño en bytes de la imagen', () => {
    // "AAAA" en base64 = 3 bytes; "AA==" = 1 byte
    const r1 = servicio.validar('data:image/png;base64,AAAA');
    const r2 = servicio.validar('data:image/png;base64,AA==');
    expect(r1.ok && r1.bytes).toBe(3);
    expect(r2.ok && r2.bytes).toBe(1);
  });
});
