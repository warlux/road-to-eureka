// Guion del viaje por el túnel de meta (plan, 5.20).
import { describe, expect, test } from 'vitest';
import { VECINO } from '../src/nucleo/pistas.ts';
import { VIAJE } from '../src/juego/ajustes.ts';
import { encendidas, girarCaja, GIRO_VIAJE, perfil, tomaEn, VIAJE_LUZ_MS, VIAJE_MS, type Punto3, type Salida } from '../src/juego/viaje.ts';

const punto = (a: Punto3, b: Punto3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const FIN = VIAJE_MS - VIAJE.luzMs;

describe.each(['E', 'O', 'S', 'N'] as const)('viaje hacia el %s', (lado) => {
  const { rumbo, guinada, punto: girar } = GIRO_VIAJE[lado];
  const [dx, dy] = VECINO[lado];
  /** El carro, en el nivel: ha entrado 11 px y va 4 a un lado. */
  const carro = girar({ x: 11 * dx + 4 * dy, y: 11 * dy - 4 * Math.abs(dx) });
  const salida: Salida = { rumbo, guinada, carro, alto: 500 };
  const toma = (ms: number) => tomaEn(ms, salida);

  test('empieza viendo exactamente lo mismo que el juego: desde encima del carro, con el norte arriba', () => {
    const { ojo, frente, arriba, campo, alza, blanco } = toma(0);
    expect(alza).toBe(0);
    expect(blanco).toBe(0);
    expect(carro.x).toBe(11 * rumbo);
    expect(ojo[0]).toBeCloseTo(carro.x);
    expect(ojo[1]).toBeCloseTo(carro.y);
    expect(2 * ojo[2] * Math.tan(campo / 2)).toBeCloseTo(500);
    [0, 0, -1].forEach((v, i) => expect(frente[i]).toBeCloseTo(v));
    // Lo que en el nivel es el norte.
    const norte = girar({ x: 0, y: -1 });
    [norte.x, norte.y, 0].forEach((v, i) => expect(arriba[i]).toBeCloseTo(v));
  });

  test('la cámara no da saltos, nunca baja del suelo ni se sale del túnel, y siempre está derecha', () => {
    let antes = toma(0);
    for (let ms = 5; ms <= VIAJE_MS; ms += 5) {
      const t = toma(ms);
      const paso = Math.hypot(...t.ojo.map((v, i) => v - antes.ojo[i]!));
      expect(paso).toBeLessThan(9);
      expect(Math.hypot(...t.frente)).toBeCloseTo(1);
      expect(punto(t.frente, t.arriba)).toBeCloseTo(0);
      expect(punto(t.frente, antes.frente)).toBeGreaterThan(0.999);
      expect(Math.abs(t.campo - antes.campo)).toBeLessThan(0.02);
      const s = t.ojo[0] * rumbo;
      const sobreElSuelo = t.ojo[2] - (ms > VIAJE.alzaMs ? perfil(s).z : 0);
      expect(sobreElSuelo).toBeGreaterThan(5);
      if (s > 0 && ms > VIAJE.alzaMs) expect(sobreElSuelo).toBeLessThan(VIAJE.alto);
      expect(t.s).toBeGreaterThanOrEqual(antes.s - 1e-9);
      antes = t;
    }
  });

  test('acaba mirando de frente, sentado en el carro y casi en la salida', () => {
    const { ojo, frente, s, letras, blanco } = toma(FIN);
    expect(frente[0] * rumbo).toBeGreaterThan(0.97);
    expect(frente[2]).toBeGreaterThan(0); // subiendo hacia la luz
    expect(ojo[0]).toBeCloseTo(rumbo * (s - 1));
    expect(ojo[1]).toBeCloseTo(0);
    expect(s).toBeCloseTo(VIAJE.largo - 12);
    expect(letras).toEqual([1, 1, 1, 1, 1, 1]);
    expect(blanco).toBe(1);
    expect(toma(VIAJE_LUZ_MS).blanco).toBe(0);
  });

  test('las seis letras se encienden en orden, una a una y cada vez más seguidas', () => {
    const cuando: number[] = [];
    for (let ms = 0; ms < FIN; ms += 5) for (const i of encendidas(toma(ms), toma(ms + 5))) cuando[i] = ms;
    expect(cuando).toHaveLength(6);
    const huecos = cuando.slice(1).map((v, i) => v - cuando[i]!);
    expect(Math.min(...huecos)).toBeGreaterThan(80);
    huecos.slice(1).forEach((h, i) => expect(h).toBeLessThanOrEqual(huecos[i]! + 5));
    expect(cuando.at(-1)).toBeLessThan(VIAJE_LUZ_MS);
  });
});

test('el túnel baja desde la boca, bien por debajo del nivel, y remonta un poco hacia la salida; su pendiente es la de su altura', () => {
  for (const s of [-50, 0]) {
    expect(perfil(s).z).toBeCloseTo(0);
    expect(perfil(s).pendiente).toBeCloseTo(0);
  }
  const fondo = Math.min(...Array.from({ length: VIAJE.largo }, (_, s) => perfil(s).z));
  expect(fondo).toBeLessThan(-500);
  expect(perfil(VIAJE.largo).z).toBeGreaterThan(fondo + 10);
  for (let s = 5; s < VIAJE.largo; s += 5) expect((perfil(s + 0.01).z - perfil(s - 0.01).z) / 0.02).toBeCloseTo(perfil(s).pendiente, 3);
});

test('un túnel vertical se gira para ir al este, sin reflejarlo; los de oeste a este no se tocan', () => {
  for (const lado of ['N', 'S'] as const) {
    const { punto: girar, rumbo } = GIRO_VIAJE[lado];
    const [dx, dy] = VECINO[lado];
    expect(girar({ x: dx, y: dy })).toEqual({ x: expect.closeTo(1), y: expect.closeTo(0) });
    expect(rumbo).toBe(1);
    const [e, s] = [girar({ x: 1, y: 0 }), girar({ x: 0, y: 1 })];
    expect(e.x * s.y - e.y * s.x).toBeCloseTo(1); // un giro: un reflejo daría −1, y el rótulo saldría al revés
  }
  const caja = { x: 3, y: -5, w: 10, h: 2 };
  expect(girarCaja(GIRO_VIAJE.O, caja)).toEqual(caja);
  expect(girarCaja(GIRO_VIAJE.S, caja)).toEqual({ x: -5, y: -13, w: 2, h: 10 });
  expect(girarCaja(GIRO_VIAJE.N, caja)).toEqual({ x: 3, y: 3, w: 2, h: 10 });
});
