import { describe, expect, test } from 'vitest';
import { contiene, intersecta, moverEje, type Muro } from '../src/nucleo/geometria.ts';

const carro = (x: number, y: number) => ({ x, y, w: 20, h: 20 });

describe('moverEje', () => {
  const pared: Muro = { x: 100, y: 0, w: 30, h: 100 };

  test('sin obstáculos avanza todo y devuelve lo avanzado', () => {
    const c = carro(10, 40);

    expect(moverEje(c, 'x', 5, [pared])).toBe(5);
    expect(c).toEqual(carro(15, 40));
  });

  test.each([
    ['hacia E', 'x', 50, carro(70, 40), carro(80, 40)],
    ['hacia O', 'x', -50, carro(140, 40), carro(130, 40)],
    ['hacia S', 'y', 50, carro(100, 110), carro(100, 130)],
    ['hacia N', 'y', -50, carro(100, -35), carro(100, -35 - 50)],
  ] as const)('choque de frente %s', (_, eje, delta, inicio, fin) => {
    const muros = eje === 'x' ? [pared] : [{ x: 90, y: 150, w: 40, h: 10 }];
    const c = { ...inicio };

    moverEje(c, eje, delta, muros);

    expect(c).toEqual(fin);
  });

  test('al chocar en un eje se desliza por el otro', () => {
    const c = carro(75, 40);

    expect(moverEje(c, 'x', 10, [pared])).toBe(5);
    expect(moverEje(c, 'y', 10, [pared])).toBe(10);
    expect(c).toEqual(carro(80, 50));
  });

  test.each([
    [500, carro(0, 0), 30],
    [-500, carro(200, 0), 52],
  ])('no atraviesa un muro de 2 px con un avance de %d', (delta, c, x) => {
    moverEje(c, 'x', delta, [{ x: 50, y: 0, w: 2, h: 40 }]);

    expect(c.x).toBe(x);
  });

  test('entre varios muros se queda en el más cercano, vengan en el orden que vengan', () => {
    const lejos: Muro = { x: 300, y: 0, w: 2, h: 100 };
    for (const muros of [[pared, lejos], [lejos, pared]]) {
      const c = carro(0, 40);

      moverEje(c, 'x', 1000, muros);

      expect(c.x).toBe(80);
    }
  });

  test('rozar la esquina de un muro por el costado no frena', () => {
    const c = carro(70, 100); // su borde superior coincide con el inferior de la pared

    expect(moverEje(c, 'x', 50, [pared])).toBe(50);
  });

  // Flecha del brazo E: plano sin grosor que frena solo a quien va hacia E.
  const flecha: Muro = { x: 70, y: 30, w: 0, h: 40, solo: 'E' };

  test('muro direccional: frena en su sentido', () => {
    const c = carro(30, 40);

    moverEje(c, 'x', 100, [flecha]);

    expect(c.x).toBe(50);
  });

  test('muro direccional: deja pasar en el sentido contrario', () => {
    const c = carro(90, 40);

    expect(moverEje(c, 'x', -60, [flecha])).toBe(-60);
    expect(c.x).toBe(30);
  });

  test('muro direccional vertical en ambos sentidos', () => {
    const plano: Muro = { x: 30, y: 30, w: 40, h: 0, solo: 'N' };
    const subiendo = carro(40, 50);
    const bajando = carro(40, 0);

    moverEje(subiendo, 'y', -100, [plano]);
    moverEje(bajando, 'y', 100, [plano]);

    expect([subiendo.y, bajando.y]).toEqual([30, 100]);
  });

  test('ya apoyado en el muro: no avanza contra él pero sí se aparta y se desliza', () => {
    const c = carro(80, 40);

    expect(moverEje(c, 'x', 10, [pared])).toBe(0);
    expect(moverEje(c, 'y', 10, [pared])).toBe(10);
    expect(moverEje(c, 'x', -10, [pared])).toBe(-10);
  });

  test('ya apoyado con un error de redondeo, no se cuela', () => {
    const c = carro(80 + 1e-9, 40);

    expect(moverEje(c, 'x', 10, [pared])).toBe(0);
  });

  test('con un muro encima puede salir', () => {
    const c = carro(110, 40);

    expect(moverEje(c, 'x', -5, [pared])).toBe(-5);
    expect(moverEje(c, 'x', 5, [pared])).toBe(5);
  });
});

describe('intersecta y contiene', () => {
  const zona = { x: 30, y: 30, w: 40, h: 40 };

  test('solaparse cuenta y tocarse no', () => {
    expect(intersecta(carro(20, 40), zona)).toBe(true);
    expect(intersecta(zona, carro(20, 40))).toBe(true);
    expect(intersecta(carro(10, 40), zona)).toBe(false);
    expect(intersecta(carro(70, 70), zona)).toBe(false);
  });

  test('contiene incluye los bordes y pide la caja entera', () => {
    expect(contiene(zona, carro(30, 30))).toBe(true);
    expect(contiene(zona, carro(50, 50))).toBe(true);
    expect(contiene(zona, carro(29, 40))).toBe(false);
    expect(contiene(zona, carro(40, 51))).toBe(false);
    expect(contiene(carro(40, 40), zona)).toBe(false);
  });
});
