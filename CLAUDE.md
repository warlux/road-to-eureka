# Road to Eureka

Juego de laberintos para navegador: un auto descubre el mapa bloque a bloque hasta el túnel EUREKA.
Es la nueva versión de JuegoWarlux (Java Swing), con TypeScript, Phaser 4, Vite y Vitest.

El plan, ya aprobado, está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md). Sus secciones 4, 5 y 6
son normativas: si el código Java y el plan difieren, manda el plan.

## Cómo se trabaja

- Una sesión = un grupo de tareas de la tabla de la sección 8. Leer las secciones 0, 4, 5 y 6 y sus tareas.
- Por cada tarea: cumplir sus criterios de aceptación, marcar su casilla en el plan y hacer un commit.

### Ramas

- **`main`** es la versión buena: siempre pasa `npm run verificar`. No se trabaja directamente en ella. **Lo que llega a `main` se publica solo** en https://warlux.github.io/road-to-eureka/ (`.github/workflows/publicar.yml`).
- El repositorio es **público**: nada de datos personales, claves ni rutas del ordenador en archivos ni en mensajes de commit.
- **`paridad-java`** está **congelada**: es el juego tal como quedó al igualar la versión Java. Ni commits ni fusiones.
- **Cada cambio va en su rama**, que sale de `main` y tiene un nombre corto en español (`arte-nuevo`, `mas-mapa`). Se sube a GitHub con sus commits.
- **Para llevarla a `main`**: el autor la ha probado y está de acuerdo, y `npm run verificar` pasa. Se fusiona con `git merge --no-ff`, para que se vea qué entró junto, y se borra la rama.
- Todas las sesiones comparten esta carpeta: **una sola rama en marcha a la vez**, y no se cambia de rama si otra sesión está trabajando.
- **Si la rama se nota al jugar**, antes de fusionarla sube la versión de `package.json` (`npm version patch|minor --no-git-tag-version`) y cuenta lo nuevo arriba en `CHANGELOG.md`, para quien juega (plan, 5.26). La portada enseña la versión, y una prueba vigila que coincidan.
- Los cambios sin guardar que haya en `src/datos/niveles` son del autor: no se tocan, ni entran en un commit sin que lo pida.

## Reglas

1. El repositorio Java `../JuegoWarlux` es **solo lectura**: es la referencia. Todo lo nuevo va aquí.
2. El hito de paridad está cerrado. Una mecánica nueva se hace solo si el autor la ha aprobado, y de una en una. Lo que hay en 5.21 y 11.4 del plan son ideas, no encargos.
3. `src/nucleo` es TypeScript puro y determinista: no importa Phaser ni usa `window`, `document`,
   `Date`, `performance`, `Math.random`, `setTimeout` ni `setInterval`. Lo vigila `pruebas/pureza.test.ts`.
4. Una tarea termina cuando `npm run verificar` pasa y se cumplen sus criterios.
   Si algo no se pudo comprobar, se dice.
   Lo que se vea, se mira también en pantalla, y si es una ventana o un flujo nuevo, lleva su prueba en `pruebas/pantalla`.
   Los estilos del juego van en `src/juego/estilos`, un archivo por pantalla; lo que dibujan el mapa y los niveles, en piezas: una por cosa (`SitiosMundo.ts`, `CapaEscudo.ts`),
   y la escena solo las coordina. Las cuentas, aparte y sin Phaser (`cuerpoCarro.ts`), con su prueba.
5. Identificadores del dominio en español, como en el original (`pista`, `bloque`, `puerta`).
6. En `src/nucleo` y `herramientas/` se importa con la extensión `.ts` (así `node herramientas/x.ts` corre sin nada más).
7. Si una tarea falla dos veces, no seguir probando: subir de esfuerzo o de modelo (sección 8).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm install` | Instala las dependencias |
| `npm run dev` | Servidor local: juego en http://localhost:5173 y `/editor.html` |
| `npm test` | Pruebas |
| `npm run tipos` | Revisión de tipos |
| `npm run build` | Compilación |
| `npm run pantalla` | Pruebas en pantalla: abren el juego en un navegador sin ventana (`pruebas/pantalla`) |
| `npm run verificar` | Tipos, pruebas, compilación y pruebas en pantalla |
