// Mapa del mundo (plan, 6.4 y T6.1).
import { describe, expect, test } from 'vitest';
import json from '../src/datos/overworld.json';
import { MUNDO, NIVELES } from '../src/juego/niveles.ts';
import { leerNivel } from '../src/nucleo/nivel.ts';
import {
  alcanzables, avanzarViaje, camino, empezarViaje, ErrorOverworld, estadoNodo, leerOverworld, nodoDe, partir, posicionViaje,
  salidasAbiertas, sePuedeEntrar, tramosCerrados, type Viaje,
} from '../src/nucleo/overworld.ts';
import { LADOS, VECINO, type Lado } from '../src/nucleo/pistas.ts';

const mundo = leerOverworld(json);
const niveles = import.meta.glob<unknown>('../src/datos/niveles/*.json', { import: 'default', eager: true });
const nodo = (id: string) => nodoDe(mundo, id);

/** Avanza a 60 por segundo hasta que se para. Devuelve los nodos por los que pasa y los ms. */
function llegar(viaje: Viaje, completados: readonly string[] = []): { nodos: string[]; ms: number } {
  const nodos: string[] = [];
  let n = 0;
  for (; viaje.hacia; n++) {
    if (n > 600) throw new Error('no llega');
    nodos.push(...avanzarViaje(mundo, viaje, 1000 / 60, completados).map((l) => l.nodo));
  }
  return { nodos, ms: (n * 1000) / 60 };
}

describe('datos', () => {
  test('son los de la sección 6.4', () => {
    expect(Object.fromEntries(mundo.nodos.map((n) => [n.id, [n.x, n.y, Object.entries(n.salidas).map(([l, s]) => `${l}${s.a}${s.tras ? ` tras ${s.tras}` : ''}`).join()]]))).toEqual({
      p0: [669, 1608, 'Nn1'],
      n1: [669, 1377, 'Np1 tras n1,On0'],
      n0: [269, 1377, 'En1'],
      p1: [669, 1268, 'Sn1,On2'],
      n2: [269, 1268, 'Ep1'],
    });
  });

  test('cada nivel existe y no es de desarrollo, salvo los anunciados, que aún no existen', () => {
    for (const { nivel, proximamente } of mundo.nodos) {
      if (!nivel) continue;
      const datos = niveles[`../src/datos/niveles/${nivel}.json`];
      expect(datos === undefined, nivel).toBe(proximamente === true);
      if (datos) expect(leerNivel(datos).desarrollo, nivel).toBeUndefined();
      expect(NIVELES.has(nivel), nivel).toBe(datos !== undefined);
    }
  });

  test('el juego publicado no lleva más niveles que los del mapa', () => {
    expect([...NIVELES.keys()].sort()).toEqual(['n0', 'n1']);
  });

  test('sin el modo de desarrollo no queda rastro de n0', () => {
    expect(MUNDO.nodos.map((n) => n.id)).toEqual(['p0', 'n1', 'p1', 'n2']);
    expect(JSON.stringify(MUNDO)).not.toContain('n0');
    expect(leerOverworld({ version: 1, ...MUNDO })).toEqual(MUNDO); // sigue siendo un mapa válido
    expect(camino(MUNDO, 'n1', 'n2', ['n1'])).toEqual(['N', 'O']);
  });

  const con = (cambios: object, nodos: object[] = json.nodos): unknown => ({ ...json, nodos, ...cambios });
  const n1 = json.nodos[1]!;
  const conN1 = (cambios: object): unknown => con({}, json.nodos.map((n) => (n === n1 ? { ...n, ...cambios } : n)));
  test.each([
    ['nada', null, 'se esperaba un objeto'],
    ['otra versión', con({ version: 2 }), 'version: se esperaba 1 y hay 2'],
    ['clave desconocida', con({ nodoss: [] }), 'nodoss: clave desconocida'],
    ['sin nodos', con({ nodos: 7 }), 'nodos: se esperaba una lista y hay 7'],
    ['inicio que no existe', con({ inicio: 'p9' }), 'inicio: no existe el nodo "p9"'],
    ['nodo repetido', con({}, [...json.nodos, json.nodos[4]!]), 'nodo n2, id: repetido'],
    ['fuera de la imagen', conN1({ x: 1650 }), 'nodo n1, x: 1650 no cabe en el mapa'],
    ['salida a un nodo que no existe', conN1({ salidas: { N: { a: 'x' } } }), 'nodo n1, salida N: no existe el nodo "x"'],
    ['salida en diagonal', conN1({ salidas: { O: { a: 'n2' } } }), 'nodo n1, salida O: n2 no está en esa dirección'],
    ['tras un nivel que no está', conN1({ salidas: { O: { a: 'n0', tras: 'n7' } } }), 'nodo n1, salida O: ningún nodo tiene el nivel "n7"'],
    ['lado desconocido', conN1({ salidas: { X: { a: 'n0' } } }), 'nodo n1, salidas: lado desconocido "X"'],
    ['nivel sin nombre', conN1({ nombre: undefined }), 'nodo n1, nombre: va en los nodos con nivel, y solo en ellos'],
  ])('rechaza %s', (_, datos, mensaje) => {
    expect(() => leerOverworld(datos)).toThrow(ErrorOverworld);
    expect(() => leerOverworld(datos)).toThrow(mensaje);
  });
});

