import { TestBed } from '@angular/core/testing';
import { CameraPlugin, CameraSource } from '@capacitor/camera';
import { CAMERA } from '../core/plugins';
import { CamaraService, MAX_BYTES_FOTO, TIEMPO_MAX_DECODIFICAR_MS } from './camara.service';
import { crearMock } from '../../testing/mocks';

/** Imagen JPEG mínima válida (1x1 px) en formato data URL. */
const FOTO_VALIDA =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';

describe('CamaraService (periférico: cámara)', () => {
  let servicio: CamaraService;
  let camara: jest.Mocked<CameraPlugin>;

  beforeEach(() => {
    camara = crearMock<CameraPlugin>(['checkPermissions', 'requestPermissions', 'getPhoto']);
    TestBed.configureTestingModule({ providers: [{ provide: CAMERA, useValue: camara }] });
    servicio = TestBed.inject(CamaraService);
    // jsdom no decodifica imágenes ni dibuja en canvas: la compresión se prueba por separado
    // con un canvas simulado; en el resto de los casos se deja pasar la imagen tal cual.
    jest.spyOn(servicio, 'comprimir').mockImplementation(async dataUrl => dataUrl);
  });

  afterEach(() => jest.restoreAllMocks());

  it('captura una foto cuando el permiso ya está concedido', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.mockResolvedValue({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
      expect(r.bytes).toBeGreaterThan(0);
    }
    expect(camara.requestPermissions).not.toHaveBeenCalled();
  });

  it('usa compresión, redimensiona y no guarda copias en la galería', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.mockResolvedValue({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    await servicio.tomarFoto('camara');

    const opciones = camara.getPhoto.mock.lastCall![0];
    expect(opciones.source).toBe(CameraSource.Camera);
    expect(opciones.quality).toBeLessThanOrEqual(70);
    expect(opciones.width).toBe(1024);
    expect(opciones.saveToGallery).toBe(false);
  });

  it('usa la galería como fuente cuando se solicita', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'prompt', photos: 'granted' });
    camara.getPhoto.mockResolvedValue({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    await servicio.tomarFoto('galeria');

    expect(camara.getPhoto.mock.lastCall![0].source).toBe(CameraSource.Photos);
  });

  it('solicita el permiso solo cuando su estado es "prompt"', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'prompt', photos: 'prompt' });
    camara.requestPermissions.mockResolvedValue({ camera: 'granted', photos: 'prompt' });
    camara.getPhoto.mockResolvedValue({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(camara.requestPermissions).toHaveBeenCalledTimes(1);
    expect(camara.requestPermissions).toHaveBeenCalledWith({ permissions: ['camera'] });
    expect(r.ok).toBe(true);
  });

  it('no abre la cámara si el permiso está denegado', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'denied', photos: 'denied' });

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(expect.objectContaining({ ok: false, motivo: 'denegado' }));
    expect(camara.getPhoto).not.toHaveBeenCalled();
  });

  it('informa "denegado" si el usuario rechaza el diálogo del sistema', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'prompt', photos: 'prompt' });
    camara.requestPermissions.mockResolvedValue({ camera: 'denied', photos: 'prompt' });

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(expect.objectContaining({ ok: false, motivo: 'denegado' }));
    expect(camara.getPhoto).not.toHaveBeenCalled();
  });

  it('trata la cancelación del usuario sin mostrarla como error', async () => {
    camara.checkPermissions.mockResolvedValue({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.mockRejectedValue(new Error('User cancelled photos app'));

    const r = await servicio.tomarFoto('camara');

    expect(r).toEqual(expect.objectContaining({ ok: false, motivo: 'cancelado' }));
  });

  it('funciona en navegadores sin Permissions API (fallback a "prompt")', async () => {
    camara.checkPermissions.mockRejectedValue(new Error('Permissions API not available'));
    camara.requestPermissions.mockRejectedValue(new Error('Not implemented on web.'));
    camara.getPhoto.mockResolvedValue({ dataUrl: FOTO_VALIDA, format: 'jpeg', saved: false });

    const r = await servicio.tomarFoto('camara');

    expect(r.ok).toBe(true);
  });

  it('comprime imágenes grandes de la galería a 1024 px de ancho (JPEG 60 %)', async () => {
    (servicio.comprimir as jest.Mock).mockRestore();
    // Imagen simulada de 4000x3000 px que se carga correctamente.
    const ImagenOriginal = globalThis.Image;
    class ImagenFalsa {
      naturalWidth = 4000;
      naturalHeight = 3000;
      onload: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      set src(_v: string) { setTimeout(() => this.onload?.()); }
    }
    (globalThis as any).Image = ImagenFalsa;
    // Canvas simulado: registra el tamaño y la calidad con que se recodifica.
    const ctx = { fillStyle: '', fillRect: jest.fn(), drawImage: jest.fn() };
    const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: jest.fn(() => FOTO_VALIDA) };
    const crearOriginal = document.createElement.bind(document);
    jest.spyOn(document, 'createElement').mockImplementation(
      (tag: string) => (tag === 'canvas' ? canvas : crearOriginal(tag)) as any,
    );

    camara.checkPermissions.mockResolvedValue({ camera: 'granted', photos: 'granted' });
    camara.getPhoto.mockResolvedValue({ dataUrl: 'data:image/png;base64,AAAA', format: 'png', saved: false });

    const r = await servicio.tomarFoto('galeria');
    (globalThis as any).Image = ImagenOriginal;

    expect(r.ok).toBe(true);
    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(768); // mantiene la proporción 4:3
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.6);
    if (r.ok) expect(r.bytes).toBeLessThanOrEqual(MAX_BYTES_FOTO);
  });

  it('no se queda colgada si la imagen nunca termina de cargar', async () => {
    (servicio.comprimir as jest.Mock).mockRestore();
    jest.useFakeTimers();
    const ImagenOriginal = globalThis.Image;
    (globalThis as any).Image = class { onload = null; onerror = null; src = ''; };

    const promesa = servicio.comprimir('data:image/png;base64,AAAA');
    jest.advanceTimersByTime(TIEMPO_MAX_DECODIFICAR_MS + 1);

    // Devuelve la imagen original para que luego la validación decida.
    await expect(promesa).resolves.toBe('data:image/png;base64,AAAA');
    (globalThis as any).Image = ImagenOriginal;
    jest.useRealTimers();
  });

  it('rechaza datos que no son una imagen válida', () => {
    expect(servicio.validar(undefined).ok).toBe(false);
    expect(servicio.validar('data:text/html;base64,PHNjcmlwdD4=').ok).toBe(false);
    expect(servicio.validar('no-es-una-imagen').ok).toBe(false);
  });

  it('rechaza imágenes que superan el tamaño máximo', () => {
    const grande = 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil((MAX_BYTES_FOTO + 10) * 4 / 3));
    const r = servicio.validar(grande);
    expect(r).toEqual(expect.objectContaining({ ok: false, motivo: 'invalida' }));
  });

  it('calcula correctamente el tamaño en bytes de la imagen', () => {
    // "AAAA" en base64 = 3 bytes; "AA==" = 1 byte
    const r1 = servicio.validar('data:image/png;base64,AAAA');
    const r2 = servicio.validar('data:image/png;base64,AA==');
    expect(r1.ok && r1.bytes).toBe(3);
    expect(r2.ok && r2.bytes).toBe(1);
  });
});
