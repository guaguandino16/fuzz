# Prompt para pedir FUZZ completa y funcional

Copiá el bloque de abajo tal cual. Está escrito para que quien lo reciba (una persona o una IA) entregue una app publicable y no una demo: dice qué construir, con qué, qué cuenta como "terminado" y qué no se puede inventar.

---

Construí **FUZZ**, una app para iOS y Android de compra, venta y canje de instrumentos musicales usados en Argentina. Tiene que quedar lista para publicar en App Store y Google Play.

## Idea en una línea
Deslizás instrumentos como en una app de citas; el tuyo se tasa con la cámara y su valor se vuelve **saldo de canje** para cambiarlo por otro, o lo vendés.

## Stack (no cambiar sin avisar)
- Expo (última SDK) con Expo Router, TypeScript estricto, Reanimated y Gesture Handler. Builds con EAS.
- Backend: Supabase (Postgres, Auth, Storage, Realtime) o equivalente que me propongas antes de empezar.
- Login: **Sign in with Apple** y **Google**. Mirar el catálogo no requiere cuenta; publicar, ofertar y chatear sí.
- Pagos de bienes físicos: Mercado Pago (Checkout Pro o Bricks) con pago retenido hasta que el comprador confirma la entrega. Nada de compras dentro de la app de Apple: son bienes físicos.
- Reconocimiento con cámara: un endpoint propio que llama a Claude con visión (modelo `claude-opus-5-5`, salida JSON con esquema estricto) y normaliza el resultado contra un catálogo de modelos.

## Pantallas y flujos (todas obligatorias)
1. **Bienvenida** (una vez): qué es, cómo se desliza, qué es el saldo. Después ofrece entrar o seguir mirando.
2. **Login**: Apple, Google, "seguir sin cuenta", link a términos y privacidad.
3. **Descubrir (mazo)**: tarjetas con foto real a sangre, marca, modelo, una línea de descripción, año, estado, precio en la moneda elegida y su equivalente.
   - Derecha = me gusta, izquierda = paso, arriba = proponer canje.
   - Tocar los costados cambia entre foto, descripción completa y tasación (con barritas de progreso arriba).
   - La rotación depende de dónde agarrás la tarjeta. Al cruzar el umbral hay vibración. Deshacer el último.
   - Filtros: categoría, "me alcanza con mi saldo".
4. **Explorar**: búsqueda, categorías, **marcas sugeridas** según la categoría, orden (recientes, oportunidades, precio).
5. **Escanear** (botón central): cámara con guía, captura o galería. Aviso y permiso **antes** de mandar la primera foto a la IA. Resultado:
   - valor aproximado y rango;
   - ajuste por estado y año;
   - sugerencias de canje: parejo, ponés diferencia o te dan diferencia;
   - "publicar y sumar a mi saldo".
   - Si la IA no reconoce, elegir el modelo a mano.
6. **Publicar**: categoría, marca (con marcas sugeridas), modelo, año, estado, extras, fotos (cámara o galería, hasta 6), tasación con factores explicados, modo (venta, canje o ambos), **precio en pesos o dólares** con conversión visible, descripción.
7. **Publicación**: galería de fotos, descripción, especificaciones, tasación con regla de rango, vendedor con reputación, **denunciar** y **bloquear**, CTA de canje, compra y chat.
8. **Ofertar**: elegir instrumentos propios y efectivo (positivo o negativo), medidor de equilibrio, compra con pago retenido.
9. **Match** cuando el interés es mutuo.
10. **Canjes**: chats, me gusta, ofertas con estados (pendiente, contraoferta, aceptada, entregada).
11. **Chat** en tiempo real, con respuestas rápidas, ofertas dentro del chat y menú de denunciar/bloquear.
12. **Mi saldo / Perfil**: saldo con barras por instrumento, lo que te alcanza, mis instrumentos y ajustes. Los ajustes incluyen:
    - moneda ARS o USD;
    - privacidad y términos;
    - créditos de fotos;
    - soporte;
    - desbloquear usuarios;
    - cerrar sesión;
    - **eliminar cuenta**, que borra en el servidor y revoca el token de Apple.
13. **Legales**: política de privacidad y términos, también publicados en una URL.

## Diseño
- Fondo negro cálido `#0B0B0A`, **un solo acento** lima `#D7FF3A`, auras difusas de color y trama de puntos como textura. Sin sombras: profundidad por capas.
- Tipografías:
  - Geist para títulos (light, grande) y texto.
  - Geist Mono para etiquetas y montos.
  - Doto (matriz de puntos) solo para el logo y las cifras grandes.
  - **Las marcas de instrumentos van en tipografía común (Geist), no decorativa.**
- Barra de pestañas flotante en píldora; la activa es un círculo lima. Botones en píldora con el ícono en un círculo al final.
- Movimiento largo y suave (curva easeOutExpo, 500 a 1200 ms), sin rebotes. Vibraciones en cada decisión. Cifras que cuentan hacia arriba.
- Fotos: reales. Si no son propias, con licencia libre y créditos visibles en la app.

## Reglas de App Store que tienen que cumplirse
- Sign in with Apple si hay Google (4.8). Eliminar cuenta dentro de la app (5.1.1(v)).
- Contenido de usuarios (1.2): filtro, denunciar, bloquear, contacto visible y revisión en 24 h.
- Textos de permisos con ejemplo concreto. Cámara y galería pedidas en el momento, nunca al abrir.
- Aviso antes de compartir fotos con IA de terceros (5.1.2(i)). Política de privacidad en la app y en App Store Connect.
- Sin promesas que la app no cumpla (por ejemplo "pago protegido" sin pasarela real).
- Cuenta demo y notas para el revisor.

## Datos
- Montos guardados en pesos. Cotización de referencia desde el backend (dólar MEP), mostrada al usuario.
- Catálogo con precio de referencia en USD por modelo. Tasación = referencia × estado × antigüedad × demanda × extras, con cada factor explicado.
- Semilla para desarrollo con al menos 40 publicaciones reales de marcas comunes en Argentina:
  - Fender, Squier, Gibson, Korg, Roland, Yamaha, Boss, Nord, Moog;
  - Fonseca, Alfred Arnold, Strymon, Line 6, Shure, Pearl, Avatar.

## Qué entregar y cómo sé que está terminado
- Repo con README: cómo correrlo, variables de entorno, cómo configurar Apple, Google y Mercado Pago.
- Typecheck y lint sin errores; tests de la tasación, el saldo y las ofertas.
- Build de desarrollo en iPhone y Android, probado de punta a punta: entrar, escanear, publicar, deslizar, match, ofertar, chatear, cerrar el canje, borrar la cuenta.
- La auditoría de App Store pasada (sin riesgos P0 ni P1 abiertos) y las notas para el revisor escritas.
- Nada inventado: si falta una credencial o una decisión mía, frená y preguntame en vez de simular.