describe('qué está abierto', () => {
  const estados = (completados: string[]) => Object.fromEntries(mundo.nodos.filter((n) => n.nivel).map((n) => [n.id, estadoNodo(mundo, n, completados)]));

  test('completar n1 abre el norte', () => {
    expect(salidasAbiertas(nodo('n1'), [])).toEqual(['O']);
    expect(salidasAbiertas(nodo('n1'), ['n1'])).toEqual(['N', 'O']);
    expect(tramosCerrados(mundo, []).map(({ nodo: n, lado, tras }) => [n.id, lado, tras])).toEqual([['n1', 'N', 'n1']]);
    expect(tramosCerrados(mundo, ['n1'])).toEqual([]);
    expect(estados([])).toEqual({ n1: 'abierto', n0: 'abierto', n2: 'cerrado' });
    expect(estados(['n1'])).toEqual({ n1: 'completado', n0: 'abierto', n2: 'proximamente' });
  });

  test('n0 no abre nada y se repite siempre; n1, una vez completado, no', () => {
    expect(alcanzables(mundo, ['n0'])).toEqual(alcanzables(mundo, []));
    expect(sePuedeEntrar(mundo, nodo('n0'), ['n0'])).toBe(true);
    expect(sePuedeEntrar(mundo, nodo('n1'), [])).toBe(true);
    expect(sePuedeEntrar(mundo, nodo('n1'), ['n1'])).toBe(false);
    for (const id of ['p0', 'p1', 'n2']) expect(sePuedeEntrar(mundo, nodo(id), ['n1'])).toBe(false);
  });

  test('el camino hasta otro nodo solo usa lo abierto', () => {
    expect(camino(mundo, 'n1', 'n0', [])).toEqual(['O']);
    expect(camino(mundo, 'n0', 'n2', [])).toBeNull();
    expect(camino(mundo, 'n0', 'n2', ['n1'])).toEqual(['E', 'N', 'O']);
    expect(camino(mundo, 'n0', 'n0', [])).toEqual([]);
    expect(camino(mundo, 'n0', 'p0', ['n1'])).toBeNull();
  });
});

describe('viajar', () => {
  test('una partida nueva sale sola del inicio y se para en n1, como en v1', () => {
    const viaje = empezarViaje(mundo, 'p0', []);
    expect(viaje).toEqual({ nodo: 'p0', hacia: 'N', avance: 0, mira: 'N' });
    const { nodos, ms } = llegar(viaje);
    expect(nodos).toEqual(['n1']);
    expect(ms).toBeCloseTo((231 / 470) * 1000, -2);
    expect(viaje).toEqual({ nodo: 'n1', hacia: null, avance: 0, mira: 'N' });
    expect(posicionViaje(mundo, viaje)).toEqual({ x: 719, y: 1427 });
  });

  test('p1 se pasa de largo en los dos sentidos', () => {
    const viaje = empezarViaje(mundo, 'n1', ['n1']);
    expect(partir(mundo, viaje, 'N', ['n1'])).toBe('parte');
    expect(llegar(viaje, ['n1']).nodos).toEqual(['p1', 'n2']);
    expect(viaje.mira).toBe('O');
    expect(partir(mundo, viaje, 'E', ['n1'])).toBe('parte');
    expect(llegar(viaje, ['n1']).nodos).toEqual(['p1', 'n1']);
    expect(viaje.mira).toBe('S');
  });

  test('lo que sobra al doblar en un nodo de paso no se pierde', () => {
    const viaje = empezarViaje(mundo, 'n1', ['n1']);
    partir(mundo, viaje, 'N', ['n1']);
    expect(avanzarViaje(mundo, viaje, 300, ['n1'])).toEqual([{ nodo: 'p1', sigue: true }]); // 141 px: 109 y 32 más
    expect(viaje).toMatchObject({ hacia: 'O', avance: 32 });
    expect(posicionViaje(mundo, viaje)).toEqual({ x: 687, y: 1318 });
  });

  test('un camino cerrado no se toma, pero el carro mira hacia él; donde no hay camino no pasa nada', () => {
    const viaje = empezarViaje(mundo, 'n1', []);
    viaje.mira = 'O';
    expect(partir(mundo, viaje, 'N', [])).toBe('cerrado');
    expect(viaje).toEqual({ nodo: 'n1', hacia: null, avance: 0, mira: 'N' });
    for (const lado of ['S', 'E'] as const) expect(partir(mundo, viaje, lado, ['n1'])).toBe('nada'); // no vuelve a p0
    expect(viaje.mira).toBe('N');
  });

  test('en marcha no se cambia de rumbo', () => {
    const viaje = empezarViaje(mundo, 'n1', []);
    partir(mundo, viaje, 'O', []);
    avanzarViaje(mundo, viaje, 100, []);
    expect(partir(mundo, viaje, 'E', [])).toBe('nada');
    expect(viaje.hacia).toBe('O');
  });

  test('a cualquier ritmo y con teclas al azar, siempre está en un tramo abierto y dentro del mapa', () => {
    let azar = 7;
    const siguiente = (): number => (azar = (azar * 48271) % 2147483647) / 2147483647;
    for (const completados of [[], ['n1']]) {
      const viaje = empezarViaje(mundo, mundo.inicio, completados);
      for (let i = 0; i < 20_000; i++) {
        partir(mundo, viaje, LADOS[Math.floor(siguiente() * 4)] as Lado, completados);
        avanzarViaje(mundo, viaje, siguiente() * 200, completados);
        expect(alcanzables(mundo, completados).has(viaje.nodo)).toBe(true);
        const { x, y } = posicionViaje(mundo, viaje);
        const desde = nodo(viaje.nodo);
        const [dx, dy] = viaje.hacia ? VECINO[viaje.hacia] : [0, 0];
        const hasta = viaje.hacia ? nodo(desde.salidas[viaje.hacia]!.a) : desde;
        expect((x - desde.x - 50) * dx + (y - desde.y - 50) * dy).toBeLessThanOrEqual(Math.abs(hasta.x - desde.x) + Math.abs(hasta.y - desde.y));
      }
    }
  });
});
