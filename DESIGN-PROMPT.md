# Prompt de diseño — FUZZ (v3, desde las referencias)

Este es el brief que uso para rediseñar las pantallas. Sale de leer las 6 referencias que pasaste y quedarme con lo que tienen en común, no de copiar ninguna.

---

Rediseñá la pantalla **Descubrir** (inicio) de FUZZ y llevá el mismo lenguaje al resto de la app. Tiene que sentirse como una app de producto de primer nivel: limpia, oscura, táctil, con pocas cosas en pantalla y cada una con intención.

## Lo que tienen en común las referencias

| Referencia | Qué tomo |
|---|---|
| Talk Flow (oscura, avatares en círculos pastel) | Tarjetas con radios grandes (28–34), bloques pastel planos (lima, lila, manteca) sobre negro, botón central blanco y circular en la barra, CTA en pastilla negra sobre fondo claro. |
| Library (negro + lima) | Un solo acento fuerte. Título grande en el acento. Filas con flecha dentro de un círculo. Etiquetas chiquitas arriba de cada bloque. |
| VibeHive (vidrio oscuro) | Tarjetas apiladas e inclinadas que asoman detrás. Título en dos tonos: blanco y gris. Pestañas de texto con una pastilla de vidrio en la activa. Botones de vidrio. |
| fluz (objetos 3D, barra arcoíris) | Energía y juego en el fondo, no en la interfaz. Tipografía grande y gruesa como gesto de marca. |
| Sky (cámara, pasos con tilde) | Muchísimo aire. Titular en dos líneas: la primera en blanco y la segunda en gris. Un solo CTA en pastilla, más un link de texto abajo. Marco de foto con esquinas tipo squircle. |
| tyb (marcas, mazo, inventario) | Mazo de tarjetas apiladas con bordes de colores que asoman. Fila de acciones con íconos en círculo y la etiqueta abajo. Stickers y chips con degradé sobre la tarjeta. |

## Reglas

1. **Menos elementos.** En el inicio hay como máximo cinco grupos: encabezado, filtros, mazo, acciones y barra. Todo lo secundario va a otra pantalla o aparece al tocar.
2. **Encabezado en dos tonos.** La primera línea en blanco ("Descubrí") y la segunda en gris ("24 instrumentos cerca"). Nada de logo grande: la marca está en el fondo y en la intro.
3. **Un solo acento: lima `#D7FF3A`.** El lila `#C4A2FF` y el coral `#FF5A36` quedan solo para el significado (canje y paso). Los pastel se usan en superficies, nunca en textos chicos.
4. **Superficies.** Negro cálido `#0B0B0A`, vidrio (`rgba(255,255,255,0.06)` con un borde de 1px al 10%) y tarjetas papel (crema `#ECE9E1`). Sin sombras genéricas.
5. **Radios.** Tarjeta del mazo 34, bloques 24, chips y botones en pastilla.
6. **Filtros como pestañas de texto**, no como chips con borde. La activa lleva una pastilla de vidrio que se desliza entre opciones.
7. **Mazo con profundidad.** Las tarjetas de atrás asoman arriba, más chicas, con un tinte de color. Al arrastrar, la de atrás sube y crece siguiendo el dedo.
8. **Tarjeta más limpia.** Foto a sangre. Abajo un panel con la marca en gris chico, el modelo grande y liviano, y el precio en mono con un chip "Te alcanza". Ubicación, vendedor y descripción pasan a las páginas 2 y 3 de la tarjeta, que se cambian tocando los costados.
9. **Tres acciones, no cinco:** paso, canje y me gusta. Deshacer pasa a ser un ícono chico en el encabezado y aparece solo si hay algo para deshacer. "Info" se va porque tocar la tarjeta ya abre la publicación.
10. **Fondo con shader**, sutil y vivo, y que responda a lo que hace el usuario:
    - En reposo es una niebla líquida oscura (ruido fbm con deformación de dominio) con un brillo lima apenas visible arriba.
    - Al arrastrar a la derecha, la luz se va a la derecha y se vuelve lima.
    - A la izquierda, coral. Hacia arriba, lila desde abajo.
    - Siempre por debajo del 25% de intensidad para que el texto se lea. Se dibuja a baja resolución y se escala, para no gastar batería.
11. **Movimiento.** easeOutExpo, de 600 a 1200 ms en las entradas. Los resortes son amortiguados y sin rebote. Todo lo que se mueve responde al dedo, y nada se anima solo en bucle salvo el shader, que es lento.
12. **Barra de pestañas.** Vidrio, solo íconos, pastilla lima en la activa. En el centro, un botón circular blanco para escanear, sin anillos girando.
13. **Textos.** Español rioplatense, cortos y en sentencia normal. Nada de MAYÚSCULAS salvo etiquetas mono chiquitas.

## Lo que cuenta como terminado

- El inicio se lee de un vistazo: qué miro, cuánto cuesta, qué hago.
- El fondo se mueve con el gesto de la tarjeta.
- Funciona en iPhone (web y nativo) a 60 fps sin calentar el teléfono: el shader va a baja resolución y se pausa cuando la pantalla no está visible.
- Pasan tipos y lint.

## Agregado (segunda tanda de referencias)

| Referencia | Qué tomo |
|---|---|
| Galería de arte roja (halftone, "view collection") | Héroe grande con esquinas redondeadas abajo y el CTA en una pastilla de vidrio. Fila de cuadrados redondeados con el título grande y liviano, el año en gris y el autor en el acento. |
| Galería de arte (nombre en dos pesos) | El nombre en dos pesos: la marca en negrita y el modelo en liviano. Grilla de alturas mezcladas. Barra flotante con íconos en círculos. |
| App de operaciones (pastel, ilustraciones) | Números grandes en grotesca con el símbolo chico, chips de variación sobre las tarjetas y un selector de lugar en una pastilla con flecha. |

- **Números:** usan el componente `Money` en Geist semibold, con cifras tabulares y tracking cerrado. El símbolo `$` o `US$` va al 62% del tamaño y en liviano. Ya no se usan ni el mono ni el Doto para la plata.
- **Zona:** el subtítulo del inicio ("23 en todo el país ⌄") abre el selector de zona. Filtra el mazo y el catálogo.
- **Catálogo:** se cambia desde el mismo inicio con un interruptor de mazo o catálogo. Tiene destacados, oportunidades y una grilla con todo.
