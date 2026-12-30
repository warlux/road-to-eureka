import { describe, expect, test } from 'vitest';
import { convertirNivel, type NivelV1 } from '../herramientas/niveles-v1.ts';
import { analizar, type Analisis, type CodigoAviso } from '../src/nucleo/analisis.ts';
import type { Casilla, Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import v1 from '../referencia/niveles.json';

// ---------------------------------------------------------------------------
// Ayudas para armar niveles pequeños
// ---------------------------------------------------------------------------

type Extra = Partial<PistaNivel>;

const pista = (x: number, y: number, brazos: string, extra: Extra = {}): PistaNivel => ({
  x,
  y,
  bloque: '1',
  tipo: 'pista',
  brazos: LADOS.filter((l) => brazos.includes(l)),
  flechas: [],
  ...extra,
});
const tunel = (x: number, y: number, item?: PistaNivel['item'], extra: Extra = {}): PistaNivel =>
  pista(x, y, 'EO', { tipo: 'tunel', ...(item && { item }), ...extra });
const eureka = (x: number, y: number, extra: Extra = {}): PistaNivel[] => [
  tunel(x, y, 'tunelMeta', extra),
  tunel(x + 1, y, 'pasarNivel', extra),
  tunel(x + 2, y, 'tunelSalida', extra),
];
const nivel = (pistas: PistaNivel[], extra: Partial<Nivel> = {}): Nivel => ({
  id: 'caso',
  ancho: 20,
  alto: 20,
  inicio: { x: 0, y: 0 },
  pistas,
  ...extra,
});

/** Pone `nuevas` en lugar de las que ocupen sus casillas. */
const con = (base: PistaNivel[], ...nuevas: PistaNivel[]): PistaNivel[] => [
  ...base.filter((p) => !nuevas.some((n) => n.x === p.x && n.y === p.y)),
  ...nuevas,
];
const sin = (base: PistaNivel[], x: number, y: number): PistaNivel[] => base.filter((p) => p.x !== x || p.y !== y);

/** Inicio, llave y túnel EUREKA en fila: no tiene ningún problema. */
const BASE = [pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'llaveN' }), ...eureka(2, 0)];

const codigos = (a: Analisis): CodigoAviso[] => a.avisos.map((v) => v.codigo);
const xy = (lista: readonly Casilla[]): [number, number][] => lista.map((c) => [c.x, c.y]);
/** Casillas de todos los avisos con ese código, o `undefined` si no hay ninguno. */
function afectadas(a: Analisis, codigo: CodigoAviso): [number, number][] | undefined {
  const suyos = a.avisos.filter((v) => v.codigo === codigo);
  return suyos.length ? suyos.flatMap((v) => xy(v.casillas)) : undefined;
}

// ---------------------------------------------------------------------------
// Niveles de v1
// ---------------------------------------------------------------------------

const original = (id: string): Nivel => convertirNivel(v1.niveles.find((n) => n.idNivel === id)!);
const bloqueDe = (n: Nivel, c: Casilla): string => n.pistas.find((p) => p.x === c.x && p.y === c.y)!.bloque;

test.each([
  ['prueba', 14, 49, 54],
  ['n1', 36, 200, 203],
  ['n0', 25, 40, 40],
])('%s: ruta de %i pistas, alcanzables %i de %i', (id, ruta, alcanzables, total) => {
  const a = analizar(original(id));

  expect(a.ruta).toHaveLength(ruta);
  expect(a.alcanzables).toHaveLength(alcanzables);
  expect(original(id).pistas).toHaveLength(total);
  expect(a.parcial).toBe(false);
});

