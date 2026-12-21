# FUZZ — Auditoría de App Store (primera pasada)

Revisión hecha sobre el código del proyecto Expo (SDK 58, React Native 0.88, Expo Router) el 16/12/2026, desde el punto de vista de quien revisa en Apple. Esta pasada **no cambió código**: los arreglos vienen después y están marcados al final de cada fila.

Los números de guía son los que conozco de las App Store Review Guidelines; antes de citarlos en una apelación, confirmalos en developer.apple.com/app-store/review/guidelines (cambian seguido).

## 1) Resumen

- **Qué es:** marketplace de instrumentos usados en Argentina. Deslizás para descubrir, tasás tu instrumento (con cámara o a mano), el valor pasa a un saldo de canje y ofrecés canjes o compras.
- **Riesgo 1 — marketplace simulado (P0).** Vendedores, respuestas de chat, matches y ofertas se generan en el teléfono (`src/lib/store.ts`, `SELLER_REPLIES`, `Math.random() < 0.42`). Apple lo va a leer como app de demostración o engañosa (2.1, 2.3.1). Para publicar hace falta un backend real.
- **Riesgo 2 — "Pago protegido" sin pagos (P0).** La app promete pago retenido (`listing/[id].tsx:180`, `offer/[id].tsx:195`, `publish.tsx:351`) pero no hay proveedor de pagos. Es una promesa que no se cumple (2.3, 3.1.3(e) permite cobrar bienes físicos fuera de IAP, pero tiene que existir).
- **Riesgo 3 — contenido de usuarios sin moderación (P1).** Hay chat y publicaciones de terceros sin denunciar, bloquear ni contacto publicado (1.2).
- **Ganancia rápida 1:** login con Apple + Google y **borrar cuenta** dentro de la app (4.8, 5.1.1(v)).
- **Ganancia rápida 2:** política de privacidad y aviso antes de mandar la foto a un servicio de IA de terceros (5.1.1, 5.1.2(i)).
- **Ganancia rápida 3:** sacar `supportsTablet` o probar el layout en iPad (2.4.1); completar las notas para el revisor.

## 2) Registro de riesgos

| Prioridad | Área | Hallazgo | Por qué rechazarían | Evidencia | Recomendación | Esfuerzo | Confianza |
|---|---|---|---|---|---|---|---|
| P0 | UX / Contenido | Usuarios, matches y respuestas simulados | App de demostración o engañosa (2.1, 2.3.1) | `store.ts` `swipe`, `makeOffer`, `sendMessage`, `SELLER_REPLIES`; `seed.ts` | Backend real (auth, publicaciones, chat, ofertas). Hasta entonces, distribuir solo por TestFlight | L | Alta |
| P0 | Pagos | "Pago protegido" prometido sin pasarela | Función que no existe (2.3, 2.1) | `listing/[id].tsx:180`, `offer/[id].tsx:195`, `publish.tsx:351`, `store.ts:241` | Integrar Mercado Pago (bienes físicos, fuera de IAP) o sacar la promesa | M | Alta |
| P1 | Cuenta | No hay cuenta; al sumar login social falta Apple y borrar cuenta | 4.8 y 5.1.1(v) | No existe flujo de login | Sign in with Apple + Google, cerrar sesión y borrar cuenta en Perfil | M | Alta |
| P1 | Contenido | Chat y publicaciones sin denunciar/bloquear | 1.2 exige filtrar, denunciar, bloquear y contacto | `chat/[id].tsx`, `listing/[id].tsx` | Botón "Denunciar" y "Bloquear usuario" en chat y publicación; mail de soporte visible | S | Alta |
| P1 | Privacidad | La foto del escáner va a un servidor y a Claude sin aviso | 5.1.2(i): avisar y pedir permiso antes de compartir datos con IA de terceros | `src/lib/recognize.ts`, `server/identify.ts` | Aviso de una vez antes del primer escaneo con IA, y que figure en la política | S | Media |
| P1 | Privacidad | Sin política de privacidad ni términos | 5.1.1(i) la exige en la app y en App Store Connect | No hay pantalla ni URL | Pantalla legal + URL pública | S | Alta |
| P2 | Técnico | `supportsTablet: true` sin diseño para iPad | 2.4.1: debe funcionar bien en iPad | `app.json` | Probar en iPad o poner `supportsTablet: false` | S | Media |
| P2 | Técnico | El reconocimiento depende de `EXPO_PUBLIC_FUZZ_API` | Si el servidor cae, el revisor ve un error | `recognize.ts` | Ya cae a elegir modelo a mano; mantener y explicarlo en las notas | S | Alta |
| P2 | Permisos | Textos de permisos correctos pero sin el "para qué" completo | 5.1.1(ii) pide explicar el uso | `app.json` `NSCameraUsageDescription` | Sumar ejemplo: "por ejemplo, para tasar tu guitarra con una foto" | S | Media |
| P2 | Contenido | Fotos de productos de marcas | 5.2.1 propiedad intelectual | Fotos de catálogo | Solo fotos con licencia libre y créditos, o fotos propias | S | Media |
| P3 | UX | "Reiniciar demo" visible en Perfil | Señal de app incompleta | `perfil.tsx:205` | Ocultar en build de producción | S | Alta |
| P3 | Técnico | Respuestas automáticas con `setTimeout` que siguen corriendo al salir | Estados raros, no crash | `store.ts` `withTyping` | Se va con el backend real | S | Media |

