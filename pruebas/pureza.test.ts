import { describe, expect, test } from 'vitest';
import { revisarTexto } from './pureza';

// Vite lee los archivos como texto, subcarpetas incluidas. Si src/nucleo no existe, queda vacío.
const archivos = import.meta.glob<string>('../src/nucleo/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

test('src/nucleo es TypeScript puro', () => {
  const informe = Object.entries(archivos).flatMap(([ruta, texto]) =>
    revisarTexto(texto).map((v) => `${ruta.replace('../', '')}:${v.linea} ${v.motivo}`),
  );

  expect(informe).toEqual([]);
});

describe('revisarTexto', () => {
  test.each([
    ["import Phaser from 'phaser';", 'importa phaser'],
    ['import type { Scene } from "phaser";', 'importa phaser'],
    ["import 'phaser';", 'importa phaser'],
    ["export * from 'phaser/src/math';", 'importa phaser'],
    ["const p = await import('phaser');", 'importa phaser'],
    ["const p = require('phaser');", 'importa phaser'],
    ['const x = Math.random();', 'usa Math.random'],
    ['const x = Math?.random();', 'usa Math.random'],
    ["const x = Math['random']();", 'usa Math.random'],
    ['const t = Date.now();', 'usa Date'],
    ['const t = new Date();', 'usa Date'],
    ['const t = performance.now();', 'usa performance'],
    ['setTimeout(f, 10);', 'usa setTimeout'],
    ['setInterval(f, 10);', 'usa setInterval'],
    ['const ancho = window.innerWidth;', 'usa window'],
    ["globalThis.document.title = 'x';", 'usa document'],
    ['const s = `azar ${Math.random()}`;', 'usa Math.random'],
    ["const url = 'http://x'; setTimeout(f);", 'usa setTimeout'],
    ['const r = /\\/*/; setTimeout(f);', 'usa setTimeout'],
  ])('rechaza %s', (texto, motivo) => {
    expect(revisarTexto(texto)).toEqual([{ linea: 1, motivo }]);
  });

  test.each([
    '// Math.random, Date.now y window no se usan',
    'const miDate = 1; const updateDates = 2; const performanceMedia = 3;',
    '/* import Phaser from "phaser";\n   setTimeout(document) */',
    'const ventana = 1; const documentar = 2; const windowSize = 3; const miDocument = 4;',
    'const añowindow = 1; const window_ = 2; const $document = 3;',
    "const aviso = 'no uses setTimeout ni window';",
    'const s = `la window ${1 + 1} del document`;',
    "const motor = 'phaser';",
    "import { x } from './phaserFalso';",
    'const x = Math.floor(1.5); const r = azar.random();',
    'const mitad = total / 2; // window',
    'const r = /window|document/;',
  ])('acepta %s', (texto) => {
    expect(revisarTexto(texto)).toEqual([]);
  });

  test('indica la línea correcta tras comentarios y plantillas de varias líneas', () => {
    const texto = '/* uno\n dos */\r\nconst a = `tres\ncuatro`;\nDate.now();';

    expect(revisarTexto(texto)).toEqual([{ linea: 5, motivo: 'usa Date' }]);
  });
});
