# FUZZ

Marketplace de instrumentos usados para Argentina, con swipe para descubrir, canje por saldo y compra protegida.
Hecho con Expo (SDK 58) + React Native: un solo código para iOS y Android.

## Correr

```bash
npm install
npx expo start          # escaneá el QR con Expo Go (iOS / Android)
npx expo start --web    # vista previa en el navegador
```

## Qué hace

- **Descubrir**: mazo de tarjetas. Derecha = me copa, izquierda = paso, arriba = proponer canje. Deshacer, hápticos y sellos animados.
- **Tasación**: al publicar, el tasador estima el valor (modelo de referencia, estado, antigüedad/vintage, extras, demanda local y prima de importación) y muestra el desglose.
- **Saldo de canje**: la suma de lo que valen tus instrumentos publicados para canje. Cada tarjeta indica "Te alcanza" o cuánto te falta.
- **Ofertas**: canje con uno o varios instrumentos + diferencia en efectivo, o compra. El vendedor (simulado) acepta, contraoferta o rechaza según qué tan pareja sea la propuesta.
- **Chat, matches y confirmación de entrega**: al confirmar, los instrumentos cambian de dueño y el saldo se recalcula.

## Estado actual (demo local)

Todo corre en el teléfono, sin servidor: los demás usuarios, sus respuestas y los pagos son simulados, y los datos se guardan con AsyncStorage.
Para producción falta: backend (usuarios, publicaciones, chat en tiempo real), pagos reales con retención, subida de fotos a la nube y cotización del dólar en vivo.

## Estructura

- `src/app/` pantallas (Expo Router)
- `src/components/` UI, mazo de swipe, efectos (confetti, ecualizador)
- `src/lib/` catálogo, tasador (`valuation.ts`), estado (`store.ts`), datos de ejemplo


## Escáner con cámara

El botón central de la barra abre el escáner: apuntás al instrumento, FUZZ lo reconoce,
te da el valor aproximado en pesos y te sugiere por qué instrumentos publicados lo podrías cambiar.
Desde ahí se publica con todo cargado.

El reconocimiento usa Claude con visión a través de un servidor chico en `server/`:

```bash
cd server && npm install
ant auth login   # o exportá ANTHROPIC_API_KEY
npm start        # escucha en :8787
```

Después corré la app con `EXPO_PUBLIC_FUZZ_API=http://<ip-de-tu-compu>:8787 npx expo start`.
Sin el servidor, el escáner sigue funcionando: saca la foto y te pide elegir el modelo a mano.

## Fotos de producto

Las portadas usan fotos recortadas cuando existen. Para sumarlas, nombrá cada archivo con la clave
del modelo (por ejemplo `korg-volca-keys.png`) y corré `python3 scripts/add-cutouts.py <carpeta>`.

## Cuenta: Apple y Google

Mirar el catálogo no pide cuenta. Publicar, ofertar y chatear abren el login (`src/app/login.tsx`).

- **Apple:** funciona en iPhone con un build de desarrollo (`npx expo run:ios` o `eas build --profile development`); `app.json` ya tiene `usesAppleSignIn`. En Expo Go no.
- **Google:** creá los client ID de OAuth en Google Cloud y cargalos en `.env`:
  ```
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=...
  EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=...
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=...
  ```
- En desarrollo, si falta Apple (web) o los IDs de Google, los botones entran con una cuenta demo marcada como tal. En un build de producción muestran un aviso.
- **Eliminar cuenta** está en Perfil. Hoy borra los datos del teléfono; con backend tiene que llamar a `DELETE /account` y revocar el token de Apple.

## Moneda

Perfil → "Ver precios en" cambia toda la app entre pesos y dólares. Al publicar podés cargar el precio en cualquiera de las dos. Los montos se guardan en pesos y se convierten con la cotización de referencia de `src/lib/valuation.ts` (`USD_ARS`).

## Moderación

Cada publicación y cada chat tienen el menú ··· con "Denunciar publicación" y "Bloquear". Lo denunciado y lo de usuarios bloqueados se oculta al instante. Contacto de soporte en `src/lib/config.ts`.

## Fotos de muestra

Las 30 fotos de `assets/photos/` tienen licencia Creative Commons (Wikimedia Commons y Flickr, vía Openverse). Autor, licencia y link están en `src/lib/photos.ts` y se ven en Perfil → Créditos de fotos. Las licencias BY-SA piden mantener el crédito.

## Antes de mandar a la App Store

Ver `AUDIT.md`: hay dos bloqueos que no se resuelven en la app sola (backend real en lugar de vendedores simulados, y pasarela de pagos). El prompt para pedir la versión completa está en `PROMPT.md`.
