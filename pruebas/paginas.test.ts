// Cada página lleva su icono, y el archivo existe.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test.each(readdirSync('.').filter((f) => f.endsWith('.html')))('%s tiene icono', (pagina) => {
  const iconos = [...readFileSync(pagina, 'utf8').matchAll(/<link rel="(?:icon|apple-touch-icon)" href="\/([^"]+)"/g)].map((m) => m[1]!);
  expect(iconos).toEqual([pagina === 'editor.html' ? 'icono-editor.svg' : 'icono.svg', 'icono.png']);
  for (const icono of iconos) expect(existsSync(`public/${icono}`), icono).toBe(true);
});

test('la web lleva el aviso de licencia de cada librería que incluye', () => {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { dev?: boolean; optional?: boolean; devOptional?: boolean }> };
  const incluidas = Object.entries(packages).filter(([k, p]) => k && !p.dev && !p.optional && !p.devOptional).map(([k]) => k);
  const limpio = (t: string): string => t.replaceAll('\r\n', '\n').trim();
  const avisos = limpio(readFileSync('public/licencias.txt', 'utf8'));
  expect(incluidas.length).toBeGreaterThan(0);
  for (const libreria of incluidas) {
    const archivo = readdirSync(libreria).find((f) => /^licen[sc]e/i.test(f))!;
    expect(avisos, libreria).toContain(limpio(readFileSync(`${libreria}/${archivo}`, 'utf8')));
  }
});
