# FUZZ — Revisión completa (16/12/2026)

Cuatro miradas sobre la app tal como está hoy: App Store, accesibilidad, código y diseño.
✅ = ya corregido en esta tanda · ⏳ = queda pendiente.

---

## 1. App Store (revisor de Apple)

### Resumen
- FUZZ es un marketplace argentino de instrumentos usados, con mazo para deslizar, catálogo, tasación con cámara y saldo de canje.
- **Riesgo 1:** los usuarios, las publicaciones y los chats son simulados y no hay backend. Un revisor lo nota enseguida (Guideline 2.1, app completa).
- **Riesgo 2:** el pago de compras entre usuarios todavía no tiene una pasarela real. Son bienes físicos, así que **no** corresponde IAP, pero el flujo tiene que funcionar o estar claramente marcado como "próximamente".
- **Riesgo 3:** el privacy manifest y la etiqueta de privacidad de App Store Connect no están verificados.
- **Mejoras rápidas que ya tiene:** login con Apple junto al de Google, borrado de cuenta en la app, reportar y bloquear, textos legales, consentimiento para la IA de tasación, permisos con textos claros.

### Registro de riesgos
| Prioridad | Área | Hallazgo | Evidencia | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| P0 | Técnico/UX | Datos y usuarios simulados, sin servidor | `src/lib/seed.ts`, `useStore` persiste local | Backend real (auth, publicaciones, chat) antes de enviar | L |
| P0→P1 | Pagos | ✅ Checkout Pro de Mercado Pago (bienes físicos, fuera de IAP). El servidor crea el pago y lo verifica contra la API. Falta cargar las credenciales y que el precio salga de un backend | `server/payments.ts`, `src/app/checkout/[id].tsx` | Cargar `MP_ACCESS_TOKEN`; en producción, precio desde la base y vendedores vía Marketplace | M |
| P1 | Privacidad | ✅ Privacy manifest en `app.json` → `PrivacyInfo.xcprivacy`: APIs con motivo (UserDefaults, FileTimestamp, SystemBootTime, DiskSpace), sin tracking, y 8 tipos de datos recolectados vinculados a la cuenta para el funcionamiento de la app | `app.json` `ios.privacyManifests` | Copiar los mismos tipos en la etiqueta de privacidad de App Store Connect | S |
| P1 | Contenido (1.2) | Contenido de usuarios con reportar/bloquear, pero sin moderación real | Pantalla de seguridad en perfil | Cola de moderación en el backend y email de contacto publicado | M |
| P2 | Permisos | La zona se elige a mano, así que **no** pide ubicación ✅ | `useZones`, sheet "¿Dónde buscás?" | Mantenerlo así; si algún día se usa GPS, pedirlo al tocar y no al abrir | — |
| P2 | UX | Modo claro/oscuro automático ✅ | `app.json` `userInterfaceStyle: automatic` | — | — |
| P3 | Revisión | El revisor necesita una cuenta demo | — | Notas para el revisor (abajo) | S |

### Experiencia del revisor
- Instala y abre: ✅ intro de 5 pasos, ahora interactiva.
- Entiende qué es la app: ✅ la intro deja probar deslizar, tasar y el saldo.
- Permisos: ✅ cámara y fotos se piden recién al tasar.
- Función principal: ✅ en el simulador (los datos son de muestra).
- Compra: ✅ Mercado Pago con verificación en el servidor (con credenciales de prueba).
- Legales y soporte: ✅ en Perfil.

### Notas sugeridas para el revisor
> FUZZ es un marketplace de instrumentos musicales usados en Argentina. Los pagos son por bienes físicos entre personas, así que no usamos In-App Purchase.
> Para probar: 1) recorré la intro; 2) "Descubrí" muestra el mazo (deslizá) y el catálogo (ícono de grilla); 3) el botón central de la barra abre la tasación (podés elegir el modelo a mano si no querés usar la cámara); 4) en Perfil está el saldo de canje, Apariencia y Eliminar cuenta.
> Cuenta demo: [usuario] / [contraseña].

---

## 2. Accesibilidad (WCAG 2.1 AA)

**Hallazgos:** 14 · **Críticos:** 2 · **Mayores:** 7 · **Menores:** 5 (11 corregidos en esta tanda)

| # | Hallazgo | Criterio | Severidad | Estado |
|---|---|---|---|---|
| 1 | El gris "muted" #77756E daba 3,96:1 sobre las tarjetas | 1.4.3 | 🔴 | ✅ ahora #8C8A82: 5,7:1 sobre el fondo y 5,2:1 sobre la tarjeta |
| 2 | Texto lima sobre fondo claro (modo claro) | 1.4.3 | 🔴 | ✅ token `accentText` #4D6B00 (5,5:1) en 40 lugares |
| 3 | La tarjeta del mazo no tenía nombre ni acciones para VoiceOver | 4.1.2 | 🟡 | ✅ nombre "Marca Modelo, precio, ciudad" y acciones Me gusta / Paso / Canje |
| 4 | Las opciones de zona marcaban la elegida con "✓" escrito | 4.1.2 | 🟡 | ✅ rol radio con `checked` e ícono |
| 5 | Pestañas de filtro de 36px y selector mazo/catálogo de 32px | 2.5.5 | 🟡 | ✅ `hitSlop` hasta 44px |
| 6 | Botones de vidrio de 40px (deshacer, saldo) | 2.5.5 | 🟡 | ✅ `hitSlop` |
| 7 | El shader se mueve siempre | 2.3.3 | 🟡 | ✅ con "Reducir movimiento" la niebla queda quieta |
| 8 | Corazón y X del mazo con poco contraste en modo claro | 1.4.11 | 🟡 | ✅ `like` #669000 (3,4:1) y `pass` #E5461F (3,6:1) en modo claro |
| 9 | Círculos de los botones del mazo invisibles (sin fondo) | 1.4.11 | 🟡 | ✅ era un bug de código (ver §3) |
| 10 | Intro: las demos eran animaciones que no se podían tocar | 2.2.2 | 🟢 | ✅ ahora las maneja quien las usa |
| 11 | Estado y año de la tasación sin rol | 4.1.2 | 🟢 | ✅ radiogroup y botones con nombre "Un año más/menos" |
| 12 | El coral #FF5A36 usado como **texto** chico en modo claro | 1.4.3 | 🟢 | ⏳ usarlo solo en íconos o en texto grande |
| 13 | El mazo depende del gesto (deslizar) | 2.5.1 | 🟢 | ✅ ya había botones; ahora también hay acciones de VoiceOver |
| 14 | No probado con VoiceOver real ni con letra grande al 200% | — | 🟢 | ⏳ probar en el iPhone |

