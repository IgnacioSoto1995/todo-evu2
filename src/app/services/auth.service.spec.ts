import { mensajeErrorAuth } from './auth.service';

describe('mensajeErrorAuth (seguridad en la autenticación)', () => {
  it('no revela si el correo existe ante credenciales incorrectas', () => {
    const mensaje = 'Correo o contraseña incorrectos.';
    expect(mensajeErrorAuth({ code: 'auth/user-not-found' })).toBe(mensaje);
    expect(mensajeErrorAuth({ code: 'auth/wrong-password' })).toBe(mensaje);
    expect(mensajeErrorAuth({ code: 'auth/invalid-credential' })).toBe(mensaje);
  });

  it('traduce los errores conocidos de Firebase', () => {
    expect(mensajeErrorAuth({ code: 'auth/email-already-in-use' })).toContain('Ya existe');
    expect(mensajeErrorAuth({ code: 'auth/too-many-requests' })).toContain('Demasiados intentos');
    expect(mensajeErrorAuth({ code: 'auth/network-request-failed' })).toContain('Sin conexión');
  });

  it('usa un mensaje genérico para errores desconocidos (sin detalles internos)', () => {
    expect(mensajeErrorAuth(new Error('stack interno'))).toBe('No se pudo completar la operación. Inténtalo nuevamente.');
  });
});