## 3) Detalle

### Privacidad y datos
- **Lo que vi:** todo se guarda en AsyncStorage (`fuzz-v1`). No hay analytics ni SDK de publicidad ni rastreo. La foto del escáner se manda en base64 a `${EXPO_PUBLIC_FUZZ_API}/identify` y de ahí a la API de Anthropic.
- **Por qué importa:** desde noviembre de 2025 la guía pide avisar explícitamente cuando se comparten datos personales con IA de terceros. Falta política de privacidad.
- **Qué cambiar:** aviso antes del primer escaneo con IA ("Tu foto se manda a nuestro servidor y a un modelo de IA para reconocer el instrumento; no se guarda"), pantalla de privacidad y la URL en App Store Connect. Etiqueta de privacidad: "Fotos o videos — funcionalidad de la app, no vinculado".
- **Cómo probar:** instalación limpia → Escanear → tiene que aparecer el aviso antes de mandar la foto.

### Permisos
- Cámara y fotos tienen texto en `app.json` (plugins `expo-camera` y `expo-image-picker`). No se pide nada al abrir la app: la cámara recién se pide al tocar "Activar cámara". Bien.
- Micrófono: `recordAudioAndroid: false`, y no se graba video. Bien.

### Pagos
- No vende contenido digital: los instrumentos son bienes físicos, así que no aplica IAP.
- El problema es la promesa de "pago protegido" sin cobro real. Hasta integrar pagos, cambiar el texto por "Coordiná el pago con el vendedor" o dejarlo como "Próximamente".

### Cuenta y acceso
- Hoy no hay cuenta. Si se suma Google, hay que sumar Apple (4.8) y borrar cuenta dentro de la app (5.1.1(v)).
- Se puede explorar sin cuenta. Conviene pedir login recién para publicar, ofertar o chatear (5.1.1: no exigir cuenta para lo que no la necesita).

### Contenido de usuarios
- Publicaciones con descripción libre y chat sin moderación.
- **Falta:** denunciar publicación, denunciar y bloquear usuario, filtro de palabras y mail de contacto en la app.

### Estabilidad
- Typecheck y lint limpios. Sin crashes vistos en web.
- No se probó en un dispositivo iOS real ni en simulador (no hay simulador instalado en esta máquina).

### Revisabilidad
- La bienvenida explica la app. El revisor llega al mazo enseguida.
- Riesgo: va a notar que los "vendedores" contestan solos.

## 4) Lo que va a hacer el revisor

| Paso | ¿Sale bien? |
|---|---|
| Instalar y abrir | Sí (no probado en iOS nativo) |
| Entender la app | Sí, bienvenida clara |
| Permisos | Sí, se piden en contexto |
| Función principal | Sí, pero con datos simulados → riesgo P0 |
| Compra / restaurar | No aplica (sin IAP) |
| Links, soporte, legales | **No hay** |
| Sin conexión / vacío | Funciona sin red (todo local); estados vacíos diseñados |

## 5) Borrador de notas para el revisor

> FUZZ es un marketplace de instrumentos musicales usados en Argentina.
> - Descubrir: pestaña 1, deslizá a la derecha para "Me gusta", a la izquierda para pasar.
> - Escanear: botón central. Apuntá a un instrumento; si la IA no lo reconoce, elegí el modelo a mano ("A mano"). La cámara solo se usa para esto.
> - Publicar y saldo: después de tasar, "Publicar y sumar a mi saldo".
> - Cuenta de prueba: usá "Continuar con Apple" o la cuenta demo [completar usuario y contraseña].
> - Los instrumentos son bienes físicos; los pagos se hacen fuera de la app con [proveedor].
> - Denunciar y bloquear: menú "···" en cada publicación y chat.

## 6) Próxima pasada

Los arreglos de esta auditoría que no dependen de un backend se aplicaron en el código (ver `README.md`): login con Apple y Google, borrar cuenta, denunciar y bloquear, aviso de IA, pantalla legal y créditos de fotos, texto de pagos honesto, textos de permisos con ejemplo, `supportsTablet: false` y "Reiniciar demo" solo en desarrollo. Lo que sigue pendiente: backend real, pasarela de pagos y prueba en iPhone.
