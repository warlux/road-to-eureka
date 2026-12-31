// Los muros cruzan la pista: se choca donde se ven (plan, 5.3).
import { describe, expect, test } from 'vitest';
import { GROSOR_MURO } from '../src/nucleo/constantes.ts';
import { cajaItem, ejeDelCamino, type Muralla } from '../src/nucleo/muros.ts';
import { LADOS, OPUESTO, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

const MURALLAS: readonly Muralla[] = ['muro', 'muroGrande'];
/** Una pista con `lados` en (1, 1), con su vecina en cada uno. Se empieza en la de `desde`. */
const cruce = (lados: readonly Lado[], item: Muralla, desde: Lado): Conductor => {
  const vecinas = lados.map((l) => pista(1 + VECINO[l][0], 1 + VECINO[l][1], OPUESTO[l]));
  const [dx, dy] = VECINO[desde];
  return new Conductor(nivel([pista(1, 1, lados.join(''), { item }), ...vecinas], { inicio: { x: 1 + dx, y: 1 + dy } }), jugadorInicial());
};

test('el camino va hacia un lado en una recta y en un final; donde gira o se cruza, hacia ninguno', () => {
  const eje = (lados: string) => ejeDelCamino({ brazos: LADOS.filter((l) => lados.includes(l)) });
  expect(['EO', 'E', 'O'].map(eje)).toEqual(['H', 'H', 'H']);
  expect(['NS', 'N', 'S'].map(eje)).toEqual(['V', 'V', 'V']);
  expect(['NE', 'SO', 'NSE', 'NEO', 'NSEO', ''].map(eje)).toEqual([null, null, null, null, null, null]);
});

test('va de lado a lado del pasillo y solo tiene su grosor en el sentido del camino; los demás objetos no cambian', () => {
  for (const item of MURALLAS) {
    const g = GROSOR_MURO[item];
    expect(cajaItem({ brazos: ['E', 'O'] }, item)).toEqual({ x: 50 - g / 2, y: 30, w: g, h: 40 });
    expect(cajaItem({ brazos: ['N', 'S'] }, item)).toEqual({ x: 30, y: 50 - g / 2, w: 40, h: g });
    expect(cajaItem({ brazos: ['N', 'E'] }, item)).toEqual({ x: 30, y: 30, w: 40, h: 40 });
  }
  for (const item of ['bomba', 'clavos', 'moneda', undefined] as const) expect(cajaItem({ brazos: ['E', 'O'] }, item)).toEqual({ x: 30, y: 30, w: 40, h: 40 });
});

describe.each(MURALLAS)('%s', (item) => {
  test.each(LADOS)('yendo hacia %s se choca al llegar a su cara, no antes, y rebota hacia atrás', (lado) => {
    const c = cruce([lado, OPUESTO[lado]], item, OPUESTO[lado]);
    const cara = 50 - GROSOR_MURO[item] / 2;
    /** Lo que ha avanzado el morro dentro de la pista del muro. */
    const morro = (): number => {
      const { x, y } = c.local(1, 1);
      return { E: x + 20, O: 100 - x, S: y + 20, N: 100 - y }[lado];
    };
    c.hasta(lado, () => morro() > cara - 4);
    expect(c.tipos()).not.toContain('itemRecogido');
    c.hasta(lado, () => c.tipos().includes('itemRecogido'));
    expect(morro()).toBeGreaterThan(cara);
    expect(morro()).toBeLessThan(cara + 4);
    expect(c.estado.rebote).toBe(OPUESTO[lado]);
    c.mover('', 10);
    expect(morro()).toBeLessThan(cara);
  });

  test('no hay forma de pasar a su lado, gire o se cruce el camino', () => {
    for (const lados of [['N', 'E'], ['S', 'O'], ['N', 'S', 'E'], ['N', 'E', 'O'], ['E', 'O'], ['N', 'S'], ['N', 'S', 'E', 'O']] as Lado[][]) {
      for (const desde of lados) {
        for (const hacia of lados.filter((l) => l !== desde)) {
          const c = cruce(lados, item, desde);
          // En diagonal, que es como más se arrima a la esquina.
          const [x, y] = [1 + VECINO[hacia][0], 1 + VECINO[hacia][1]];
          const rumbo = hacia === OPUESTO[desde] ? hacia : OPUESTO[desde] + hacia;
          for (let n = 0; n < 400 && !(c.casilla[0] === x && c.casilla[1] === y); n++) c.mover(rumbo, 1);
          expect(c.casilla, `de ${desde} a ${hacia}`).toEqual([x, y]);
          expect(c.tipos().filter((t) => t === 'itemRecogido'), `de ${desde} a ${hacia}`).toHaveLength(1);
        }
      }
    }
  });

  test('la sierra lo corta sin haberlo tocado', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item }), pista(2, 0, 'O')]), jugadorInicial({ sierra: 1 })).hasta('E', (c) => c.local(1, 0).x > 4);
    c.usarItem('sierra', 'E');
    c.hastaPista('E', 2, 0);
    expect(c.estado.itemsGastados[1]).toBe('destruido');
    expect(c.estado.jugador.energia).toBe(3);
  });
});
