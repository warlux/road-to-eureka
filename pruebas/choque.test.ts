// Aturdimiento y rebote al chocar con un obstáculo (plan, 5.9).
import { describe, expect, test } from 'vitest';
import type { ItemId } from '../src/nucleo/items.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import type { Lado } from '../src/nucleo/pistas.ts';
import { aturdido } from '../src/nucleo/sim/choque.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { aVelocidad, Conductor, hacia } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

const OBSTACULOS = ['bomba', 'muro', 'muroGrande', 'clavos'] as const;
const recta = (item?: ItemId): PistaNivel[] => [pista(0, 0, 'E'), pista(1, 0, 'EO', item && { item }), pista(2, 0, 'O')];
const conductor = (pistas: PistaNivel[], jugador: Jugador = jugadorInicial()): Conductor => new Conductor(nivel(pistas), jugador);
/** Va hacia `lados` hasta chocar. */
const chocar = (c: Conductor, lados = 'E'): Conductor => c.hasta(lados, () => c.tipos().includes('itemRecogido'));

describe('aturdimiento', () => {
  /** Lo que avanza en un paso tras chocar. Con una llanta pinchada, un 10 % menos. */
  const avance = (item: ItemId): number => (188 / 60) * (item === 'clavos' ? 0.9 : 1);

  test.each(OBSTACULOS)('%s: 21 pasos justos sin obedecer, y después responde', (item) => {
    const c = chocar(conductor(recta(item), jugadorInicial({ salto: 1 })));
    const { x, y } = c.estado.carro;
    for (let n = 0; n < 21; n++) {
      c.paso({ ...hacia('SE'), usarItem: true });
      expect(aturdido(c.estado)).toBe(true);
      expect(c.estado.carro.x).toBeLessThan(x);
      expect(c.estado.carro).toMatchObject({ y, mira: 'E' });
      expect(c.estado.topes).toEqual([]);
    }
    const quieto = c.estado.carro.x;
    expect(c.estado.jugador.bolsa.salto).toBe(1);
    c.paso(hacia('E'));

    expect(aturdido(c.estado)).toBe(false);
    expect(c.estado.carro.x).toBeCloseTo(quieto + avance(item));
  });

  test.each([...OBSTACULOS])('%s: el mismo obstáculo no golpea dos veces', (item) => {
    const c = chocar(conductor(recta(item))).hastaPista('E', 2, 0);
    c.hastaPista('O', 0, 0).hastaPista('E', 2, 0);

    expect(c.tipos().filter((t) => t === 'itemRecogido')).toHaveLength(1);
  });

  test.each(['moneda', 'peaje', 'robaObjetos', 'llaveN'] as const)('%s no aturde', (item) => {
    expect(chocar(conductor(recta(item))).estado.aturdidoHasta).toBe(0);
  });

  test.each(OBSTACULOS)('%s: con el escudo encendido no ocurre', (item) => {
    const c = conductor(recta(item), jugadorInicial({ escudo: 1 }));
    c.usarItem('escudo');
    chocar(c);
    const { x } = c.estado.carro;
    c.paso(hacia('E'));

    expect(c.estado.aturdidoHasta).toBe(0);
    expect(c.estado.carro.x).toBeCloseTo(x + avance(item));
  });

  test('el resto del mundo sigue, y se puede cambiar de item', () => {
    const c = chocar(conductor(recta('muro'), jugadorInicial({ salto: 1, escudo: 1 })));
    const { paso } = c.estado;
    c.paso({ siguienteItem: true });

    expect(c.estado).toMatchObject({ paso: paso + 1, seleccionado: 'escudo' });
  });

  test('el golpe que mata no aturde, y al reaparecer responde', () => {
    const c = chocar(conductor(recta('muro'), { ...jugadorInicial(), energia: 1 }));
    expect(muerto(c.estado)).toBe(true);
    expect(c.estado.aturdidoHasta).toBe(0);
    while (muerto(c.estado)) c.paso();
    c.paso(hacia('E'));

    expect(c.estado.carro.x).toBeCloseTo(40 + 188 / 60);
  });
});

describe('rebote', () => {
  /** Choca y espera a que se le pase. Devuelve lo que retrocedió hacia `lado`. */
  const retroceso = (c: Conductor, lados: string): { x: number; y: number } => {
    chocar(c, lados);
    const { x, y } = c.estado.carro;
    c.mover(lados, 21);
    return { x: c.estado.carro.x - x, y: c.estado.carro.y - y };
  };

  test('hacia el lado por el que llegó, también en diagonal', () => {
    const casos: [Lado, number, number, number, number][] = [['N', 1, 0, 0, 1], ['S', 1, 2, 0, -1], ['E', 2, 1, -1, 0], ['O', 0, 1, 1, 0]];
    for (const [lado, x, y, dx, dy] of casos) {
      for (const de of ['', lado === 'N' || lado === 'S' ? 'E' : 'S']) {
        const pistas = [pista(1, 1, lado), pista(x, y, 'NSEO', { item: 'muro' })];
        const r = retroceso(new Conductor(nivel(pistas, { inicio: { x: 1, y: 1 } })), lado + de);

        expect(Math.sign(r.x) || 0, lado + de).toBe(dx);
        expect(Math.sign(r.y) || 0, lado + de).toBe(dy);
        expect(Math.abs(r.x + r.y)).toBeGreaterThan(6);
        expect(Math.abs(r.x + r.y)).toBeLessThanOrEqual(8 + 1e-6);
      }
    }
  });

  test('a cualquier velocidad se queda en su pista, sin cruzar la puerta ni la flecha', () => {
    for (const velocidad of [60, 188, 600, 1500]) {
      for (const flechas of [[], ['O']] as const) {
        const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2', item: 'bomba', flechas })];
        const c = conductor(pistas, aVelocidad(velocidad));
        retroceso(c, 'E');

        expect(c.casilla).toEqual([1, 0]);
        expect(c.local(1, 0).x).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test('chocar cruzando una flecha: el bloque se descubre al seguir', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2', item: 'bomba', flechas: ['O'] })]);
    retroceso(c, 'E');
    expect(c.estado.fase).toBe('entrando');
    c.hasta('E', () => c.estado.fase === 'activo');

    expect(c.estado.descubiertos).toEqual(['1', '2']);
    expect(c.estado.puerta).toBeNull();
  });

  test('al aterrizar encima, hacia atrás', () => {
    // Detrás del muro no hay sitio: el salto no se puede alargar para librarlo (5.6).
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'O', { item: 'muro' })], jugadorInicial({ salto: 1 })).hasta('E', (c) => c.local(1, 0).x > -20);
    c.usarItem('salto', 'E');
    c.hasta('', () => c.tipos().includes('golpe'));
    const { x } = c.estado.carro;
    c.mover('', 21);

    expect(c.estado.carro.x - x).toBeLessThan(-6);
    expect(c.casilla).toEqual([1, 0]);
  });

  test('sobre una rampa no lanza', () => {
    // Llega al centro de la rampa desde su extremo de salida: solo se puede volando hasta allí.
    for (const x of [71, 73, 75]) {
      const c = conductor([pista(0, 0, 'EO', { tipo: 'rampa', rampa: 'E', item: 'muro' }), pista(1, 0, 'O')]);
      const { carro } = c.sim.estado as { carro: { x: number; mira: Lado } };
      carro.x = x - 1; // justo tras aterrizar, sin llegar a la zona de lanzamiento
      c.hasta('O', () => c.tipos().includes('golpe'));
      c.mover('', 40);

      expect(c.estado.vuelo).toBeNull();
      expect(c.tipos()).not.toContain('despegue');
    }
  });
});