describe('hallazgos de n1 (tabla 2.4)', () => {
  const n1 = original('n1');
  const a = analizar(n1);

  test('la rampa (6,19) lleva con un salto a la zona secreta: solo quedan fuera los bloques 0 y 19', () => {
    const alcanzados = new Set(a.alcanzables.map((c) => bloqueDe(n1, c)));
    const perdidos = [...new Set(n1.pistas.map((p) => p.bloque))].filter((b) => !alcanzados.has(b));

    expect(perdidos.map(Number).sort((x, y) => x - y)).toEqual([0, 19]);
    // El 19 es un solo abismo: no se avisa de él.
    expect(a.avisos.find((v) => v.codigo === 'inalcanzable')?.mensaje).toContain('el bloque 0.');
    expect(afectadas(a, 'inalcanzable')).toEqual([[5, 38]]);
  });

  test('callejón siempre en (16,18), y solo sin salto en (7,31) y de (8,30) a (12,30)', () => {
    expect(afectadas(a, 'callejon')).toEqual([[16, 18]]);
    expect(afectadas(a, 'callejonSinSalto')).toEqual([
      [8, 30],
      [9, 30],
      [10, 30],
      [11, 30],
      [12, 30],
      [7, 31],
    ]);
  });

  test('bloques partidos: 0, 16 y 40; el 17 y el 18 se unen saltando un abismo', () => {
    const partidos = a.avisos.filter((v) => v.codigo === 'bloquePartido');

    expect(partidos.map((v) => bloqueDe(n1, v.casillas[0]!))).toEqual(['0', '16', '40']);
    expect(xy(partidos.at(-1)!.casillas)).toEqual([18, 19, 24, 25, 26, 27, 28].map((y) => [15, y]));
  });

  test('salida de túnel suelta en (19,18)', () => {
    expect(afectadas(a, 'salidaSuelta')).toEqual([[19, 18]]);
  });

  test('ningún aviso es importante', () => {
    expect(a.avisos.filter((v) => v.importancia === 'importante')).toEqual([]);
  });
});

test('n0 no tiene ningún aviso', () => {
  expect(analizar(original('n0')).avisos).toEqual([]);
});

test('prueba es de desarrollo: sin avisos de meta, llave ni callejones', () => {
  expect(codigos(analizar(original('prueba')))).toEqual(['bloquePartido', 'bloquePartido', 'brazoSinPareja']);
});

// ---------------------------------------------------------------------------
// Un caso por aviso, y otro parecido que no avisa
// ---------------------------------------------------------------------------

test('el nivel base no avisa de nada, y la ruta dice dónde gastar la llave', () => {
  const a = analizar(nivel(BASE));

  expect(a.avisos).toEqual([]);
  expect(a.ruta).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0, usarLlave: true }, { x: 3, y: 0 }]);
});

describe('sinInicio', () => {
  test('falta', () => {
    const a = analizar(nivel(BASE, { inicio: undefined }));

    expect(codigos(a)).toEqual(['sinInicio']);
    expect(a.alcanzables).toEqual([]);
    expect(a.ruta).toBeUndefined();
  });

  test('cae en una casilla sin pista', () => {
    const a = analizar(nivel(BASE, { inicio: { x: 9, y: 9 } }));

    expect(codigos(a)).toEqual(['sinInicio']);
    expect(afectadas(a, 'sinInicio')).toEqual([[9, 9]]);
  });

  test('en otra pista del mismo camino no avisa', () => {
    expect(analizar(nivel(BASE, { inicio: { x: 1, y: 0 } })).avisos).toEqual([]);
  });
});

test('sinMeta: sin túnel EUREKA', () => {
  const calle = [pista(0, 0, 'E'), pista(1, 0, 'O')];

  expect(codigos(analizar(nivel(calle)))).toEqual(['sinMeta']);
  expect(analizar(nivel(BASE)).avisos).toEqual([]);
});

describe('sinRuta', () => {
  test('el túnel de meta sin llave', () => {
    const a = analizar(nivel(con(BASE, pista(1, 0, 'EO'))));

    // Lo que hay detrás del túnel cerrado tampoco se alcanza.
    expect(codigos(a)).toEqual(['sinRuta', 'inalcanzable']);
    expect(afectadas(a, 'sinRuta')).toEqual([[3, 0]]);
  });

  test('la llave bajo el inicio también cuenta', () => {
    const a = analizar(nivel(con(BASE, pista(0, 0, 'E', { item: 'llaveN' }), pista(1, 0, 'EO'))));

    expect(a.avisos).toEqual([]);
  });

  test('empezar sobre un abismo es morir', () => {
    const a = analizar(nivel(con(BASE, pista(0, 0, 'E', { tipo: 'abismo' }))));

    expect(codigos(a)).toContain('sinRuta');
  });
});

