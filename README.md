# Mis Tareas — EVU3 (Ionic 8 + Angular 19 + Capacitor 7 + Firebase)

To-Do List con cámara, GPS, almacenamiento local **cifrado**, autenticación y sincronización en tiempo real.
En la EVU3 se agregan: emuladores Android de varias versiones, depuración con DevTools/Logcat,
pruebas con **Jest** (unitarias) y **Appium** (E2E en emulador), auditoría y prueba de penetración.

## Requisitos
- Node.js 20.19+ o 22.12+, Ionic CLI (`npm i -g @ionic/cli`)
- Android Studio (SDK + emuladores). Variable de entorno `ANDROID_HOME` apuntando al SDK
  (Windows: `C:\Users\<usuario>\AppData\Local\Android\Sdk`) y `platform-tools` en el PATH (`adb`).
- JDK 17 o 21 (`JAVA_HOME`), el que trae Android Studio sirve.

## Puesta en marcha
1. `npm install`
2. Firebase: Authentication con *Correo/contraseña*, Firestore creado y **publicar `firestore.rules`**
   (se actualizaron en la EVU3). La configuración web va en `src/environments/environment.ts`.
3. Navegador: `ionic serve` → http://localhost:8100

## 1. Emuladores (Android Studio → Device Manager)
| AVD sugerido | Imagen | Para qué |
|---|---|---|
| Pixel 4 — API 29 | Android 10, Google APIs x86_64 | Versión anterior: sin permiso "Solo esta vez" (llegó en Android 11) |
| Pixel 8 — API 35 | Android 15, Google APIs x86_64 | Versión actual: permisos modernos y selector de fotos |
| Pixel Tablet — API 33 | Android 13 | Pantalla grande (diseño adaptable) |

Cámara: en *Advanced Settings* del AVD, Back camera = **VirtualScene** (o Webcam0).
GPS: en el emulador → `...` (Extended controls) → **Location** → buscar una dirección → *Set location*.
Red: Extended controls → **Cellular** → Data status *Denied* para probar el modo sin conexión.

## 2. Compilar e instalar el APK debug
```powershell
ionic build
npx cap sync android
cd android; .\gradlew.bat assembleDebug; cd ..
adb devices                                  # lista los emuladores encendidos
adb -s emulator-5554 install -r android\app\build\outputs\apk\debug\app-debug.apk
```
(o `npx cap open android` y ▶ Run en Android Studio, eligiendo el emulador).

## 3. Depuración
- **WebView (Angular/Ionic):** Chrome → `chrome://inspect/#devices` → *inspect* bajo "Mis Tareas".
  Consola (filtro `MisTareas`), Network (Firestore, JSONPlaceholder, Nominatim), Application → Local Storage
  (los datos aparecen cifrados `v1:...`) e IndexedDB (clave no extraíble), Performance (marcas `MisTareas: ...`).
- **Logcat (Android Studio):** filtro `tag:Capacitor/Console MisTareas` para los mensajes de la app,
  `tag:Capacitor` para los plugins (cámara/GPS) y `level:error` para fallos.
- **Pruebas:** `npx jest --watch` y, en VS Code, *JavaScript Debug Terminal* + `npx jest <archivo>` para usar puntos de interrupción.

## 4. Pruebas automatizadas
### Jest (unitarias e integración, sin emulador)
```powershell
npm test          # 65 pruebas
npm run test:ci   # con cobertura → coverage/index.html
```
### Appium + WebdriverIO (E2E en el emulador)
```powershell
cd e2e
npm install                  # instala Appium 3 y el driver UiAutomator2 localmente
npm run appium:doctor        # verifica ANDROID_HOME, JAVA_HOME y adb
$env:E2E_EMAIL="prueba@correo.cl"; $env:E2E_CLAVE="clave-del-usuario-de-prueba"
$env:DISPOSITIVO="emulator-5554"; $env:ANDROID_VERSION="15"
npm run e2e                  # login, GPS, cámara y API externa
```
Para otra versión de Android, enciende el otro emulador y cambia `DISPOSITIVO` (ver `adb devices`)
y `ANDROID_VERSION`. Los logs de Appium y las capturas de las pruebas fallidas quedan en `e2e/logs/`.

## 5. Seguridad
```powershell
npm run auditoria   # npm audit de las dependencias de producción
npm run pentest     # prueba de penetración contra Firebase (usa E2E_EMAIL / E2E_CLAVE)
```
- Datos locales cifrados con **AES-GCM 256** (Web Crypto) y clave por usuario no extraíble (IndexedDB).
- Reglas de Firestore: acceso solo al propio `uid`, validación de tipos/largos y lista cerrada de campos.
- Android: `allowBackup="false"`, sin tráfico HTTP sin cifrar, WebView depurable solo en debug.

## Estructura (nuevo en EVU3 ★)
```
src/app/
├── core/plugins.ts                Tokens DI de los plugins de Capacitor (permiten mocks)
├── core/almacen-claves.ts       ★ Claves AES no extraíbles en IndexedDB
├── core/registro.ts             ★ Registro de depuración [MisTareas] + medición de tiempos
├── services/cifrado.service.ts  ★ Cifrado AES-GCM 256
├── services/almacenamiento.service.ts  Preferences (offline) — ahora cifrado
├── services/camara.service.ts / ubicacion.service.ts / tareas.service.ts / ...
src/testing/                     ★ Dobles de prueba para Jest
e2e/                             ★ Appium + WebdriverIO (specs/*.e2e.js)
seguridad/pentest-firestore.mjs  ★ Prueba de penetración automatizada
```
