/**
 * Configuración del entorno.
 * Reemplaza los valores de firebaseConfig por los de tu proyecto:
 * Consola de Firebase → Configuración del proyecto → Tus apps → App web.
 */
export const environment = {
  production: false,
  firebaseConfig: {
    apiKey: 'AIzaSyDyQ93EzGZYcEptJAUYCXj4Pswpqni3Pqg',
    authDomain: 'todo-evu2.firebaseapp.com',
    projectId: 'todo-evu2',
    storageBucket: 'todo-evu2.firebasestorage.app',
    messagingSenderId: '423724413995',
    appId: '1:423724413995:web:a4c35e0802c767e9d6a66e',
  },
  /** API externa desde la que se importan tareas. */
  apiTareasUrl: 'https://jsonplaceholder.typicode.com/todos',
  /** API de geocodificación inversa (obtiene la dirección a partir de las coordenadas). */
  apiGeocodificacionUrl: 'https://nominatim.openstreetmap.org/reverse',
};
