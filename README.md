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
| Espacio | Usar el item elegido |
| Q o Control | Cambiar de item. Con WASD, mejor Q: Control+W cierra la pestaña del navegador |

## Para probar, solo con `npm run dev`

- `F3` muestra la casilla y el bloque del carro; `F4` oculta el panel de velocidad y zoom; `R` empieza el nivel de nuevo.
- La URL admite `?nivel=prueba&saltos=9&llaves=3&sierras=5`. Todo es opcional; esas cantidades son las de partida y el nivel, si no se indica, es `n1`.
- http://localhost:5173/muestra.html enseña todas las pistas; `?lado=100` cambia su tamaño.

El plan de trabajo está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md).
