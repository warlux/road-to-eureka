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

El plan de trabajo está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md).
