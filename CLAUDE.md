# Road to Eureka

Juego de laberintos para navegador: un auto descubre el mapa bloque a bloque hasta el túnel EUREKA.
Es la nueva versión de JuegoWarlux (Java Swing), con TypeScript, Phaser 4, Vite y Vitest.

El plan, ya aprobado, está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md). Sus secciones 4, 5 y 6
son normativas: si el código Java y el plan difieren, manda el plan.

## Cómo se trabaja

- Una sesión = un grupo de tareas de la tabla de la sección 8. Leer las secciones 0, 4, 5 y 6 y sus tareas.
- Por cada tarea: cumplir sus criterios de aceptación, marcar su casilla en el plan y hacer un commit.

## Reglas

1. El repositorio Java `../JuegoWarlux` es **solo lectura**: es la referencia. Todo lo nuevo va aquí.
2. Nada de mecánicas nuevas antes del hito de paridad (fin de la fase 6), salvo el minimapa y lo de 5.9 a 5.19 (T4.5 a T4.9, T5.4 a T5.6, T6.5, T6.6 y T9.1).
3. `src/nucleo` es TypeScript puro y determinista: no importa Phaser ni usa `window`, `document`,
   `Date`, `performance`, `Math.random`, `setTimeout` ni `setInterval`. Lo vigila `pruebas/pureza.test.ts`.
4. Una tarea termina cuando `npm run verificar` pasa y se cumplen sus criterios.
   Si algo no se pudo comprobar, se dice.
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
| `npm run verificar` | Tipos, pruebas y compilación |
