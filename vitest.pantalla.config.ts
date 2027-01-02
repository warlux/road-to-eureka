// Las pruebas en pantalla (plan, 5.28): abren el juego en un navegador. Van aparte, con `npm run pantalla`, porque necesitan uno instalado.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['pruebas/pantalla/**/*.pantalla.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Cada archivo abre su navegador: con más a la vez, irían más lentas.
    maxWorkers: 4,
  },
});