describe('tunelIncompleto', () => {
  test.each<[string, PistaNivel[], [number, number]]>([
    ['sin salida', sin(BASE, 4, 0), [2, 0]],
    ['sin centro', sin(BASE, 3, 0), [2, 0]],
    ['EUREKA sin la meta en el centro', con(BASE, tunel(3, 0)), [2, 0]],
    ['una de las tres no es de túnel', con(BASE, pista(4, 0, 'EO', { item: 'tunelSalida' })), [2, 0]],
    ['meta fuera de un túnel', [...BASE, pista(9, 9, '', { item: 'pasarNivel', bloque: '5' })], [9, 9]],
  ])('%s', (_, pistas, donde) => {
    expect(afectadas(analizar(nivel(pistas)), 'tunelIncompleto')).toEqual([donde]);
  });

  test('un túnel corriente completo no avisa', () => {
    const pistas = [
      pista(0, 0, 'E'),
      pista(1, 0, 'EO', { item: 'llaveN' }),
      tunel(2, 0, 'tunel'),
      tunel(3, 0),
      tunel(4, 0, 'tunelSalida'),
      pista(5, 0, 'EO', { item: 'llaveN' }),
      ...eureka(6, 0),
    ];

    expect(analizar(nivel(pistas)).avisos).toEqual([]);
  });
});

describe('llaveMalGastada', () => {
  // El caso de comprobarMalGasto() en el prototipo, con su mismo formato v1.
  const P = (x: number, modelo: string, item = '', y = 1) => ({ x: x * 100, y: y * 100, modelo, item, bloque: '1' });
  const PROTOTIPO: NivelV1 = {
    idNivel: 'malgasto',
    ancho: 7,
    alto: 4,
    startX: 340,
    startY: 140,
    pistas: [
      P(0, 'pRectaTunel', 'tunel'),
      P(1, 'pRectaTunel'),
      P(2, 'pRectaTunel', 'tunelSalida'),
      P(3, 'pInterseccionTS'),
      P(3, 'pRectaV', 'llaveN', 2),
      P(4, 'pRectaTunel', 'tunelMeta'),
      P(5, 'pRectaTunel', 'pasarNivel'),
      P(6, 'pRectaTunel', 'tunelSalida'),
    ],
  };

  test('gastar la única llave en el túnel equivocado', () => {
    const a = analizar(convertirNivel(PROTOTIPO));

    expect(a.ruta).toBeDefined();
    expect(afectadas(a, 'llaveMalGastada')).toEqual([[2, 1]]);
    expect(codigos(a)).not.toContain('callejon');
  });

  test('con dos llaves no avisa', () => {
    const dos: NivelV1 = {
      ...PROTOTIPO,
      pistas: [...PROTOTIPO.pistas, P(3, 'pRectaV', 'llaveN', 3)],
    };

    expect(codigos(analizar(convertirNivel(dos)))).not.toContain('llaveMalGastada');
  });
});

// Un desvío hacia abajo desde (1,0). En otro bloque, la puerta se cierra detrás y no se puede volver.
const DESVIO = (bloque: string): PistaNivel[] =>
  con(BASE, pista(1, 0, 'SEO', { item: 'llaveN' }), pista(1, 1, 'N', { bloque }));

describe('callejon', () => {
  test('la puerta se cierra detrás', () => {
    const a = analizar(nivel(DESVIO('2')));

    expect(codigos(a)).toEqual(['callejon']);
    expect(afectadas(a, 'callejon')).toEqual([[1, 1]]);
  });

  test('dentro del mismo bloque se puede volver', () => {
    expect(analizar(nivel(DESVIO('1'))).avisos).toEqual([]);
  });

  test('una flecha impide volver aunque sea el mismo bloque', () => {
    const pistas = con(DESVIO('1'), pista(1, 1, 'N', { flechas: ['N'] }));

    expect(afectadas(analizar(nivel(pistas)), 'callejon')).toEqual([[1, 1]]);
  });

  test('lo que hay más allá de la meta no cuenta: allí el nivel ya ha terminado', () => {
    const pistas = con(BASE, ...eureka(2, 0).slice(0, 2), tunel(4, 0, 'tunelSalida', { bloque: '2' }));

    expect(analizar(nivel(pistas)).avisos).toEqual([]);
  });
});

