# Mis Tareas — EVU2 (Ionic 8 + Angular 19 + Capacitor 7 + Firebase)

To-Do List ampliada con cámara, GPS, almacenamiento local, autenticación y sincronización en tiempo real.

## Requisitos
- Node.js 20 o superior, Ionic CLI (`npm i -g @ionic/cli`)
- Android Studio (solo para ejecutar en un teléfono/emulador)

## Puesta en marcha
1. `npm install`
2. Crea un proyecto en https://console.firebase.google.com y:
   - **Authentication** → Método de acceso → habilita *Correo electrónico/contraseña*.
   - **Firestore Database** → Crear base de datos.
   - **Reglas** de Firestore → pega el contenido de `firestore.rules` y publica.
   - **Configuración del proyecto** → *Tus apps* → agrega una app Web y copia `firebaseConfig`
     en `src/environments/environment.ts`.
3. `ionic serve` (o `npm start`) → http://localhost:8100

## Ejecutar en Android (cámara y GPS reales)
```bash
ionic build
npx cap sync android
npx cap open android   # luego ▶ Run en Android Studio
```
Los permisos ya están declarados en `android/app/src/main/AndroidManifest.xml`.

Para iOS (`npx cap add ios`) agrega en `ios/App/App/Info.plist`:
`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` y `NSLocationWhenInUseUsageDescription`.

## Pruebas automatizadas
```bash
npm test          # Karma + Jasmine en Chrome (modo interactivo)
npm run test:ci   # Chrome sin interfaz + reporte de cobertura (coverage/todo-app/index.html)
```
53 pruebas: cámara, GPS, API externa, almacenamiento local, sincronización y autenticación.

## Estructura
```
src/app/
├── core/plugins.ts            Tokens DI de los plugins de Capacitor (permiten mocks en pruebas)
├── core/firebase.ts           Inicialización de Firebase Auth y Firestore
├── guards/auth.guard.ts       Protección de rutas
├── login/                     Inicio de sesión y registro
├── home/                      Lista de tareas, cámara, GPS, importación
├── models/tarea.model.ts      Modelo de datos
└── services/
    ├── camara.service.ts          Cámara + permisos + validación de imagen
    ├── ubicacion.service.ts       GPS + permisos + reintento + validación de coordenadas
    ├── almacenamiento.service.ts  Capacitor Preferences (offline)
    ├── auth.service.ts            Firebase Authentication
    ├── tareas-remotas.service.ts  Firestore (tiempo real)
    ├── api-externa.service.ts     JSONPlaceholder (importar) + Nominatim (dirección)
    └── tareas.service.ts          Lógica offline-first y sincronización
```
