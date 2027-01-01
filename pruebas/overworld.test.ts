// Mapa del mundo (plan, 6.4 y T6.1).
import { describe, expect, test } from 'vitest';
import json from '../src/datos/overworld.json';
import { MUNDO, MUNDO_DEV, NIVELES } from '../src/juego/niveles.ts';
import { nivelesDelMapa } from '../src/juego/nivelesDelMapa.ts';
import { escribirNivel } from '../src/nucleo/nivel.ts';
import {
  alcanzables, avanzarViaje, camino, empezarViaje, ErrorOverworld, estadoNodo, leerOverworld, nodoDe, partir, posicionViaje,
  salidasAbiertas, segunNiveles, sePuedeEntrar, sinDesarrollo, tramosCerrados, type Viaje,
} from '../src/nucleo/overworld.ts';
import { LADOS, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { original } from './niveles.ts';

/** Como si solo existieran los niveles de v1, tenga lo que tenga ahora la carpeta. */
const mundo = segunNiveles(leerOverworld(json), (id) => ['autoescuela', 'n0', 'n1'].includes(id));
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
      p0: [885, 1750, 'Ocruce'],
      n1: [669, 1377, 'Np1 tras n1,On0,Scruce'],
      n0: [269, 1377, 'En1'],
      p1: [669, 1268, 'Sn1,On2'],
      n2: [269, 1268, 'Ep1'],
      cruce: [669, 1750, 'Nn1,Ep0'],
    });
  });

  test('en el juego, un nodo se puede jugar si y solo si está su nivel, y no hay más niveles que los del mapa', () => {
    for (const { nivel, proximamente } of MUNDO_DEV.nodos) if (nivel) expect(NIVELES.has(nivel), nivel).toBe(!proximamente);
    for (const id of NIVELES.keys()) expect(MUNDO_DEV.nodos.some((n) => n.nivel === id), id).toBe(true);
  });

  test('sin el modo de desarrollo no queda rastro de n0', () => {
    expect(MUNDO).toEqual(sinDesarrollo(MUNDO_DEV));
    expect(MUNDO.nodos.map((n) => n.id)).toEqual(['p0', 'n1', 'p1', 'n2', 'cruce']);
    expect(JSON.stringify(MUNDO)).not.toContain('n0');
    expect(leerOverworld({ version: 1, ...MUNDO })).toEqual(MUNDO); // sigue siendo un mapa válido
    expect(camino(MUNDO, 'n1', 'n2', ['n1'])).toEqual(['N', 'O']);
  });

  describe('niveles que hay', () => {
    const bueno = (id: string): string => escribirNivel({ ...original('n0'), id });
    const con = (textos: Record<string, string>) => {
      const { niveles, rechazados } = nivelesDelMapa(leerOverworld(json), textos);
      return { niveles, rechazados, mapa: segunNiveles(leerOverworld(json), (id) => niveles.has(id)) };
    };
    const n2 = ['n1'];

    test('guardar n2 basta para jugarlo tras completar el 1; sin él, sigue por venir', () => {
      const sin = con({ n0: bueno('n0'), n1: bueno('n1') });
      expect(estadoNodo(sin.mapa, nodoDe(sin.mapa, 'n2'), n2)).toBe('proximamente');
      const hay = con({ n0: bueno('n0'), n1: bueno('n1'), n2: bueno('n2'), otro: bueno('otro') });
      expect([...hay.niveles.keys()].sort()).toEqual(['n0', 'n1', 'n2']); // el que no está en el mapa, no
      const nodo2 = nodoDe(hay.mapa, 'n2');
      expect([[], n2, ['n1', 'n2']].map((c) => estadoNodo(hay.mapa, nodo2, c))).toEqual(['cerrado', 'abierto', 'completado']);
      expect([[], n2, ['n1', 'n2']].map((c) => sePuedeEntrar(hay.mapa, nodo2, c))).toEqual([false, true, false]);
    });

    test.each([
      ['roto', '{ "version": 2,'],
      ['vacío', ''],
      ['de otra versión', bueno('n1').replace('"version": 2', '"version": 9')],
      ['sin inicio', escribirNivel({ id: 'n1', ancho: 5, alto: 5, pistas: [] })],
      ['con el inicio sin pista', escribirNivel({ id: 'n1', ancho: 5, alto: 5, inicio: { x: 1, y: 1 }, pistas: [] })],
      ['de desarrollo', escribirNivel({ ...original('n0'), id: 'n1', desarrollo: true })],
    ])('un nivel %s no impide abrir el juego: su nodo queda por venir y no se entra, ni aunque se hubiera completado', (_, texto) => {
      const { niveles, rechazados, mapa } = con({ n0: bueno('n0'), n1: texto });
      expect(niveles.has('n1')).toBe(false);
      expect(rechazados.get('n1')).toBeTruthy();
      for (const completados of [[], ['n1'], ['n0', 'n1']]) expect(sePuedeEntrar(mapa, nodoDe(mapa, 'n1'), completados)).toBe(false);
    });

    test('n0, que se repite, tampoco se abre si ha desaparecido', () => {
      const { mapa } = con({ n1: bueno('n1') });
      expect(sePuedeEntrar(mapa, nodoDe(mapa, 'n0'), ['n0'])).toBe(false);
    });

    test('se le llama por su nodo, aunque el archivo diga otro nombre', () => {
      expect(con({ n2: bueno('otro') }).niveles.get('n2')?.id).toBe('n2');
    });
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
    expect(salidasAbiertas(nodo('n1'), [])).toEqual(['S', 'O']);
    expect(salidasAbiertas(nodo('n1'), ['n1'])).toEqual(['N', 'S', 'O']);
    expect(tramosCerrados(mundo, []).map(({ nodo: n, lado, tras }) => [n.id, lado, tras])).toEqual([['n1', 'N', 'n1']]);
    expect(tramosCerrados(mundo, ['n1'])).toEqual([]);
    expect(estados([])).toEqual({ p0: 'abierto', n1: 'abierto', n0: 'abierto', n2: 'cerrado' });
    expect(estados(['n1'])).toEqual({ p0: 'abierto', n1: 'completado', n0: 'abierto', n2: 'proximamente' });
  });

  test('n0 no abre nada; completados, ninguno de los dos se repite sin permiso', () => {
    expect(alcanzables(mundo, ['n0'])).toEqual(alcanzables(mundo, []));
    expect(sePuedeEntrar(mundo, nodo('n0'), [])).toBe(true);
    expect(sePuedeEntrar(mundo, nodo('n0'), ['n0'])).toBe(false);
    expect(sePuedeEntrar(mundo, nodo('n1'), [])).toBe(true);
    expect(sePuedeEntrar(mundo, nodo('n1'), ['n1'])).toBe(false);
    for (const id of ['p1', 'n2']) expect(sePuedeEntrar(mundo, nodo(id), ['n1'])).toBe(false);
  });

  test('el camino hasta otro nodo solo usa lo abierto', () => {
    expect(camino(mundo, 'n1', 'n0', [])).toEqual(['O']);
    expect(camino(mundo, 'n0', 'n2', [])).toBeNull();
    expect(camino(mundo, 'n0', 'n2', ['n1'])).toEqual(['E', 'N', 'O']);
    expect(camino(mundo, 'n0', 'n0', [])).toEqual([]);
    expect(camino(mundo, 'n0', 'p0', ['n1'])).toEqual(['E', 'S', 'E']);
  });

  test('la escuela de manejo está a un lado de la carretera y no obliga: el camino al Nivel 1 está abierto sin pasarla, y se repite siempre', () => {
    expect(nodo('p0')).toMatchObject({ nivel: 'autoescuela', practica: true, repetible: true });
    for (const completados of [[], ['autoescuela'], ['n1'], ['autoescuela', 'n1']]) {
      expect(sePuedeEntrar(mundo, nodo('p0'), completados)).toBe(true);
      expect(salidasAbiertas(nodo('p0'), completados)).toEqual(['O']);
      expect(salidasAbiertas(nodo('cruce'), completados)).toEqual(['N', 'E']);
    }
    // Hacerla no abre ni cierra nada.
    expect(alcanzables(mundo, ['autoescuela'])).toEqual(alcanzables(mundo, []));
  });
});

