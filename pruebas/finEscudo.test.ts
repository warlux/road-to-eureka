import { describe, expect, test } from 'vitest';
import { EN_PRUEBA, ESCUDO } from '../src/juego/ajustes.ts';
import { finDelEscudo, FINALES } from '../src/juego/finEscudo.ts';
import { ESCUDO_MS, PASO_MS } from '../src/nucleo/constantes.ts';

const PASOS = Math.round(ESCUDO_MS / PASO_MS);
/** Lo que se ve en cada paso, desde que se enciende hasta que se vence. */
const fuerzas = (final: number): number[] => Array.from({ length: PASOS + 1 }, (_, n) => finDelEscudo(ESCUDO_MS - n * PASO_MS, final).fuerza);
/** Pasos en los que está más apagado, o más encendido, que a los lados. */
const extremos = (f: readonly number[], signo: 1 | -1): number[] => f.flatMap((v, i) => (i > 0 && i < f.length - 1 && signo * v > signo * f[i - 1]! && signo * v >= signo * f[i + 1]! ? [i] : []));

describe.each(FINALES.map((nombre, i) => [nombre, i + 1] as const))('final del escudo: %s', (_, final) => {
  const f = fuerzas(final);

  test('se ve entero hasta los últimos segundos', () => {
    const antes = Math.floor((ESCUDO_MS - ESCUDO.finMs) / PASO_MS);
    expect(f.slice(0, antes).every((v) => v === 1)).toBe(true);
    expect(f.slice(antes).some((v) => v < 0.5)).toBe(true);
  });

  test('no se sale de 0 a 1, ni ninguna de sus placas', () => {
    for (let n = 0; n <= PASOS; n++) {
      const a = finDelEscudo(ESCUDO_MS - n * PASO_MS, final);
      for (const v of [a.fuerza, a.blanco, ...Array.from({ length: 30 }, (__, k) => a.placa(k))]) expect(v >= 0 && v <= 1, `${n}: ${v}`).toBe(true);
    }
  });
});

describe('el final elegido', () => {
  const f = fuerzas(EN_PRUEBA.finEscudo);
  const [crestas, valles] = [extremos(f, 1), extremos(f, -1)];

  test('late despacio y cada vez más deprisa, sin pasar de cuatro veces por segundo', () => {
    expect(valles).toHaveLength(ESCUDO.latidos);
    const entre = valles.slice(1).map((v, i) => (v - valles[i]!) * PASO_MS);
    expect(entre[0]).toBeGreaterThan(700);
    // Con un paso de margen, que es lo que se redondea.
    for (let i = 1; i < entre.length; i++) expect(entre[i], `${i}`).toBeLessThanOrEqual(entre[i - 1]! + PASO_MS + 0.01);
    expect(Math.min(...entre)).toBeGreaterThanOrEqual(250);
  });

  test('se va difuminando: cada vez que se enciende se ve menos, y desde el primer latido se nota', () => {
    for (let i = 1; i < crestas.length; i++) expect(f[crestas[i]!], `${i}`).toBeLessThan(f[crestas[i - 1]!]!);
    expect(f[valles[0]!]).toBeLessThan(0.35);
  });

  test('acaba encendido: mientras protege se ve, y se deshace al vencerse', () => {
    expect(f.at(-1)).toBeGreaterThan(0.4);
  });
});