// Un desvío que solo vuelve al camino saltando un abismo desde una rampa.
const ATAJO = (bloque: string): PistaNivel[] => [
  pista(0, 0, 'E'),
  pista(1, 0, 'SEO'),
  pista(2, 0, 'EO', { item: 'llaveN' }),
  pista(3, 0, 'EO'),
  pista(4, 0, 'SEO'),
  ...eureka(5, 0),
  pista(1, 1, 'NE', { bloque }),
  pista(2, 1, 'EO', { bloque, tipo: 'rampa', rampa: 'E' }),
  pista(3, 1, 'EO', { tipo: 'abismo' }),
  pista(4, 1, 'NO'),
];

describe('salto largo desde una rampa', () => {
  // La rampa apunta a una pista normal; detrás hay otra a la que solo se llega saltando.
  const conRampa = (lejana: PistaNivel): PistaNivel[] => [
    pista(0, 0, 'SE'),
    ...BASE.slice(1),
    pista(0, 1, 'NS', { tipo: 'rampa', rampa: 'S' }),
    pista(0, 2, 'NEO'),
    lejana,
  ];

  test('pasa por encima de cualquier pista, no solo de un abismo', () => {
    const a = analizar(nivel(conRampa(pista(0, 3, 'S'))));

    expect(xy(a.alcanzables)).toContainEqual([0, 2]);
    expect(xy(a.alcanzables)).toContainEqual([0, 3]);
  });

  test('no aterriza en un abismo', () => {
    const a = analizar(nivel(conRampa(pista(0, 3, 'S', { tipo: 'abismo' }))));

    expect(xy(a.alcanzables)).toContainEqual([0, 2]);
    expect(xy(a.alcanzables)).not.toContainEqual([0, 3]);
  });
});

