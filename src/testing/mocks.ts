/**
 * Crea un doble de prueba (mock) con los métodos indicados, cada uno como jest.fn().
 * Equivale a jasmine.createSpyObj y permite simular el comportamiento de los plugins
 * de Capacitor (cámara, GPS, Preferences, Network) y de los servicios remotos.
 */
export function crearMock<T>(metodos: (keyof T)[]): jest.Mocked<T> {
  const mock: Partial<Record<keyof T, jest.Mock>> = {};
  for (const m of metodos) mock[m] = jest.fn();
  return mock as unknown as jest.Mocked<T>;
}
