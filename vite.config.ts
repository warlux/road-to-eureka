import { defineConfig } from 'vite';
import { pluginNiveles } from './herramientas/plugin-niveles.ts';

// Tres páginas: el juego, el editor y la que usa este para probar un nivel. Solo se publica lo que ellas importan
// (y public/, si existe); referencia/ no llega a dist/.
export default defineConfig({
  base: './',
  plugins: [pluginNiveles()],
  build: {
    chunkSizeWarningLimit: 2000, // Phaser ocupa más que el límite de aviso por defecto
    rolldownOptions: {
      input: ['index.html', 'editor.html', 'probar.html'],
    },
  },
});
