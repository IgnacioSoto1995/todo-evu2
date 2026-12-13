import { TestBed } from '@angular/core/testing';
import { ALMACEN_CLAVES } from '../core/almacen-claves';
import { crearAlmacenClavesMemoria } from '../../testing/almacen-claves-memoria';
import { CifradoService, PREFIJO_CIFRADO } from './cifrado.service';

describe('CifradoService (seguridad: AES-GCM 256)', () => {
  let servicio: CifradoService;
  let almacen: ReturnType<typeof crearAlmacenClavesMemoria>;
  const SECRETO = JSON.stringify({ titulo: 'Control médico', ubicacion: { latitud: -33.43, longitud: -70.62 } });

  beforeEach(() => {
    almacen = crearAlmacenClavesMemoria();
    TestBed.configureTestingModule({ providers: [{ provide: ALMACEN_CLAVES, useValue: almacen }] });
    servicio = TestBed.inject(CifradoService);
  });

  it('cifra y descifra recuperando exactamente el texto original', async () => {
    const cifrado = await servicio.cifrar('u1', SECRETO);
    expect(await servicio.descifrar('u1', cifrado)).toBe(SECRETO);
  });

  it('el texto cifrado no revela el contenido', async () => {
    const cifrado = await servicio.cifrar('u1', SECRETO);
    expect(cifrado.startsWith(PREFIJO_CIFRADO)).toBe(true);
    expect(cifrado).not.toContain('Control');
    expect(cifrado).not.toContain('-33.43');
  });

  it('usa un IV aleatorio: el mismo texto produce resultados distintos', async () => {
    const a = await servicio.cifrar('u1', SECRETO);
    const b = await servicio.cifrar('u1', SECRETO);
    expect(a).not.toBe(b);
  });

  it('detecta datos alterados (integridad de AES-GCM)', async () => {
    const cifrado = await servicio.cifrar('u1', SECRETO);
    const alterado = cifrado.slice(0, -6) + (cifrado.endsWith('A') ? 'B' : 'A') + cifrado.slice(-5);
    await expect(servicio.descifrar('u1', alterado)).rejects.toBeDefined();
  });

  it('un usuario no puede descifrar los datos de otro', async () => {
    const deU1 = await servicio.cifrar('u1', SECRETO);
    await expect(servicio.descifrar('u2', deU1)).rejects.toBeDefined();
  });

  it('crea una clave por usuario, no extraíble, y la reutiliza', async () => {
    await servicio.cifrar('u1', 'a');
    await servicio.cifrar('u1', 'b');
    await servicio.cifrar('u2', 'c');
    expect(almacen.claves.size).toBe(2);
    const clave = almacen.claves.get('tareas_u1')!;
    expect(clave.extractable).toBe(false);
    expect(clave.algorithm).toEqual(expect.objectContaining({ name: 'AES-GCM', length: 256 }));
  });

  it('rechaza textos que no tienen el formato cifrado', async () => {
    await expect(servicio.descifrar('u1', '{"tareas":[]}')).rejects.toThrow('formato-desconocido');
  });
});
