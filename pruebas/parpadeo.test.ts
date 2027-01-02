import { describe, expect, test } from 'vitest';
import { ESCUDO } from '../src/juego/ajustes.ts';
import { aguanteDelEscudo } from '../src/juego/parpadeo.ts';
import { ESCUDO_MS, PASO_MS } from '../src/nucleo/constantes.ts';

describe('parpadeo del escudo al acabarse', () => {
  /** Lo que se ve en cada paso, desde que se enciende hasta el último en el que aún protege. */
  const visto = Array.from({ length: Math.round(ESCUDO_MS / PASO_MS) }, (_, n) => aguanteDelEscudo(ESCUDO_MS - n * PASO_MS));
  /** Cuántos pasos seguidos dura cada rato sin verse. */
  const apagones = visto.map((v) => (v < 0.5 ? '0' : '1')).join('').split(/1+/).filter(Boolean).map((t) => t.length);

  test('hasta los últimos 5 segundos se ve entero', () => {
    const primero = visto.findIndex((v) => v < 1);
    expect(Math.abs(primero * PASO_MS - (ESCUDO_MS - 5000))).toBeLessThanOrEqual(2 * PASO_MS);
  });

  test('pasa de verse del todo a no verse nada, cada vez más despacio', () => {
    expect(Math.min(...visto)).toBe(0);
    expect(apagones).toHaveLength(ESCUDO.parpadeos.length);
    for (let i = 1; i < apagones.length; i++) expect(apagones[i], `${i}`).toBeGreaterThan(apagones[i - 1]!);
  });

  test('nunca más de tres parpadeos por segundo, que cansan la vista', () => {
    for (const ms of ESCUDO.parpadeos) expect(ms).toBeGreaterThan(1000 / 3);
  });

  test('se ve entero justo antes de vencerse: cuando desaparece, es que ya no protege', () => {
    expect(visto.slice(-20).every((v) => v === 1)).toBe(true);
  });
});
