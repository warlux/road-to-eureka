// Cada página lleva su icono, y el archivo existe.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test.each(readdirSync('.').filter((f) => f.endsWith('.html')))('%s tiene icono', (pagina) => {
  const iconos = [...readFileSync(pagina, 'utf8').matchAll(/<link rel="(?:icon|apple-touch-icon)" href="\/([^"]+)"/g)].map((m) => m[1]!);
  expect(iconos).toEqual([pagina === 'editor.html' ? 'icono-editor.svg' : 'icono.svg', 'icono.png']);
  for (const icono of iconos) expect(existsSync(`public/${icono}`), icono).toBe(true);
});
