import { defineConfig } from 'vite';

// Dos páginas: el juego y el editor. Solo se publica lo que ellas importan
// (y public/, si existe); referencia/ no llega a dist/.
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 2000, // Phaser ocupa más que el límite de aviso por defecto
    rolldownOptions: {
      input: ['index.html', 'editor.html'],
    },
  },
});
