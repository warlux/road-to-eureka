// Cómo se ve el carro: volando, cayendo, hundiéndose, estallando y a salvo tras un golpe del jefe.
import { describe, expect, test } from 'vitest';
import { MUERTE, PARPADEO, VUELO_ESCALA } from '../src/juego/ajustes.ts';
import { cuerpoCarro, subido } from '../src/juego/cuerpoCarro.ts';
import { MUERTE_MS, pasos } from '../src/nucleo/constantes.ts';
import { jugadorInicial, type EstadoSim } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

/** Un nivel cualquiera, con esto cambiado. */
const con = (cambia: (e: EstadoSim) => void = () => {}): EstadoSim => {
  const estado = structuredClone(new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'O')]), jugadorInicial()).estado) as EstadoSim;
  cambia(estado);
  return estado;
};
const vivo = { hueco: null, quieto: false } as const;
const ENTERO = { t: null, caida: 0, mecha: 0, agua: null, alCentro: 0, alza: 0, visible: true, blanco: false, opacidad: 1, giro: 0, talla: 1 };

test('conduciendo, es su dibujo tal cual', () => {
  expect(cuerpoCarro(con(), 1, vivo)).toEqual(ENTERO);
});

test('volando crece hasta la mitad del salto y vuelve a su tamaño', () => {
  const en = (parte: number): number => cuerpoCarro(con((e) => {
    e.paso = 100 + Math.round(45 * parte);
    e.vuelo = { ...e.vuelo, lado: 'E', inicio: 99, duracion: 45 } as EstadoSim['vuelo'];
  }), 0, vivo).talla;
  expect(en(0)).toBeCloseTo(1);
  expect(en(0.5)).toBeCloseTo(1 + VUELO_ESCALA, 2);
  expect(en(1)).toBeCloseTo(1);
});

test('al cruzar un puente por encima sube poco a poco, llega arriba en el hueco y vuelve a bajar', () => {
  for (const tablero of ['H', 'V'] as const) {
    const a = (d: number): number => subido(tablero, tablero === 'H' ? { x: d, y: 50 } : { x: 50, y: d });
    expect([0, 12, 50, 88, 100].map(a)).toEqual([0, 0, 1, 0, 0]);
    expect(a(18)).toBeGreaterThan(0);
    expect(a(18)).toBeLessThan(a(21));
    expect(a(30)).toBe(1);
  }
  const arriba = cuerpoCarro(con(), 1, { ...vivo, sobre: 1 });
  expect(arriba.talla).toBeGreaterThan(1.05);
  expect(arriba.talla).toBeLessThan(1.2);
  expect({ ...arriba, alza: 0, talla: 1 }).toEqual(ENTERO);
});

describe('muerto', () => {
  /** A los `ms` de morir. */
  const a = (ms: number, hueco: 'agua' | 'otro' | null, quieto = false) => cuerpoCarro(con((e) => {
    e.paso = 1000;
    e.reapareceEn = 1000 + pasos(MUERTE_MS) - pasos(ms);
  }), 1, { hueco, quieto });

  test('por un golpe tiembla, parpadea en blanco, crece y desaparece al estallar', () => {
    const antes = Array.from({ length: 8 }, (_, i) => a((MUERTE.estallaMs * i) / 8, null));
    expect(antes.some((c) => c.blanco) && antes.some((c) => !c.blanco)).toBe(true);
    expect(antes.every((c) => c.visible && c.caida === 0 && c.agua === null)).toBe(true);
    expect(antes.at(-1)!.talla).toBeGreaterThan(1.1);
    expect(a(MUERTE.estallaMs + 50, null)).toMatchObject({ mecha: 1, visible: false });
  });

  test('en un abismo va hacia su centro, encoge dando vueltas y desaparece', () => {
    const [pronto, tarde] = [a(MUERTE.caidaMs * 0.3, 'otro'), a(MUERTE.caidaMs * 0.8, 'otro')];
    expect(tarde.talla).toBeLessThan(pronto.talla);
    expect(tarde.giro).toBeGreaterThan(pronto.giro);
    expect(tarde.alCentro).toBeGreaterThan(pronto.alCentro);
    expect(a(MUERTE.caidaMs + 50, 'otro')).toMatchObject({ caida: 1, alCentro: 1, mecha: 0, visible: false });
  });

  test('en el agua flota y se hunde, sin estallar ni caer', () => {
    expect(a(600, 'agua')).toMatchObject({ caida: 0, mecha: 0, alCentro: 1, opacidad: 1, visible: true });
    expect(a(MUERTE_MS, 'agua')).toMatchObject({ opacidad: 0, visible: false });
  });
});

test('a salvo tras el golpe de un jefe parpadea, y al final se ve entero', () => {
  const opacidades = Array.from({ length: 60 }, (_, i) => cuerpoCarro(con((e) => {
    e.paso = 500 + i;
    e.invencibleHasta = 560;
  }), 1, vivo).opacidad);
  expect(new Set(opacidades)).toEqual(new Set([1, PARPADEO.opacidad]));
  expect(cuerpoCarro(con((e) => {
    e.paso = 560;
    e.invencibleHasta = 560;
  }), 1, vivo).opacidad).toBe(1);
});