describe('viajar', () => {
  test('una partida nueva espera en un sitio neutro: a la derecha, la escuela; hacia arriba, n1. Al volver, también se para ahí', () => {
    expect(mundo.inicio).toBe('cruce');
    expect(nodo('cruce').nivel).toBeUndefined();
    expect(sePuedeEntrar(mundo, nodo('cruce'), [])).toBe(false);
    const viaje = empezarViaje(mundo, mundo.inicio, []);
    expect(viaje).toEqual({ nodo: 'cruce', hacia: null, avance: 0, mira: 'N' });
    expect(partir(mundo, viaje, 'E', [])).toBe('parte');
    expect(llegar(viaje).nodos).toEqual(['p0']);
    expect(partir(mundo, viaje, 'O', [])).toBe('parte');
    expect(llegar(viaje).nodos).toEqual(['cruce']);
    expect(viaje.hacia).toBeNull();
    expect(partir(mundo, viaje, 'N', [])).toBe('parte');
    const { nodos, ms } = llegar(viaje);
    expect(nodos).toEqual(['n1']);
    expect(ms).toBeCloseTo((373 / 470) * 1000, -2);
    expect(viaje).toEqual({ nodo: 'n1', hacia: null, avance: 0, mira: 'N' });
    expect(posicionViaje(mundo, viaje)).toEqual({ x: 719, y: 1427 });
    expect(partir(mundo, viaje, 'S', [])).toBe('parte');
    expect(llegar(viaje).nodos).toEqual(['cruce']);
  });

  test('sin su archivo, la escuela no estorba: se puede seguir al Nivel 1', () => {
    const sin = segunNiveles(leerOverworld(json), (id) => id === 'n1');
    const p0 = sin.nodos.find((n) => n.id === 'p0')!;
    expect(sePuedeEntrar(sin, p0, [])).toBe(false);
    expect(salidasAbiertas(p0, [])).toEqual(['O']);
    expect(camino(sin, 'p0', 'n1', [])).toEqual(['O', 'N']);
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
    expect(partir(mundo, viaje, 'E', ['n1'])).toBe('nada');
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
