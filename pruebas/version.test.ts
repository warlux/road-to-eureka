// La versión y la firma (plan, 5.26): un solo número en todas partes, y apuntado en el registro.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { AUTOR, VERSION } from '../src/juego/version.ts';

const json = (archivo: string) => JSON.parse(readFileSync(archivo, 'utf8')) as { version: string; author: string; packages: Record<string, { version: string }> };

const registro = readFileSync('CHANGELOG.md', 'utf8').replaceAll('\r\n', '\n');
/** Lo que cuenta cada versión, con su título. Lo de antes de la primera no cuenta. */
const versiones = registro
  .split(/^## /m)
  .slice(1)
  .map((trozo) => {
    const [titulo = '', ...resto] = trozo.split('\n');
    const [version = '', fecha = ''] = titulo.split(' · ');
    return { version, fecha, texto: resto.join('\n').trim() };
  });

describe('la versión', () => {
  test('es la misma en la portada, en package.json, en package-lock.json y en lo último del registro', () => {
    const { version } = json('package.json');
    expect(VERSION).toBe(version);
    expect(versiones[0]!.version).toBe(version);
    expect(json('package-lock.json').version).toBe(version);
    expect(json('package-lock.json').packages['']!.version).toBe(version);
  });

  test('van de la más nueva a la más vieja, sin repetirse', () => {
    const valor = (v: string): number => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
    for (const { version } of versiones) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    for (const [i, { version }] of versiones.entries()) if (i) expect(valor(version)).toBeLessThan(valor(versiones[i - 1]!.version));
  });

  test('cada una lleva su fecha y algo que contar', () => {
    for (const { version, fecha, texto } of versiones) {
      expect(fecha, version).toMatch(/^\d{1,2} de [a-z]+ de \d{4}$/);
      expect(texto, version).toMatch(/^- \S/m);
    }
  });
});

test('la firma es el seudónimo, también en package.json y en la página', () => {
  expect(AUTOR).toBe('Warlux');
  expect(json('package.json').author).toBe(AUTOR);
  expect(readFileSync('index.html', 'utf8')).toContain(`<meta name="author" content="${AUTOR}" />`);
});
