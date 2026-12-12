import { TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { ApiExternaService, TareaImportada } from './api-externa.service';

describe('ApiExternaService (integración con servicios web)', () => {
  let servicio: ApiExternaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ApiExternaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify()); // ninguna solicitud inesperada

  describe('importarTareas', () => {
    it('consulta la API por HTTPS con los parámetros correctos', () => {
      servicio.importarTareas(5).subscribe();
      const req = http.expectOne(r => r.url === environment.apiTareasUrl);
      expect(req.request.method).toBe('GET');
      expect(req.request.url.startsWith('https://')).toBeTrue();
      expect(req.request.params.get('_limit')).toBe('5');
      expect(req.request.params.get('completed')).toBe('false');
      req.flush([]);
    });

    it('limita la cantidad solicitada entre 1 y 20', () => {
      servicio.importarTareas(500).subscribe();
      expect(http.expectOne(r => r.url === environment.apiTareasUrl).request.params.get('_limit')).toBe('20');
      http.match(() => true).forEach(r => r.flush([]));
      servicio.importarTareas(-3).subscribe();
      expect(http.expectOne(r => r.url === environment.apiTareasUrl).request.params.get('_limit')).toBe('1');
    });

    it('transforma la respuesta al modelo de la app', () => {
      let resultado: TareaImportada[] = [];
      servicio.importarTareas(2).subscribe(r => (resultado = r));
      http.expectOne(r => r.url === environment.apiTareasUrl).flush([
        { userId: 1, id: 1, title: 'delectus aut autem', completed: false },
        { userId: 1, id: 2, title: 'quis ut nam facilis', completed: true },
      ]);
      expect(resultado).toEqual([
        { idExterno: 1, titulo: 'delectus aut autem', completada: false },
        { idExterno: 2, titulo: 'quis ut nam facilis', completada: true },
      ]);
    });

    it('descarta elementos inválidos y sanea el texto recibido', () => {
      let resultado: TareaImportada[] = [];
      servicio.importarTareas(5).subscribe(r => (resultado = r));
      http.expectOne(r => r.url === environment.apiTareasUrl).flush([
        { id: 'x', title: 'id no numérico' },
        { id: 3 },
        { id: 4, title: '   ' },
        null,
        { id: 5, title: '<b>Hola</b>\u0007   mundo', completed: false },
        { id: 6, title: 'a'.repeat(100), completed: false },
      ]);
      expect(resultado.length).toBe(2);
      expect(resultado[0].titulo).toBe('Hola mundo');
      expect(resultado[1].titulo.length).toBe(60);
    });

    it('rechaza una respuesta que no es una lista', () => {
      let error = '';
      servicio.importarTareas().subscribe({ error: e => (error = e.message) });
      http.expectOne(r => r.url === environment.apiTareasUrl).flush({ mensaje: 'inesperado' });
      expect(error).toContain('Respuesta inesperada');
    });

    it('reintenta 2 veces ante un error del servidor y luego informa el error', fakeAsync(() => {
      let error = '';
      servicio.importarTareas().subscribe({ error: e => (error = e.message) });

      http.expectOne(r => r.url === environment.apiTareasUrl).flush('', { status: 503, statusText: 'Unavailable' });
      tick(1000);
      http.expectOne(r => r.url === environment.apiTareasUrl).flush('', { status: 503, statusText: 'Unavailable' });
      tick(2000);
      http.expectOne(r => r.url === environment.apiTareasUrl).flush('', { status: 503, statusText: 'Unavailable' });

      expect(error).toBe('La API respondió con un error (503).');
    }));

    it('se recupera si un reintento responde correctamente', fakeAsync(() => {
      let resultado: TareaImportada[] | null = null;
      servicio.importarTareas().subscribe(r => (resultado = r));
      http.expectOne(r => r.url === environment.apiTareasUrl).error(new ProgressEvent('error'));
      tick(1000);
      http.expectOne(r => r.url === environment.apiTareasUrl).flush([{ id: 9, title: 'ok', completed: false }]);
      expect(resultado!.length).toBe(1);
    }));

    it('informa sin conexión cuando la red falla (status 0)', fakeAsync(() => {
      let error = '';
      servicio.importarTareas().subscribe({ error: e => (error = e.message) });
      for (const espera of [1000, 2000, 0]) {
        http.expectOne(r => r.url === environment.apiTareasUrl).error(new ProgressEvent('error'));
        tick(espera);
      }
      expect(error).toBe('Sin conexión con la API externa.');
    }));

    it('cancela la solicitud si la API no responde en 8 segundos', fakeAsync(() => {
      let error = '';
      servicio.importarTareas().subscribe({ error: e => (error = e.message) });
      // 3 intentos que nunca responden (timeout de 8 s cada uno + esperas de reintento)
      tick(8000); tick(1000);
      tick(8000); tick(2000);
      tick(8000);
      http.match(() => true); // solicitudes canceladas
      expect(error).toBe('La API tardó demasiado en responder.');
      flush();
    }));
  });

  describe('obtenerDireccion (dato adicional de cada tarea)', () => {
    it('devuelve la calle, número y comuna', () => {
      let direccion: string | null = null;
      servicio.obtenerDireccion(-33.4378, -70.6273).subscribe(d => (direccion = d));
      const req = http.expectOne(r => r.url === environment.apiGeocodificacionUrl);
      expect(req.request.params.get('lat')).toBe('-33.437800');
      expect(req.request.params.get('accept-language')).toBe('es');
      req.flush({ address: { road: 'Avenida Salvador', house_number: '364', suburb: 'Providencia' } });
      expect(direccion!).toBe('Avenida Salvador 364, Providencia');
    });

    it('usa caché para coordenadas cercanas y no repite la solicitud', () => {
      const resultados: (string | null)[] = [];
      servicio.obtenerDireccion(-33.43781, -70.62734).subscribe(d => resultados.push(d));
      http.expectOne(r => r.url === environment.apiGeocodificacionUrl).flush({ display_name: 'Providencia, Santiago' });
      servicio.obtenerDireccion(-33.43779, -70.62731).subscribe(d => resultados.push(d));
      http.expectNone(r => r.url === environment.apiGeocodificacionUrl);
      expect(resultados).toEqual(['Providencia, Santiago', 'Providencia, Santiago']);
    });

    it('devuelve null si la API falla, sin interrumpir la app', () => {
      let direccion: string | null | undefined;
      servicio.obtenerDireccion(-33.4, -70.6).subscribe(d => (direccion = d));
      http.expectOne(r => r.url === environment.apiGeocodificacionUrl).flush('', { status: 500, statusText: 'Error' });
      expect(direccion).toBeNull();
      // el fallo no queda en caché: se vuelve a consultar
      servicio.obtenerDireccion(-33.4, -70.6).subscribe();
      http.expectOne(r => r.url === environment.apiGeocodificacionUrl).flush({ display_name: 'Santiago' });
    });
  });
});
