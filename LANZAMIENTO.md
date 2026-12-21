# FUZZ: cómo publicarla y hacerla crecer

Guía en orden. Cada fase deja algo funcionando antes de pasar a la siguiente.
Los precios son aproximados a diciembre de 2026: confírmalos en cada sitio antes de pagar.

## Dónde estamos

| Parte | Hoy | Para producción |
|---|---|---|
| App (iOS) | Compila e instala en tu iPhone con equipo personal | Cuenta de desarrollador paga y build firmado para la tienda |
| Publicaciones, chats, saldo | Viven en cada teléfono (AsyncStorage) | Base de datos compartida: si no, dos personas no se ven entre sí |
| Usuarios | Apple y Google en el teléfono; el token no se verifica en ningún servidor | Verificar el token en el backend y crear el usuario |
| Fotos | Quedan en el teléfono | Subirlas a un almacenamiento en la nube |
| Precio al cobrar | Lo decide el servidor (ya corregido) | Igual, pero leyendo de la base de datos |
| Pagos | Mercado Pago con credenciales de prueba y aviso firmado | Credenciales de producción y URL pública con https |
| Servidor | Node en tu compu (`server/`), datos en archivos JSON | En la nube, siempre encendido, con copias de seguridad |

**El bloqueo principal es el backend compartido.** Sin él, la app se puede publicar, pero cada persona ve un mercado de ejemplo y no a los demás usuarios. Apple también lo rechaza si los vendedores son simulados (ver `AUDIT.md`).

## Fase 0: cuentas (1 día)

1. **Apple Developer Program**: 99 USD al año. Lo necesitas para TestFlight, la App Store y el inicio de sesión con Apple (el equipo personal gratis no lo permite).
2. **Google Play Console**: 25 USD, pago único. Si la cuenta es personal y nueva, Google pide una prueba cerrada con al menos 12 testers durante 14 días antes de publicar.
3. **Expo (EAS)**: gratis para empezar. Compila en la nube, firma y sube a las tiendas sin depender de tu Mac.
4. **Dominio `fuzz.ar`** (NIC Argentina): la app ya publica `soporte@fuzz.ar` como contacto, y los identificadores son `ar.fuzz.app`. Con el dominio también alojas la política de privacidad y los enlaces de la app.
5. **Mercado Pago**: credenciales de producción. Para obtenerlas tienes que completar los datos de tu negocio en la cuenta.
6. **Supabase** y **Fly.io** (fase 1): se crean con email; empiezan gratis o casi gratis.

## Fase 1: backend compartido (1 a 3 semanas)

Recomendación: **Supabase** para los datos y **Fly.io** para el servidor Node que ya existe.

- `server/schema.sql` ya está escrito para PostgreSQL y Supabase, con los mismos nombres de campos que la app.
- Supabase trae lo que falta en un solo lugar: base de datos, inicio de sesión con Apple y Google (verifica el token por ti), almacenamiento de fotos y tiempo real para el chat.
- Elige la región **São Paulo** en los dos: es la más cercana a Argentina y baja la demora.

Pasos:

1. Crear el proyecto en Supabase (región `sa-east-1`) y correr `server/schema.sql`.
2. Activar Apple y Google en Supabase Auth. La app manda el token que ya obtiene hoy; Supabase lo valida y devuelve la sesión.
3. Activar reglas de acceso por fila (RLS): cada persona edita solo sus publicaciones, sus datos de cobro y sus chats.
4. Cambiar la tienda de la app (`src/lib/store.ts`) para leer y escribir en Supabase en lugar de AsyncStorage. Lo local queda como caché para usarla sin conexión.
5. Subir las fotos a Supabase Storage al publicar, con tamaño máximo y en formato comprimido.
6. Chat con Supabase Realtime y notificaciones con `expo-notifications` (mensaje nuevo, oferta, match, pago acreditado).
7. Pasar `server/listings.ts` y `server/payments.ts` de archivos JSON a esas mismas tablas.

Costo inicial: Supabase gratis hasta tener uso real, después unos 25 USD al mes; Fly.io unos 5 a 10 USD al mes.

## Fase 2: servidor en la nube (1 día, con la fase 1 lista)

El servidor de `server/` se despliega tal cual en Fly.io (región `gru`). Variables que lee hoy:

| Variable | Para qué |
|---|---|
| `ANTHROPIC_API_KEY` | Reconocer instrumentos por foto |
| `MP_ACCESS_TOKEN` | Crear pagos de Mercado Pago (la de producción) |
| `PUBLIC_URL` | URL https del servidor; Mercado Pago vuelve a la app y manda avisos ahí |
| `MP_WEBHOOK_SECRET` | Validar la firma de los avisos de pago |
| `FUZZ_DATA_DIR` | Carpeta de datos; en Fly va en un volumen persistente (hasta pasar a Supabase) |
| `FUZZ_WEB_ORIGIN` | Solo si hay una web que llame al servidor |
| `PORT` | Lo pone Fly.io |

