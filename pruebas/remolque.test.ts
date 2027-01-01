// La grúa que lleva el carro a casa tras un GAME OVER (etapa 2, 3.7).
import { describe, expect, test } from 'vitest';
import { MUNDO_DEV } from '../src/juego/niveles.ts';
import { Remolque, REMOLQUE } from '../src/juego/remolque.ts';
import { NODO, nodoDe } from '../src/nucleo/overworld.ts';

const PASO = 1000 / 60;
const TODOS = ['n1', 'n2', 'n0', 'n3', 'n4'];
const centro = (id: string): { x: number; y: number } => {
  const { x, y } = nodoDe(MUNDO_DEV, id);
  return { x: x + NODO / 2, y: y + NODO / 2 };
};
const lejos = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const giro = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe.each(TODOS)('desde %s', (nivel) => {
  const nuevo = (): Remolque => Remolque.de(MUNDO_DEV, nivel, TODOS)!;

  test('recoge el carro en el nivel y lo deja justo en casa, sin saltos ni giros bruscos', () => {
    const r = nuevo();
    expect(lejos(r.carro, centro(nivel))).toBeLessThan(1e-6);
    let antes = { carro: r.carro, grua: r.grua };
    while (!r.entregado) {
      r.avanzar(PASO);
      // Por fotograma: ni un salto, ni más de un octavo de vuelta. Y el cable no se estira ni se encoge de más.
      for (const que of ['carro', 'grua'] as const) {
        expect(lejos(r[que], antes[que])).toBeLessThan(30);
        expect(giro(r[que].angulo, antes[que].angulo)).toBeLessThan(Math.PI / 4);
      }
      if (r.entregado) break; // ya lo ha soltado
      expect(lejos(r.carro, r.grua)).toBeLessThan(REMOLQUE.largo + 1e-6);
      expect(lejos(r.carro, r.grua)).toBeGreaterThan(0.69 * REMOLQUE.largo);
      antes = { carro: r.carro, grua: r.grua };
    }
    expect(lejos(r.carro, centro(MUNDO_DEV.inicio))).toBeLessThan(1e-6);
  });

  test('es rápido, y después la grúa se va a su taller y desaparece', () => {
    const r = nuevo();
    let n = 0;
    for (; !r.entregado; n++) r.avanzar(PASO);
    expect(n * PASO).toBeGreaterThan(1200);
    expect(n * PASO).toBeLessThan(3500);
    expect(r.grua.alfa).toBe(1);
    while (!r.terminado) r.avanzar(PASO);
    expect(lejos(r.grua, centro('p0'))).toBeLessThan(1e-6);
    expect(r.grua.alfa).toBeLessThan(0.01);
  });
});

test('si ya está en casa, o no hay camino, no hay nada que remolcar', () => {
  expect(Remolque.de(MUNDO_DEV, MUNDO_DEV.inicio, [])).toBeNull();
  const aislado = { ...MUNDO_DEV, nodos: MUNDO_DEV.nodos.map((n) => (n.id === 'n1' ? { ...n, salidas: {} } : n)) };
  expect(Remolque.de(aislado, 'n1', [])).toBeNull();
});
