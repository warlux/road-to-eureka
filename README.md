# Road to Eureka

Juego de laberintos para navegador: un auto descubre el mapa bloque a bloque hasta llegar al túnel EUREKA.

La primera versión, en Java Swing, está en [JuegoJava](https://github.com/warlux/JuegoJava).

## Cómo arrancarlo

Requiere Node 26 (sirven también 24 y 22.12+).

| Comando | Qué hace |
|---|---|
| `npm install` | Descarga las dependencias (una vez, y cuando cambien) |
| `npm run dev` | Servidor local en http://localhost:5173 (juego) y `/editor.html` |
| `npm test` | Ejecuta las pruebas |
| `npm run tipos` | Revisa los tipos sin generar archivos |
| `npm run verificar` | Tipos, pruebas y compilación |

## Controles

| Tecla | Qué hace |
|---|---|
| Flechas o WASD | Mover |
| Espacio | Usar el item elegido. Tras perder una vida, pasado un segundo, seguir sin esperar |
| 1 a 5 | Elegir directamente una casilla de items |
| Q o Control | Pasar al siguiente item que se tenga. Con WASD, mejor Q: Control+W cierra la pestaña del navegador |
| N | Silenciar y volver a oír. El volumen está en la pausa |
| M | Abrir y cerrar el mapa del nivel, con el juego en pausa |
| Escape | Pausa. En los menús, flechas y Enter, o el ratón |

## Para probar, solo con `npm run dev`

- `F3` muestra la casilla y el bloque del carro; `F4` muestra el panel para probar velocidad, zoom, degradado, humo y tope; `R` empieza el nivel de nuevo.
- La URL admite `?nivel=n0&saltos=9&escudos=2&sierras=5&tnts=8&llaves=3`, y también `llantas`, `fantasmas` y `vidas`. El jefe está en `n0`, y en `prueba-jefe` se llega a él después de otros bloques. Todo es opcional: sin cantidades se empieza con la bolsa vacía, como en una partida real, y el nivel es `n1`.
- http://localhost:5173/sonidos.html tiene un botón por cada sonido del juego.
- http://localhost:5173/muestra.html enseña todas las pistas; `?lado=100` cambia su tamaño.

El plan de trabajo está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md).