### Contraste
| Elemento | Frente | Fondo | Ratio | ¿Pasa? |
|---|---|---|---|---|
| Texto secundario (oscuro) | #8C8A82 | #0B0B0A | 5,7:1 | ✅ |
| Texto secundario (claro) | #6B6962 | #F4F2EC | 4,9:1 | ✅ |
| Lima como texto (claro) | #4D6B00 | #F4F2EC | 5,5:1 | ✅ |
| Tinta sobre lima (botones) | #0B0B0A | #D7FF3A | 17,1:1 | ✅ |
| Corazón del mazo (claro) | #669000 | #F4F2EC | 3,4:1 (ícono, pide 3:1) | ✅ |

---

## 3. Código

### Resumen
El código está ordenado y tipado: `tsc` y `expo lint` pasan sin errores ni avisos. La revisión encontró un bug real del cambio a temas y varios temporizadores y recursos sin limpiar.

### Problemas
| # | Archivo | Problema | Severidad | Estado |
|---|---|---|---|---|
| 1 | `src/app/(tabs)/index.tsx` | `glass` pasó a ser una función, pero 6 estilos hacían `...glass` sin llamarla. El resultado era que no tenían fondo ni borde (botones del mazo, saldo, deshacer, selector). TypeScript no lo detecta | 🔴 | ✅ `...glass()` |
| 2 | `src/components/Catalog.tsx` | El descuento divide por `valuation.ars`, que puede ser 0 → `Infinity%` | 🟡 | ✅ guardia |
| 3 | `src/app/(tabs)/index.tsx` | `setTimeout` del match sin limpiar al desmontar | 🟢 | ✅ ref y cleanup |
| 4 | `src/components/SwipeDeck.tsx` | `setTimeout` en el fling: corría aunque la tarjeta ya no estuviera | 🟢 | ✅ ahora encadenado en el worklet |
| 5 | `src/components/ShaderBackdrop.tsx` | No liberaba el programa ni el buffer de GL | 🟢 | ✅ `deleteProgram` / `deleteBuffer` |
| 6 | `src/components/ShaderBackdrop.tsx` | Si iOS pierde el contexto GL, el loop no se recrea | 🟢 | ⏳ remontar con `key` ante `webglcontextlost` |
| 7 | `src/lib/theme.ts` | `applyScheme` muta `colors` durante el render; funciona porque el árbol se remonta con `key={scheme}` | info | Documentado en el código |

### Lo que está bien
- Gestos y animaciones corren en el hilo de UI (Reanimated 4 y worklets).
- El shader pausa al salir de la pestaña y con la app en segundo plano.
- Los filtros (`useDeck` / `useCatalog`) comparten la misma lógica.

**Veredicto:** aprobado con los cambios hechos.

---

## 4. Crítica de diseño

### Impresión general
La app tiene una voz propia: lima sobre negro cálido, números grandes y fotos protagonistas. Lo más débil era la intro (se miraba y no se tocaba) y la tasación (una lista larga y sin jerarquía).

### Usabilidad
| Hallazgo | Severidad | Recomendación | Estado |
|---|---|---|---|
| La intro era pasiva | 🟡 | Que cada paso se pruebe: tirar la tarjeta, mantener para escanear, sumar instrumentos al saldo, con el shader reaccionando | ✅ |
| La tasación no tenía un "momento" | 🟡 | Tarjeta lima con el valor grande, barra de rango y modelo en una pastilla; ajustes agrupados; canjes como filas con flecha | ✅ |
| La ubicación competía con el título | 🟢 | Pastilla chica arriba del título | ✅ |
| Barra de pestañas solo con íconos | 🟢 | Agregar etiqueta a la activa o un tooltip la primera vez | ⏳ |
| El modo claro no existía | 🟡 | Paleta "papel" con los mismos acentos | ✅ |

### Jerarquía visual
- **Lo primero que se ve:** la foto del instrumento en el mazo y el número en la tasación. Es lo correcto.
- **Recorrido:** zona → título → filtros → tarjeta → acciones. Es claro.

### Consistencia
| Elemento | Problema | Estado |
|---|---|---|
| Números | Había 3 estilos de precio | ✅ todo con `Money` |
| Radios | 24, 28, 32 y 34 mezclados | ⏳ unificar en 3 tamaños: 20, 28 y 34 |
| Vidrio | Dos recetas distintas | ✅ `veil()` y `glass()` |

### Prioridades siguientes
1. **Backend real:** sin eso, Apple rechaza (P0).
2. **Mercado Pago en producción:** credenciales reales, precio desde el backend y pago al vendedor (Marketplace o liberación manual).
3. **Probar con VoiceOver** en el iPhone y ajustar los nombres que suenen raros.
