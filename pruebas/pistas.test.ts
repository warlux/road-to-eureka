import { describe, expect, test } from 'vitest';
import type { Caja } from '../src/nucleo/geometria.ts';
import { desdeModeloV1, LADOS, MODELOS_V1, solidosFijos } from '../src/nucleo/pistas.ts';
// Sacado de las clases Java con herramientas/extraer-fixture-modelos.ts.
import fixture from './modelos-v1.json';

/** Pinta los rectángulos en los 100×100 píxeles de una pista. */
function pintar(cajas: readonly Caja[]): string[] {
  const pixeles = new Uint8Array(100 * 100);
  for (const { x, y, w, h } of cajas) {
    for (let fila = y; fila < y + h; fila++) pixeles.fill(1, fila * 100 + x, fila * 100 + x + w);
  }
  return Array.from({ length: 100 }, (_, fila) => pixeles.slice(fila * 100, (fila + 1) * 100).join(''));
}

const modelos = Object.entries(fixture);

test('el catálogo tiene los mismos 56 modelos que v1', () => {
  expect(modelos).toHaveLength(56);
  expect([...MODELOS_V1].sort()).toEqual(Object.keys(fixture).sort());
});

test.each(modelos)('%s coincide con la clase Java', (nombre, java) => {
  const pista = desdeModeloV1(nombre);
  const cajasJava = java.solidos.map(([x = 0, y = 0, w = 0, h = 0]) => ({ x, y, w, h }));

  expect(pintar(solidosFijos(pista))).toEqual(pintar(cajasJava));
  expect(pista.flechas.join('')).toBe(java.flechas);
});

test.each(MODELOS_V1)('%s tiene los lados en orden NSEO', (nombre) => {
  const { brazos, flechas } = desdeModeloV1(nombre);

  expect(brazos).toEqual(LADOS.filter((l) => brazos.includes(l)));
  expect(flechas).toEqual(LADOS.filter((l) => flechas.includes(l)));
  expect(brazos).toEqual(expect.arrayContaining([...flechas]));
});

describe('desdeModeloV1', () => {
  test('da el tipo y los datos propios de cada pista', () => {
    expect(desdeModeloV1('pSaltoE')).toEqual({ tipo: 'rampa', brazos: ['E', 'O'], flechas: [], rampa: 'E' });
    expect(desdeModeloV1('pPuenteV')).toEqual({ tipo: 'puente', brazos: ['N', 'S', 'E', 'O'], flechas: [], tablero: 'V' });
    expect(desdeModeloV1('pRectaTunel').tipo).toBe('tunel');
    expect(desdeModeloV1('pAbismo').tipo).toBe('abismo');
    expect(desdeModeloV1('pAgua').tipo).toBe('agua');
    expect(desdeModeloV1('pCurvaSO').tipo).toBe('pista');
  });

  test.each(['', 'pCurvaNS', 'pInterseccionTN1WayS', 'pInterseccionTN1WayNN', 'PCruce', 'toString'])(
    'rechaza "%s" con un error claro',
    (nombre) => {
      expect(() => desdeModeloV1(nombre)).toThrow(`Modelo de pista v1 desconocido: "${nombre}"`);
    },
  );
});
