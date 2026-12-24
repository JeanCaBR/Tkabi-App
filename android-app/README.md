# Tkabi App para Android

La app usa las mismas páginas de la web (carpeta superior) más una parte propia de Android. La web no se modifica: `scripts/preparar.mjs` hace una copia y le aplica los ajustes. Si la web cambia y un ajuste ya no calza, la construcción se detiene y dice cuál.

| Archivo | Para qué |
|---|---|
| `scripts/preparar.mjs` | Copia la web a `www/` y aplica los ajustes |
| `nativo/tkabi-nativo.js` | Puente entre las páginas y Android |
| `android/app/src/main/java/com/tkabi/app/TrackService.java` | Graba el track con la pantalla bloqueada |
| `android/app/src/main/java/com/tkabi/app/TkabiNativoPlugin.java` | Descargas, compartir, PDF, control del track |
| `android/app/src/main/java/com/tkabi/app/MainActivity.java` | Pantalla de la app y botón Atrás |

## Probar en el teléfono

Cada cambio en la rama `android` construye la app en GitHub. En el teléfono: **Releases → Tkabi Prueba (Android) → Tkabi-Prueba.apk**, y permitir la instalación desde el navegador. Una versión nueva se instala encima y conserva los datos.

«Tkabi Prueba» (`com.tkabi.app.prueba`) y la versión de la Play Store (`com.tkabi.app`) son apps distintas para Android y pueden estar juntas en el teléfono. `prueba.jks` es una clave pública que solo firma la de prueba. **La clave de la Play Store nunca se guarda en el repositorio.**

## No cambiar después de publicar

- `appId` (`com.tkabi.app`): identifica la app en la Play Store.
- `server.hostname`: los datos guardados en el teléfono dependen de esa dirección.

## Pendiente

- Registrar en Firebase la huella SHA-1 de la clave de la Play Store para `com.tkabi.app` (el ingreso con Google la necesita).
- Agregar `com.tkabi.app` con la huella SHA-256 de la clave de la Play Store a `.well-known/assetlinks.json` (repositorio `jeancabr.github.io`), para que los enlaces y QR abran también la app de la tienda.
- Firma y paquete `.aab` para la Play Store.
- Política de privacidad y eliminación de cuenta, que exige Google Play.