describe('callejonSinSalto', () => {
  test('sin un salto no se sale del desvío', () => {
    const a = analizar(nivel(ATAJO('2')));

    expect(codigos(a)).toEqual(['callejonSinSalto']);
    expect(afectadas(a, 'callejonSinSalto')).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  test('si se puede volver atrás no avisa', () => {
    expect(analizar(nivel(ATAJO('1'))).avisos).toEqual([]);
  });

  test('si la meta exige saltar, no se señala todo lo que hay antes', () => {
    const pistas = [
      pista(0, 0, 'E'),
      pista(1, 0, 'EO', { item: 'llaveN', tipo: 'rampa', rampa: 'E' }),
      pista(2, 0, 'EO', { tipo: 'agua' }),
      ...eureka(3, 0),
    ];
    const a = analizar(nivel(pistas));

    expect(a.ruta).toBeDefined();
    expect(a.avisos).toEqual([]);
  });
});

describe('inalcanzable', () => {
  test('una pista aislada', () => {
    const a = analizar(nivel([...BASE, pista(9, 9, '', { bloque: '5' })]));

    expect(codigos(a)).toEqual(['inalcanzable']);
    expect(afectadas(a, 'inalcanzable')).toEqual([[9, 9]]);
    expect(a.avisos[0]?.mensaje).toContain('el bloque 5');
  });

  test.each(['abismo', 'agua'] as const)('un %s aislado no avisa', (tipo) => {
    expect(analizar(nivel([...BASE, pista(9, 9, '', { tipo, bloque: '5' })])).avisos).toEqual([]);
  });
});

describe('bloquePartido', () => {
  const con2Bloques = (llave: string, meta: string) =>
    nivel([pista(0, 0, 'E', { bloque: 'a' }), pista(1, 0, 'EO', { item: 'llaveN', bloque: llave }), ...eureka(2, 0, { bloque: meta })]);

  test('el mismo bloque en dos trozos', () => {
    const a = analizar(con2Bloques('b', 'a'));

    expect(codigos(a)).toEqual(['bloquePartido']);
    expect(afectadas(a, 'bloquePartido')).toEqual([
      [0, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ]);
  });

  test('dos bloques seguidos no avisan', () => {
    expect(analizar(con2Bloques('a', 'b')).avisos).toEqual([]);
  });
});

describe('brazos', () => {
  const abajo = (p?: PistaNivel) => analizar(nivel([...con(BASE, pista(1, 0, 'SEO', { item: 'llaveN' })), ...(p ? [p] : [])]));

  test('brazoSinPareja: la vecina no tiene el brazo opuesto', () => {
    const a = abajo(pista(1, 1, ''));

    expect(afectadas(a, 'brazoSinPareja')).toEqual([[1, 0]]);
    expect(codigos(a)).not.toContain('brazoAHueco');
  });

  test('brazoAHueco: no hay pista al otro lado', () => {
    const a = abajo();

    expect(codigos(a)).toEqual(['brazoAHueco']);
    expect(afectadas(a, 'brazoAHueco')).toEqual([[1, 0]]);
  });

  test.each([
    ['con pareja', pista(1, 1, 'N')],
    ['hacia un abismo, tenga o no el brazo', pista(1, 1, '', { tipo: 'abismo' })],
    ['un abismo con brazos sueltos', pista(1, 1, 'NSEO', { tipo: 'abismo' })],
  ])('no avisa %s', (_, p) => {
    expect(abajo(p).avisos).toEqual([]);
  });

  test('el extremo de salida de una rampa no necesita pareja', () => {
    const pistas = [...ATAJO('1'), pista(2, 2, 'E', { tipo: 'rampa', rampa: 'E' }), pista(3, 2, '')];

    expect(codigos(analizar(nivel(pistas)))).not.toContain('brazoSinPareja');
  });
});

describe('salidaSuelta', () => {
  test('una salida sin su entrada dos casillas a la izquierda', () => {
    const a = analizar(nivel([...BASE, tunel(5, 0, 'tunelSalida')]));

    expect(codigos(a)).toEqual(['salidaSuelta']);
    expect(afectadas(a, 'salidaSuelta')).toEqual([[5, 0]]);
    expect(a.avisos[0]?.importancia).toBe('leve');
  });

  test('una pista de túnel sin item no avisa', () => {
    expect(analizar(nivel([...BASE, tunel(5, 0, undefined, { brazos: ['O'] })])).avisos).toEqual([]);
  });
});

test('los importantes van primero', () => {
  const a = analizar(nivel([pista(0, 0, 'E'), pista(9, 9, '', { bloque: '5' })]));

  expect(a.avisos.map((v) => [v.importancia, v.codigo])).toEqual([
    ['importante', 'sinMeta'],
    ['leve', 'inalcanzable'],
    ['leve', 'brazoAHueco'],
  ]);
});

test('con desarrollo se omiten meta, llave y callejones, y se mantiene lo demás', () => {
  const desarrollo = { desarrollo: true };
  const roto = [...DESVIO('2'), pista(9, 9, '', { item: 'pasarNivel', bloque: '5' }), tunel(5, 0, 'tunelSalida')];

  expect(codigos(analizar(nivel(roto, desarrollo)))).toEqual(['tunelIncompleto', 'inalcanzable', 'salidaSuelta']);
  expect(analizar(nivel([pista(0, 0, '')], desarrollo)).avisos).toEqual([]);
  expect(codigos(analizar(nivel(con(BASE, pista(1, 0, 'EO')), desarrollo)))).toEqual(['inalcanzable']);
});

// ---------------------------------------------------------------------------
// Límite de estados y niveles a medias
// ---------------------------------------------------------------------------

describe('límite de estados', () => {
  // En un pasillo sin llaves hay un estado por pista: aquí, cinco. La última pista queda aislada.
  const pasillo = nivel([
    pista(0, 0, 'E'),
    pista(1, 0, 'EO'),
    pista(2, 0, 'EO', { item: 'pasarNivel' }),
    pista(3, 0, 'EO'),
    pista(4, 0, 'O'),
    pista(9, 9, '', { bloque: 'x' }),
  ], { desarrollo: true });

  test('justo en el límite no es parcial', () => {
    const a = analizar(pasillo, { limiteEstados: 5 });

    expect(a.parcial).toBe(false);
    expect(codigos(a)).toEqual(['tunelIncompleto', 'inalcanzable']);
  });

  test('uno menos: parcial, pero con la ruta que haya encontrado', () => {
    const a = analizar(pasillo, { limiteEstados: 4 });

    expect(a.parcial).toBe(true);
    expect(a.ruta).toHaveLength(3);
    expect(a.alcanzables).toHaveLength(4);
    expect(codigos(a)).toEqual(['tunelIncompleto']);
  });

  test('sin túneles, las llaves no multiplican los estados', () => {
    const rejilla = Array.from({ length: 36 }, (_, i) => pista(i % 6, Math.floor(i / 6), 'NSEO', { item: 'llaveN' }));

    expect(analizar(nivel(rejilla), { limiteEstados: 36 }).parcial).toBe(false);
  });

  test('parcial: no se dan los avisos que exigen haberlo explorado todo', () => {
    const a = analizar(original('n1'), { limiteEstados: 10 });

    expect(a.parcial).toBe(true);
    expect(a.ruta).toBeUndefined();
    expect(codigos(a)).toEqual([
      'bloquePartido',
      'bloquePartido',
      'bloquePartido',
      'brazoSinPareja',
      'brazoAHueco',
      'salidaSuelta',
    ]);
  });
});

describe('niveles vacíos o a medias', () => {
  test('vacío', () => {
    const a = analizar(nivel([], { inicio: undefined }));

    expect(codigos(a)).toEqual(['sinInicio', 'sinMeta']);
    expect(a).toMatchObject({ alcanzables: [], parcial: false });
  });

  test.each<[string, PistaNivel]>([
    ['una pista sin brazos ni bloque', pista(0, 0, '', { bloque: '' })],
    ['una boca de salida en el borde', tunel(0, 0, 'tunelSalida')],
    ['una entrada sola', tunel(0, 0, 'tunel')],
    ['una meta sola', tunel(0, 0, 'pasarNivel')],
    ['una rampa hacia fuera', pista(0, 0, 'NS', { tipo: 'rampa', rampa: 'N' })],
    ['un puente solo', pista(0, 0, 'NSEO', { tipo: 'puente', tablero: 'H' })],
  ])('%s', (_, p) => {
    expect(() => analizar(nivel([p]))).not.toThrow();
  });

  test('niveles al azar: nunca lanza y el resultado son datos planos', () => {
    let semilla = 7;
    const azar = (n: number): number => {
      semilla = (semilla * 1103515245 + 12345) % 2147483648;
      return Math.floor((semilla / 2147483648) * n);
    };
    const elegir = <T>(lista: readonly T[]): T => lista[azar(lista.length)]!;
    const items = [undefined, undefined, undefined, 'llaveN', 'tunel', 'tunelMeta', 'tunelSalida', 'pasarNivel', 'jefe1'] as const;
    const tipos = ['pista', 'pista', 'pista', 'rampa', 'puente', 'tunel', 'abismo', 'agua'] as const;

    for (let i = 0; i < 300; i++) {
      const pistas: PistaNivel[] = [];
      for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 5; x++) {
          if (!azar(4)) continue;
          const tipo = elegir(tipos);
          const item = elegir(items);
          pistas.push(
            pista(x, y, LADOS.filter(() => azar(4)).join(''), {
              tipo,
              bloque: String(azar(3)),
              flechas: azar(6) ? [] : [elegir(LADOS)],
              ...(tipo === 'rampa' && { rampa: elegir(LADOS) }),
              ...(item && { item }),
            }),
          );
        }
      }
      const a = analizar(nivel(pistas, { inicio: { x: azar(5), y: azar(5) } }), { limiteEstados: 2000 });

      expect(structuredClone(a)).toStrictEqual(a);
    }
  });
});
