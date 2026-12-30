// Señales del camino (plan, 5.9): topes, brazos con flecha que se cruzan y llave fantasma.
import { describe, expect, test } from 'vitest';
import { brazosCruzados } from '../src/juego/vision.ts';
import { indexar } from '../src/nucleo/nivel.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor, hacia } from './conductor.ts';
import { nivel, pista, tunel } from './niveles.ts';

const conductor = (pistas: PistaNivel[], bolsa = {}): Conductor => new Conductor(nivel(pistas), jugadorInicial(bolsa));

describe('topes', () => {
  /** Empuja hasta quedarse parado y comprueba que solo entonces hay tope. */
  const empujar = (c: Conductor, lado: 'N' | 'S' | 'E' | 'O') => {
    for (let n = 0; n < 200; n++) {
      const { x, y } = c.estado.carro;
      c.paso(hacia(lado));
      const quieto = c.estado.carro.x === x && c.estado.carro.y === y;
      expect(c.estado.topes).toEqual(quieto ? [lado] : []);
      if (quieto) return c;
    }
    throw new Error('No se detiene');
  };

  test('una pared, por los cuatro lados', () => {
    for (const lado of ['N', 'S', 'E', 'O'] as const) empujar(conductor([pista(0, 0, '')]), lado);
  });

  test('la puerta que se cierra al cambiar de bloque', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2' })]).hastaPista('E', 1, 0);
    empujar(c, 'O');

    expect(c.casilla).toEqual([1, 0]);
    expect(c.local(1, 0).x).toBeCloseTo(2);
  });

  test('la espalda de una flecha', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { flechas: ['O'] })]).hastaPista('E', 1, 0);
    c.hasta('E', () => c.local(1, 0).x > 31);

    expect(empujar(c, 'O').local(1, 0).x).toBeCloseTo(30);
  });

  test('un túnel cerrado; abierto ya no', () => {
    const c = conductor([tunel(0, 0, 'tunel'), tunel(1, 0), tunel(2, 0, 'tunelSalida')], { llaveN: 1 });
    empujar(c, 'E');
    c.usarItem('llaveN');
    c.paso(hacia('E'));

    expect(c.estado.topes).toEqual([]);
  });

  test('al soltar las teclas desaparece', () => {
    const c = empujar(conductor([pista(0, 0, '')]), 'N');
    c.paso();

    expect(c.estado.topes).toEqual([]);
  });

  test('en una esquina hay dos, y en diagonal por una pared solo el de la pared', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'O')]).mover('NO', 20);
    expect(c.estado.topes).toEqual(['O', 'N']);

    const { x } = c.estado.carro;
    c.paso(hacia('NE'));
    expect(c.estado.carro.x).toBeGreaterThan(x);
    expect(c.estado.topes).toEqual(['N']);
  });

  test('en vuelo y muerto no hay', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'NSEO', { tipo: 'abismo' })], { salto: 1 }).mover('N', 20);
    expect(c.estado.topes).toEqual(['N']);
    c.paso({ ...hacia('N'), mira: 'E', usarItem: true });
    expect(c.estado.vuelo).not.toBeNull();
    while (c.estado.vuelo) {
      expect(c.estado.topes).toEqual([]);
      c.paso(hacia('N'));
    }
    c.hasta('NE', () => muerto(c.estado));
    c.mover('NE', 10);

    expect(c.estado.topes).toEqual([]);
  });
});

test('brazos con flecha que se están cruzando', () => {
  const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO', { flechas: ['O'] })];
  const c = conductor(pistas);
  const cruzados = () => brazosCruzados(pistas, indexar(pistas), c.estado);
  const vistos: string[] = [];
  c.hasta('E', () => {
    const ahora = JSON.stringify(cruzados());
    if (vistos.at(-1) !== ahora) vistos.push(ahora);
    return c.local(1, 0).x > 45;
  });
  expect(vistos).toEqual(['[]', '[{"pista":1,"lado":"O"}]', '[]']);

  // Apoyarse en su espalda no es cruzarla.
  c.mover('O', 30);
  expect(cruzados()).toEqual([]);
});

describe('la llave fantasma es un secreto', () => {
  const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'llaveFantasma' }), pista(2, 0, 'EO', { item: 'robaObjetos' }), pista(3, 0, 'O')];

  test('se conoce al conseguir la primera, y no se olvida si la roban', () => {
    const c = conductor(pistas).hastaPista('E', 1, 0);
    expect(c.estado.conoceFantasma).toBe(false);
    c.hastaPista('E', 2, 0);
    expect(c.estado.conoceFantasma).toBe(true);
    c.hastaPista('E', 3, 0);

    expect(c.estado.jugador.bolsa.llaveFantasma).toBe(0);
    expect(c.estado.conoceFantasma).toBe(true);
  });

  test('quien entra al nivel con una ya la conoce', () => {
    expect(conductor(pistas, { llaveFantasma: 1 }).estado.conoceFantasma).toBe(true);
  });

  test('no abre un túnel que pide la normal, ni se gasta', () => {
    const c = conductor([tunel(0, 0, 'tunel'), tunel(1, 0), tunel(2, 0, 'tunelSalida')], { llaveFantasma: 1 });
    c.usarItem('llaveN');

    expect(c.eventos).toEqual([]);
    expect(c.estado.jugador.bolsa.llaveFantasma).toBe(1);
  });
});
