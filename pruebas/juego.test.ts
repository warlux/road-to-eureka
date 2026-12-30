// Partes de la vista que no necesitan Phaser.
import { describe, expect, test } from 'vitest';
import { describirPista } from '../src/nucleo/descripcion.ts';
import { indexar } from '../src/nucleo/nivel.ts';
import { CASILLAS_VISIBLES, ladoCasilla } from '../src/juego/ajustes.ts';
import { Bucle } from '../src/juego/bucle.ts';
import { estadoPista } from '../src/juego/vision.ts';
import { Conductor } from './conductor.ts';
import { nivel, original, pista, tunel } from './niveles.ts';

describe('bucle de paso fijo', () => {
  test('da 60 pasos por segundo con cualquier frecuencia de pantalla', () => {
    for (const hz of [30, 60, 75, 144, 240]) {
      const bucle = new Bucle();
      let pasos = 0;
      for (let i = 0; i < hz * 10; i++) pasos += bucle.avanzar(1000 / hz);
      expect(Math.abs(pasos - 600)).toBeLessThanOrEqual(1);
      expect(bucle.alfa).toBeGreaterThanOrEqual(0);
      expect(bucle.alfa).toBeLessThan(1);
    }
  });

  test('tras una pausa larga no hay avalancha', () => {
    expect(new Bucle().avanzar(60_000)).toBeLessThanOrEqual(6);
  });
});

test('la casilla mide px enteros y depende del lado corto', () => {
  expect(ladoCasilla(1280, 720)).toBe(180);
  expect(ladoCasilla(720, 1280)).toBe(180);
  expect(ladoCasilla(1280, 720, 6)).toBe(120);
  for (let h = 300; h < 1500; h += 7) {
    expect(Number.isInteger(ladoCasilla(2000, h))).toBe(true);
    expect(ladoCasilla(2000, h) * CASILLAS_VISIBLES).toBeLessThanOrEqual(h);
  }
});

test('texto de una casilla', () => {
  const n1 = original('n1');
  const en = (x: number, y: number) => describirPista(n1.pistas[indexar(n1.pistas)(x, y)!]!);

  expect(en(6, 19)).toBe('(6, 19) · bloque 25 · rampa N');
  expect(en(17, 34)).toBe('(17, 34) · bloque 13 · puente H');
  expect(en(11, 19)).toBe('(11, 19) · bloque 34 · pista SEO con flecha SO · llaveN');
  expect(describirPista(tunel(3, 4))).toBe('(3, 4) · bloque 1 · túnel');
});

describe('lo que se ve de cada pista', () => {
  test('una flecha hacia otro bloque: antes, durante y después de cruzarla', () => {
    const pistas = [pista(0, 0, 'EO'), pista(1, 0, 'NEO', { bloque: '2', flechas: ['O'] }), pista(1, -1, 'S', { bloque: '2' })];
    const c = new Conductor(nivel(pistas));
    const ver = (i: number) => estadoPista(pistas, indexar(pistas), c.estado, i);

    expect(ver(0).centro).toBe('activo');
    expect(ver(1)).toMatchObject({ centro: 'oculto', brazos: { O: 'activo', N: 'oculto', E: 'oculto' } });

    c.hasta('E', () => c.estado.fase === 'entrando');
    expect(ver(0).centro).toBe('descubierto');
    expect(ver(1)).toMatchObject({ centro: 'oculto', brazos: { O: 'descubierto', E: 'oculto' } });

    c.hasta('E', () => c.estado.fase === 'activo');
    expect(ver(1)).toMatchObject({ centro: 'activo', brazos: { O: 'descubierto', N: 'activo', E: 'activo' } });
  });

  test('el brazo de entrada desde un bloque sin descubrir se ve apagado', () => {
    const pistas = [pista(0, 0, 'EO', { flechas: ['O'] }), pista(-1, 0, 'E', { bloque: '2' })];
    const c = new Conductor(nivel(pistas));
    const ver = (i: number) => estadoPista(pistas, indexar(pistas), c.estado, i);

    expect(ver(0)).toMatchObject({ centro: 'activo', brazos: { O: 'descubierto', E: 'activo' } });
    expect(ver(1).centro).toBe('oculto');
  });

  test('una flecha del mismo bloque o que no da a nada va con su pista', () => {
    const pistas = [pista(0, 0, 'EO', { flechas: ['O'] }), pista(1, 0, 'EO', { flechas: ['O'] })];
    const c = new Conductor(nivel(pistas));

    for (const i of [0, 1]) expect(estadoPista(pistas, indexar(pistas), c.estado, i).brazos.O).toBe('activo');
  });

  test('en un puente solo se enciende el eje por el que se circula', () => {
    const pistas = [pista(0, 0, 'EO'), pista(1, 0, 'NSEO', { tipo: 'puente', tablero: 'H' })];
    const c = new Conductor(nivel(pistas));
    const ver = () => estadoPista(pistas, indexar(pistas), c.estado, 1);
    expect(ver().brazos).toEqual({ N: 'activo', S: 'activo', E: 'activo', O: 'activo' });

    c.hastaPista('E', 1, 0);
    expect(ver()).toEqual({ centro: 'descubierto', brazos: { N: 'descubierto', S: 'descubierto', E: 'activo', O: 'activo' } });
  });
});
