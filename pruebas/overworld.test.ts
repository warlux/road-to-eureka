// Mapa del mundo (plan, 6.4 y T6.1).
import { describe, expect, test } from 'vitest';
import json from '../src/datos/overworld.json';
import { caminosAbiertos } from '../src/juego/cochePrueba.ts';
import { MUNDO, MUNDO_DEV, NIVELES } from '../src/juego/niveles.ts';
import { nivelesDelMapa } from '../src/juego/nivelesDelMapa.ts';
import { menuEscuela } from '../src/juego/pantallas.ts';
import { escribirNivel } from '../src/nucleo/nivel.ts';
import {
  alcanzables, avanzarViaje, camino, empezarViaje, ErrorOverworld, estadoNodo, leerOverworld, lugarDe, NODO, nodoDe, partir, posicionViaje,
  salidasAbiertas, segunNiveles, sePuedeEntrar, sinBarreras, sinDesarrollo, tramosCerrados, type Viaje,
} from '../src/nucleo/overworld.ts';
import { LADOS, OPUESTO, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { CARRETERA, contornos } from '../src/pintor/carretera.ts';
import { CASA_SITIO } from '../src/pintor/sitios.ts';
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
  test('sin el modo de desarrollo son los de la sección 6.4 y, de la etapa 2, solo las tiendas y el taller del camino', () => {
    const juego = sinDesarrollo(mundo);
    expect(Object.fromEntries(juego.nodos.map((n) => [n.id, [n.x, n.y, Object.entries(n.salidas).map(([l, s]) => `${l}${s.a}${s.tras ? ` tras ${s.tras}` : ''}`).join()]]))).toEqual({
      p0: [1186, 3190, 'Ocruce'],
      n1: [970, 2810, 'Np1 tras n1,Scruce'],
      p1: [970, 2590, 'Sn1,On2'],
      n2: [570, 2590, 'Nitems tras n2,Ep1'],
      items: [570, 2290, 'Sn2'],
      taller2: [570, 1340, 'Ncoches'],
      coches: [570, 1020, 'Staller2'],
      cruce: [970, 3190, 'Nn1,Ep0'],
    });
    expect(juego.nodos.filter((n) => n.lugar || n.casa).map((n) => [n.id, n.lugar, n.casa])).toEqual([['items', 'items', 'E'], ['taller2', 'taller', 'E'], ['coches', 'coches', 'O']]);
    expect(nodoDe(juego, 'p0')).toEqual({ id: 'p0', x: 1186, y: 3190, nivel: 'autoescuela', nombre: 'Escuela de manejo', repetible: true, practica: true, salidas: { O: { a: 'cruce' } } });
  });

  test('todos los tramos se pueden recorrer en los dos sentidos', () => {
    for (const n of mundo.nodos) for (const [lado, { a }] of Object.entries(n.salidas)) expect(nodo(a).salidas[OPUESTO[lado as Lado]]?.a, `${n.id} ${lado}`).toBe(n.id);
  });

  test('en el juego, un nodo se puede jugar si y solo si está su nivel, y no hay más niveles que los del mapa', () => {
    for (const { nivel, proximamente } of MUNDO_DEV.nodos) if (nivel) expect(NIVELES.has(nivel), nivel).toBe(!proximamente);
    for (const id of NIVELES.keys()) expect(MUNDO_DEV.nodos.some((n) => n.nivel === id), id).toBe(true);
  });

  test('sin el modo de desarrollo, las tiendas y el taller se ven pero no se llega: el Nivel 2 aún está por venir', () => {
    for (const hechos of [[], ['n1'], ['autoescuela', 'n1']]) {
      for (const id of ['items', 'taller2', 'coches']) {
        const sitio = nodoDe(MUNDO, id);
        expect(estadoNodo(MUNDO, sitio, hechos), id).toBe('cerrado');
        expect(sePuedeEntrar(MUNDO, sitio, hechos), id).toBe(false);
        expect(camino(MUNDO, MUNDO.inicio, id, hechos), id).toBeNull();
      }
    }
  });

  test('sin el modo de desarrollo no queda rastro de n0', () => {
    expect(MUNDO).toEqual(sinDesarrollo(MUNDO_DEV));
    expect(MUNDO.nodos.map((n) => n.id)).toEqual(['p0', 'n1', 'p1', 'n2', 'items', 'taller2', 'coches', 'cruce']);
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
    ['fuera del mapa', conN1({ x: 2600 }), 'nodo n1, x: 2600 no cabe en el mapa'],
    ['sin plazas', con({ plazas: undefined }), 'plazas: se esperaba una lista y hay nada'],
    ['plaza suelta', con({ plazas: [[1340, 2040], [5, 5]] }), 'plazas[1]: ninguna carretera acaba en [5,5]'],
    ['sin carreteras', con({ carreteras: undefined }), 'carreteras: se esperaba una lista y hay nada'],
    ['carretera de un solo punto', con({ carreteras: [[[1, 2]]] }), 'carreteras[0]: se esperaban dos puntos o más'],
    ['carretera torcida', con({ carreteras: [[[0, 0], [0, 9]], [[0, 0], [5, 5]]] }), 'carreteras[1]: tiene un tramo que no es recto'],
    ['carretera que no avanza', con({ carreteras: [[[0, 0], [0, 0]]] }), 'carreteras[0]: tiene un tramo que no es recto'],
    ['salida a un nodo que no existe', conN1({ salidas: { N: { a: 'x' } } }), 'nodo n1, salida N: no existe el nodo "x"'],
    ['salida en diagonal', conN1({ salidas: { O: { a: 'n2' } } }), 'nodo n1, salida O: n2 no está en esa dirección'],
    ['tras un nivel que no está', conN1({ salidas: { O: { a: 'n0', tras: 'n7' } } }), 'nodo n1, salida O: ningún nodo tiene el nivel "n7"'],
    ['lado desconocido', conN1({ salidas: { X: { a: 'n0' } } }), 'nodo n1, salidas: lado desconocido "X"'],
    ['nivel sin nombre', conN1({ nombre: undefined }), 'nodo n1, nombre: va en los nodos con nivel o con lugar, y solo en ellos'],
    ['lugar desconocido', conN1({ lugar: 'bar' }), 'nodo n1, lugar: no se conoce "bar"'],
    ['lugar por venir sin lugar', conN1({ lugarTras: 'n1' }), 'nodo n1, lugarTras: se esperaba un nivel en un nodo con lugar y hay "n1"'],
    ['lugar tras un nivel que no está', conN1({ lugar: 'taller', lugarTras: 'n99' }), 'nodo n1, lugarTras: ningún nodo tiene el nivel "n99"'],
    ['casa sin lugar', conN1({ casa: 'E' }), 'nodo n1, casa: se esperaba "E" u "O" en un nodo con lugar y hay "E"'],
    ['casa hacia arriba', conN1({ lugar: 'items', casa: 'N' }), 'nodo n1, casa: se esperaba "E" u "O" en un nodo con lugar y hay "N"'],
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
    expect(tramosCerrados(mundo, []).map(({ nodo: n, lado, tras }) => [n.id, lado, tras])).toEqual([['n1', 'N', 'n1'], ['n2', 'N', 'n2'], ['n3', 'N', 'n3'], ['n4', 'N', 'n4'], ['b2', 'E', 'n4'], ['b2', 'O', 'n3']]);
    expect(tramosCerrados(sinDesarrollo(mundo), ['n1']).map(({ nodo: n, lado, tras }) => [n.id, lado, tras])).toEqual([['n2', 'N', 'n2']]);
    expect(estados([])).toEqual({ p0: 'abierto', n1: 'abierto', n0: 'abierto', n2: 'cerrado', n3: 'cerrado', n4: 'cerrado', n5: 'cerrado', n6: 'cerrado' });
    expect(estados(['n1'])).toEqual({ p0: 'abierto', n1: 'completado', n0: 'abierto', n2: 'proximamente', n3: 'cerrado', n4: 'cerrado', n5: 'cerrado', n6: 'cerrado' });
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
    expect(ms).toBeCloseTo((380 / 470) * 1000, -2);
    expect(viaje).toEqual({ nodo: 'n1', hacia: null, avance: 0, mira: 'N' });
    expect(posicionViaje(mundo, viaje)).toEqual({ x: 1020, y: 2860 });
    expect(partir(mundo, viaje, 'S', [])).toBe('parte');
    expect(llegar(viaje).nodos).toEqual(['cruce']);
  });

  test('sin su archivo, la escuela no estorba: se puede seguir al Nivel 1', () => {
    const sin = sinDesarrollo(segunNiveles(leerOverworld(json), (id) => id === 'n1'));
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
    expect(avanzarViaje(mundo, viaje, 500, ['n1'])).toEqual([{ nodo: 'p1', sigue: true }]); // 235 px: 220 y 15 más
    expect(viaje).toMatchObject({ hacia: 'O', avance: 15 });
    expect(posicionViaje(mundo, viaje)).toEqual({ x: 1005, y: 2640 });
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
    for (const completados of [[], ['n1'], ['n1', 'n2'], ['n1', 'n2', 'n3'], ['n1', 'n2', 'n4'], ['n1', 'n2', 'n3', 'n4']]) {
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

/** Los tramos rectos de las carreteras dibujadas, por su centro. */
const TRAMOS = mundo.carreteras.flatMap((c) => c.slice(1).map(([x, y], i) => {
  const [a, b] = c[i]!;
  return { x0: Math.min(a, x), x1: Math.max(a, x), y0: Math.min(b, y), y1: Math.max(b, y) };
}));

describe('carretera dibujada', () => {
  test('por donde se viaja hay carretera, salvo el camino de tierra de la escuela y el césped de la arena', () => {
    for (const n of mundo.nodos) for (const { a } of Object.values(n.salidas)) {
      const k = nodo(a);
      const [x0, x1] = [Math.min(n.x, k.x) + NODO / 2, Math.max(n.x, k.x) + NODO / 2];
      const [y0, y1] = [Math.min(n.y, k.y) + NODO / 2, Math.max(n.y, k.y) + NODO / 2];
      const hay = TRAMOS.some((c) => c.x0 <= x0 && c.x1 >= x1 && c.y0 <= y0 && c.y1 >= y1);
      expect(hay, `${n.id}-${a}`).toBe(![n.id, a].some((id) => id === 'p0' || id === 'n0'));
    }
  });

  test('el contorno de una recta es su caja, con el asfalto a la derecha', () => {
    expect(contornos([[[100, 100], [300, 100]]])).toEqual([[[60, 60], [340, 60], [340, 140], [60, 140]]]);
  });

  test('dos que se cruzan son una sola: sin bordillo entre ellas ni puntos de más', () => {
    const [t, ...mas] = contornos([[[0, 200], [400, 200]], [[200, 200], [200, 500]]]);
    expect(mas).toEqual([]);
    expect(t).toHaveLength(8);
  });

  test('un circuito tiene dos contornos, el de fuera y el de su isla', () => {
    const [fuera, isla] = contornos([[[0, 0], [400, 0], [400, 300], [0, 300], [0, 0]]]).sort((a, b) => a[0]![0] - b[0]![0]);
    expect([...fuera!].sort()).toEqual([[-40, -40], [440, -40], [440, 340], [-40, 340]].sort());
    expect([...isla!].sort()).toEqual([[40, 40], [360, 40], [360, 260], [40, 260]].sort());
  });

  test('una plaza abre el final de su carretera en un octógono, venga de donde venga', () => {
    const r = CARRETERA.asfalto + CARRETERA.plaza;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const [calle, ...mas] = contornos([[[1000 - dx * 500, 1000 - dy * 500], [1000, 1000]]], [[1000, 1000]]);
      expect(mas).toEqual([]);
      expect(calle).toHaveLength(10); // los ocho de la plaza y los dos del otro extremo
      const suyos = calle!.filter(([x, y]) => Math.max(Math.abs(x - 1000), Math.abs(y - 1000)) === r);
      expect(suyos).toHaveLength(8);
      // Sigue dando la vuelta hacia el mismo lado: el área, con el asfalto a la derecha, sale positiva.
      const area = calle!.reduce((s, [x, y], i) => s + x * calle![(i + 1) % 10]![1] - calle![(i + 1) % 10]![0] * y, 0) / 2;
      expect(area).toBeGreaterThan(4 * r * r * 0.8);
    }
  });

  test('el mapa conserva lo que tenía el de v1: dos circuitos, un rectángulo a la derecha y dos plazas', () => {
    expect(mundo.plazas).toHaveLength(2);
    const vueltas = contornos(mundo.carreteras, mundo.plazas);
    // Por fuera, la carretera del principio con los circuitos y la de la derecha son una sola. Las islas giran al revés.
    const area = (v: (typeof vueltas)[number]): number => v.reduce((s, [x, y], i) => s + x * v[(i + 1) % v.length]![1] - v[(i + 1) % v.length]![0] * y, 0) / 2;
    expect(vueltas.filter((v) => area(v) > 0)).toHaveLength(1);
    expect(vueltas.filter((v) => area(v) < 0).map((v) => v.length)).toEqual([4, 4, 4]);
  });
});

describe('tiendas y talleres (etapa 2, sección 4)', () => {
  const lugares = mundo.nodos.filter((n) => n.lugar);
  const TRAS: Readonly<Record<string, readonly string[]>> = { p0: [], items: ['n1', 'n2'], taller2: ['n1', 'n2', 'n3'], coches: ['n1', 'n2', 'n4'] };

  test('se entra en cada uno en cuanto se llega, ni antes ni solo una vez', () => {
    expect(lugares.map((n) => [n.id, n.lugar])).toEqual([['p0', 'taller'], ['items', 'items'], ['taller2', 'taller'], ['coches', 'coches']]);
    for (const n of lugares) {
      const antes = TRAS[n.id]!.slice(0, -1);
      if (TRAS[n.id]!.length) expect(sePuedeEntrar(mundo, n, antes), n.id).toBe(false);
      for (const completados of [TRAS[n.id]!, ['autoescuela', 'n0', 'n1', 'n2', 'n3', 'n4']]) expect(sePuedeEntrar(mundo, n, completados), n.id).toBe(true);
    }
  });

  test('la escuela no es taller hasta completar el Nivel 1; los demás sitios lo son siempre', () => {
    expect([[], ['autoescuela', 'n0'], ['n1']].map((c) => lugarDe(nodo('p0'), c))).toEqual([undefined, undefined, 'taller']);
    expect(['items', 'taller2', 'coches'].map((id) => lugarDe(nodo(id), []))).toEqual(['items', 'taller', 'coches']);
    expect(lugarDe(nodo('n1'), ['n1'])).toBeUndefined();
  });

  test('el taller de la escuela está abierto aunque a la escuela le falte su nivel', () => {
    const sin = segunNiveles(leerOverworld(json), (id) => id === 'n1');
    expect([[], ['n1']].map((c) => sePuedeEntrar(sin, nodoDe(sin, 'p0'), c))).toEqual([false, true]);
  });

  test('el carro se para en ellos, y en los cruces espera a que se elija; las esquinas las toma solo', () => {
    let completados = ['n1', 'n2'];
    const viaje = empezarViaje(mundo, 'n2', completados);
    const ir = (lado: Lado): string[] => {
      expect(partir(mundo, viaje, lado, completados)).toBe('parte');
      return llegar(viaje, completados).nodos;
    };
    expect(ir('N')).toEqual(['items']);
    expect(ir('N')).toEqual(['b1']);
    expect(ir('E')).toEqual(['p4', 'n4']);
    expect(partir(mundo, viaje, 'N', completados)).toBe('cerrado');
    expect(ir('S')).toEqual(['p4', 'b1']);
    expect(ir('O')).toEqual(['p2', 'n3']);
    // Con uno de los dos basta para seguir, y no se para a ofrecer el camino de vuelta del otro.
    completados = ['n1', 'n2', 'n3'];
    expect(ir('N')).toEqual(['p3', 'b2', 'taller2']);
    expect(ir('N')).toEqual(['coches']);
    expect(ir('N')).toEqual(['b3']);
    expect(ir('O')).toEqual(['p6', 'n5']);
    expect(ir('S')).toEqual(['p6', 'b3']);
    expect(ir('S')).toEqual(['coches']);
    expect(ir('S')).toEqual(['taller2']);
    completados = ['n1', 'n2', 'n3', 'n4'];
    expect(ir('S')).toEqual(['b2']);
    expect(ir('E')).toEqual(['p5', 'n4']);
  });

  test('una bifurcación da a elegir entre niveles, nunca entre tiendas: yendo hacia delante, cada rama llega a uno', () => {
    const todos = ['n1', 'n2', 'n3', 'n4'];
    /** Lo primero en lo que se para quien sale de `id` hacia `lado`. */
    const primero = (id: string, lado: Lado): string => {
      const viaje = empezarViaje(mundo, id, todos);
      expect(partir(mundo, viaje, lado, todos)).toBe('parte');
      llegar(viaje, todos);
      return viaje.nodo;
    };
    const cruces = mundo.nodos.filter((n) => !n.nivel && !n.lugar && n.id !== mundo.inicio && Object.keys(n.salidas).length > 2);
    expect(cruces.map((n) => ['O', 'E'].map((l) => primero(n.id, l as Lado)))).toEqual([['n3', 'n4'], ['n3', 'n4'], ['n5', 'n6']]);
    for (const n of lugares.filter((l) => l.casa)) expect(Object.keys(n.salidas).every((l) => l === 'N' || l === 'S'), n.id).toBe(true); // junto al camino, no en un desvío
  });

  test('pulsando en uno lejano se va por el camino más corto', () => {
    expect(camino(mundo, 'cruce', 'coches', ['n1', 'n2', 'n4'])).toHaveLength(11);
    expect(camino(mundo, 'cruce', 'items', ['n1'])).toBeNull();
  });

  test('su casa cabe en la hierba: no pisa ninguna carretera, ni su bordillo', () => {
    for (const n of lugares.filter((l) => l.casa)) {
      const s = n.casa === 'E' ? 1 : -1;
      const [cx, cy] = [n.x + NODO / 2, n.y + NODO / 2];
      const [x0, x1] = [cx + s * CASA_SITIO.desde, cx + s * CASA_SITIO.hasta].sort((a, b) => a - b) as [number, number];
      for (const c of TRAMOS) {
        const m = CARRETERA.total;
        const fuera = x0 >= c.x1 + m || x1 <= c.x0 - m || cy + CASA_SITIO.arriba >= c.y1 + m || cy + CASA_SITIO.abajo <= c.y0 - m;
        expect(fuera, `${n.id} sobre ${JSON.stringify(c)}`).toBe(true);
      }
    }
  });

  test('en la escuela se elige entre practicar, que es lo primero, y el taller', () => {
    const hecho: string[] = [];
    const { titulo, opciones } = menuEscuela('Escuela de manejo', { practicar: () => hecho.push('practicar'), taller: () => hecho.push('taller'), volver: () => hecho.push('volver') });
    expect(titulo).toBe('Escuela de manejo');
    expect(opciones.map((o) => o.texto)).toEqual(['Practicar', 'Taller', 'Volver']);
    for (const o of opciones) o.accion!();
    expect(hecho).toEqual(['practicar', 'taller', 'volver']);
  });

  test('para probar, todos los caminos abiertos, y el mapa sigue siendo válido', () => {
    expect(['', '?dev', '?dev&abierto'].map(caminosAbiertos)).toEqual([false, false, true]);
    const abierto = sinBarreras(mundo);
    expect(alcanzables(abierto, []).size).toBe(mundo.nodos.length);
    expect(tramosCerrados(abierto, [])).toEqual([]);
    expect(leerOverworld({ version: 1, ...abierto })).toEqual(abierto);
  });
});