Los secretos se cargan con `fly secrets set`, nunca en el repositorio.
Después, en Mercado Pago → Webhooks, configura la URL `https://<tu-servidor>/pagos/aviso` con el evento de pagos.
Agrega un control de salud que consulte `/health` cada minuto y te avise si cae (Fly lo trae; también sirve un servicio como Better Stack).

## Fase 3: builds y tiendas (1 semana)

`eas.json` ya está en el proyecto, con dos perfiles: `preview` (para instalar en teléfonos de prueba) y `production` (para las tiendas, con número de build automático).

1. `npx eas-cli@latest login` y después `npx eas-cli@latest init` (vincula el proyecto a tu cuenta).
2. Cargar `EXPO_PUBLIC_FUZZ_API=https://<tu-servidor>` como variable de EAS del entorno `production`.
3. `npx eas-cli@latest build -p ios --profile production`: EAS crea los certificados con tu cuenta de Apple.
4. `npx eas-cli@latest submit -p ios`: lo sube a App Store Connect. Primero pruébalo con TestFlight (testers internos, sin revisión).
5. En App Store Connect completa:
   - capturas de iPhone de 6,9" (las tomamos del simulador);
   - las etiquetas de privacidad, que deben coincidir con `privacyManifests` de `app.json` (nombre, email, fotos, compras, ubicación aproximada; sin rastreo);
   - URL de soporte y de la política de privacidad (en `fuzz.ar`);
   - clasificación por edad, con contenido generado por usuarios;
   - notas para el revisor y una cuenta de prueba (hay un borrador en `AUDIT.md`).
6. Android: lo mismo con `-p android`, empezando por la prueba cerrada de Play Console.
7. Correcciones de JavaScript sin pasar por la tienda: `npx eas-cli@latest update`. Los cambios nativos (permisos, módulos nuevos, el ícono) sí requieren un build nuevo.

La primera revisión de Apple suele tardar de 1 a 3 días. Si la rechazan, responde por App Store Connect citando la guía que mencionen.

## Fase 4: que llegue a gente

Un mercado vacío no atrae a nadie. Primero consigue oferta, en un solo lugar:

1. **Una ciudad primero** (por ejemplo CABA y el conurbano). Con 200 o 300 instrumentos publicados en un radio chico, el swipe y el canje se sienten vivos.
2. **Casas de música y luthiers como primeros vendedores**: tienen stock usado, les sirve un canal más y le dan confianza al resto. Ofréceles comisión cero los primeros meses.
3. **La tasación como gancho**: "¿cuánto vale tu instrumento?" es la función que se comparte. Siguiente paso de producto: una tarjeta de resultado lista para historias de Instagram, con el enlace de la app.
4. **Contenido corto** (TikTok, Reels): tasaciones en vivo en salas de ensayo, ferias y conciertos; canjes reales entre músicos.
5. **Invitaciones con saldo**: quien invita y quien se suma reciben saldo de canje al cerrar su primera operación. Así se premia la actividad, no la descarga.
6. **Búsqueda en las tiendas (ASO)**: nombre "FUZZ: instrumentos usados", y palabras como vender guitarra, tasar instrumento, canje, sintetizador, bajo, pedales.
7. **Medir lo justo**: publicaciones nuevas por semana, matches, ofertas aceptadas y ventas cerradas. Si sumas analítica, actualiza las etiquetas de privacidad.

## Fase 5: escalar sin sustos

Cuando haya uso real, en este orden:

- **Errores en vivo**: Sentry en la app y en el servidor, para ver los cierres antes que los usuarios.
- **Costo del reconocimiento**: cada foto cuesta una llamada a Claude. Limita escaneos por usuario y por día, guarda el resultado por foto (el mismo hash da el mismo resultado) y prueba primero con el reconocimiento del iPhone (Apple Vision, que ya está en la app).
- **Más de un servidor**: el límite de pedidos hoy vive en memoria. Con dos instancias o más, pásalo a Redis (Upstash) o a la base.
- **Fotos rápidas**: tamaños chicos para el feed y caché en el teléfono (expo-image ya lo hace).
- **Copias de seguridad** diarias de la base (Supabase Pro las incluye) y una prueba de restauración al mes.
- **Moderación**: cola de denuncias con respuesta en menos de 24 horas; es requisito de Apple para contenido de usuarios.
- **Pagos con retención**: liberar el dinero al vendedor cuando el comprador confirma la entrega (Mercado Pago Marketplace con split de pagos).

## Próximas dos semanas

1. Pagar Apple Developer y registrar `fuzz.ar`.
2. Crear Supabase y Fly.io en São Paulo.
3. Conectar publicaciones y usuarios a Supabase (fase 1, pasos 1 a 5).
4. Desplegar el servidor y configurar el aviso de Mercado Pago.
5. Primer build de TestFlight para 10 o 20 músicos conocidos.
