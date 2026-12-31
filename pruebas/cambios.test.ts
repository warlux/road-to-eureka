// La versión, las novedades y la firma (plan, 5.26): un solo número en todas partes, y un registro que se sabe leer.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { AUTOR, CAMBIOS, leerCambios, VERSION } from '../src/juego/cambios.ts';

const json = (archivo: string) => JSON.parse(readFileSync(archivo, 'utf8')) as { version: string; author: string; packages: Record<string, { version: string }> };

describe('la versión', () => {
  test('es la misma en la portada, en package.json, en package-lock.json y en lo último del registro', () => {
    const { version } = json('package.json');
    expect(VERSION).toBe(version);
    expect(CAMBIOS[0]!.version).toBe(version);
    expect(json('package-lock.json').version).toBe(version);
    expect(json('package-lock.json').packages['']!.version).toBe(version);
  });

  test('van de la más nueva a la más vieja, sin repetirse', () => {
    const valor = (v: string): number => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
    for (const { version } of CAMBIOS) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    for (const [i, { version }] of CAMBIOS.entries()) if (i) expect(valor(version)).toBeLessThan(valor(CAMBIOS[i - 1]!.version));
  });
});

test('la firma es el seudónimo, también en package.json y en la página', () => {
  expect(AUTOR).toBe('Warlux');
  expect(json('package.json').author).toBe(AUTOR);
  expect(readFileSync('index.html', 'utf8')).toContain(`<meta name="author" content="${AUTOR}" />`);
});

describe('el registro', () => {
  test('cada versión lleva su fecha, su resumen y algo que contar, y no le queda nada de Markdown', () => {
    for (const { version, fecha, resumen, partes } of CAMBIOS) {
      expect(fecha, version).toMatch(/^\d{1,2} de [a-z]+ de \d{4}$/);
      expect(resumen, version).not.toBe('');
      expect(partes.length, version).toBeGreaterThan(0);
      for (const { titulo, puntos } of partes) {
        expect(titulo).not.toBe('');
        expect(puntos.length, titulo).toBeGreaterThan(0);
        for (const p of [resumen, titulo, ...puntos]) expect(p).not.toMatch(/[*_`#[\]]|: /);
      }
    }
  });

  test('se lee igual con finales de línea de Windows, y lo de antes de la primera versión no cuenta', () => {
    const texto = '# Título\n\nHola\n\n## 0.2.0 · 1 de enero de 2027\n\nResumen\nen dos líneas.\n\n### Nuevo\n\n- Uno\n- Dos\n\n## 0.1.0 · 31 de diciembre de 2026\n\nPrimera.\n\n### Algo\n\n- Tres\n';
    const esperado = [
      { version: '0.2.0', fecha: '1 de enero de 2027', resumen: 'Resumen en dos líneas.', partes: [{ titulo: 'Nuevo', puntos: ['Uno', 'Dos'] }] },
      { version: '0.1.0', fecha: '31 de diciembre de 2026', resumen: 'Primera.', partes: [{ titulo: 'Algo', puntos: ['Tres'] }] },
    ];
    expect(leerCambios(texto)).toEqual(esperado);
    expect(leerCambios(texto.replaceAll('\n', '\r\n'))).toEqual(esperado);
    expect(leerCambios('')).toEqual([]);
  });
});
