import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { convertirNivel, type NivelV1 } from '../herramientas/niveles-v1.ts';
import { analizar, type Analisis, type CodigoAviso } from '../src/nucleo/analisis.ts';
import type { ItemId } from '../src/nucleo/items.ts';
import { leerNivel, type Casilla, type Nivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import { eureka, nivel, original, pista, tunel } from './niveles.ts';

// ---------------------------------------------------------------------------
// Ayudas para armar niveles pequeños
// ---------------------------------------------------------------------------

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
    expect(a.avisos.find((v) => v.codigo === 'inalcanzable')?.mensaje).toContain('la zona 0.');
    expect(afectadas(a, 'inalcanzable')).toEqual([[5, 38]]);
  });

  test('el único encierro es (16,18): la zona de (8,30) no lo es, porque tiene un abismo al lado', () => {
    expect(afectadas(a, 'encierro')).toEqual([[16, 18]]);
    expect(afectadas(a, 'encierroSinSalto')).toBeUndefined();
  });

  test('no avisa de lo que puede ser a propósito: bloques en varios trozos, brazos sueltos ni salidas sin túnel', () => {
    expect(codigos(a)).toEqual(['encierro', 'inalcanzable']);
  });

  test('ningún aviso es importante', () => {
    expect(a.avisos.filter((v) => v.importancia === 'importante')).toEqual([]);
  });
});

test('n0 no tiene ningún aviso', () => {
  expect(analizar(original('n0')).avisos).toEqual([]);
});

test('prueba es de desarrollo: sin avisos de meta, llave ni encierros', () => {
  expect(analizar(original('prueba')).avisos).toEqual([]);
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
  test('el túnel de meta sin llave: dice que falta, y nada más', () => {
    const a = analizar(nivel(con(BASE, pista(1, 0, 'EO'))));

    // Lo que hay detrás del túnel cerrado no es otro problema.
    expect(codigos(a)).toEqual(['faltaLlave']);
    expect(afectadas(a, 'faltaLlave')).toEqual([[3, 0]]);
    expect(a.avisos[0]?.mensaje).toContain('Falta una llave');
  });

  test('sin camino, con llave o sin ella', () => {
    const a = analizar(nivel(sin(BASE, 1, 0)));

    expect(codigos(a)).toEqual(['sinRuta', 'inalcanzable']);
    expect(a.avisos[0]?.mensaje).toContain('ningún camino');
  });

  test('si solo se llega perdiendo una vida, se llega: se reaparece en el inicio con la llave', () => {
    // La llave está tras una puerta que se cierra, junto a un abismo.
    const pistas = [pista(0, 0, 'SE'), pista(1, 0, 'EO'), ...eureka(2, 0), pista(0, 1, 'NS', { bloque: '2', item: 'llaveN' }), pista(0, 2, 'NSEO', { bloque: '2', tipo: 'abismo' })];
    const a = analizar(nivel(pistas));

    expect(a.avisos).toEqual([]);
    expect(a.ruta).toBeUndefined();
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
    expect(codigos(a)).not.toContain('encierro');
    expect(a.avisos.find((v) => v.codigo === 'llaveMalGastada')?.importancia).toBe('leve');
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

describe('encierro', () => {
  test('la puerta se cierra detrás', () => {
    const a = analizar(nivel(DESVIO('2')));

    expect(codigos(a)).toEqual(['encierro']);
    expect(afectadas(a, 'encierro')).toEqual([[1, 1]]);
  });

  const conFondo = (...fondo: PistaNivel[]) => analizar(nivel([...con(DESVIO('2'), pista(1, 1, 'NS', { bloque: '2' })), ...fondo]));

  test.each<[string, PistaNivel[]]>([
    ['un abismo', [pista(1, 2, 'NSEO', { bloque: '2', tipo: 'abismo' })]],
    ['agua', [pista(1, 2, 'NSEO', { bloque: '2', tipo: 'agua' })]],
    ['una rampa que lanza fuera de las pistas', [pista(1, 2, 'NS', { bloque: '2', tipo: 'rampa', rampa: 'S' })]],
  ])('no lo es si se puede perder: %s', (_, fondo) => {
    expect(conFondo(...fondo).avisos).toEqual([]);
  });

  test('un jefe solo elimina mientras vive: vencido, quien se queda dentro con su llave está encerrado', () => {
    const pistas = [pista(0, 0, 'SE'), pista(1, 0, 'EO'), ...eureka(2, 0), pista(0, 1, 'NS', { bloque: '2' }), pista(0, 2, 'N', { bloque: '2', item: 'jefe1' })];

    expect(codigos(analizar(nivel(pistas)))).toContain('faltaLlave');
    expect(codigos(analizar(nivel([...con(pistas, pista(0, 1, 'NSE', { bloque: '2' })), pista(1, 1, 'NSEO', { bloque: '2', tipo: 'abismo' })])))).not.toContain('faltaLlave');
  });

  test('un abismo al que no se puede ir no ayuda', () => {
    const trasFlecha = analizar(nivel([...con(DESVIO('2'), pista(1, 1, 'NS', { bloque: '2', flechas: ['S'] })), pista(1, 2, 'NSEO', { bloque: '2', tipo: 'abismo' })]));

    expect(afectadas(trasFlecha, 'encierro')).toEqual([[1, 1]]);
    expect(afectadas(conFondo(pista(1, 2, '', { bloque: '2', tipo: 'abismo' })), 'encierro')).toEqual([[1, 1]]);
  });

  test('dentro del mismo bloque se puede volver', () => {
    expect(analizar(nivel(DESVIO('1'))).avisos).toEqual([]);
  });

  test('una flecha impide volver aunque sea el mismo bloque', () => {
    const pistas = con(DESVIO('1'), pista(1, 1, 'N', { flechas: ['N'] }));

    expect(afectadas(analizar(nivel(pistas)), 'encierro')).toEqual([[1, 1]]);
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

describe('encierroSinSalto', () => {
  test('sin un salto se cae en un islote del que no se sale', () => {
    const a = analizar(nivel(con(ATAJO('2'), pista(3, 1, ''))));

    expect(codigos(a)).toEqual(['encierro', 'encierroSinSalto']);
    expect(afectadas(a, 'encierro')).toEqual([[3, 1]]);
    expect(afectadas(a, 'encierroSinSalto')).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  test('con un abismo delante de la rampa, quien no tiene salto pierde y vuelve a empezar', () => {
    expect(analizar(nivel(ATAJO('2'))).avisos).toEqual([]);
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
  test('bajo un puente se llega rompiéndolo, si el nivel tiene una sierra', () => {
    const conPuente = (item?: ItemId, tablero: 'H' | 'V' = 'H') => analizar(nivel([
      pista(0, 1, 'E'), pista(1, 1, 'EO', { item }), pista(2, 1, 'NSEO', { tipo: 'puente', tablero }), pista(2, 2, 'N', { secreto: true }), pista(2, 0, 'S'), ...eureka(3, 1),
    ], { inicio: { x: 0, y: 1 } }));
    expect(afectadas(conPuente(), 'inalcanzable')).toEqual([[2, 0], [2, 2]]);
    expect(codigos(conPuente())).toContain('secretoInalcanzable');
    expect(codigos(conPuente('sierra'))).not.toContain('inalcanzable');
    expect(codigos(conPuente('sierra'))).not.toContain('secretoInalcanzable');
    // Por el camino de abajo no hay nada que romper.
    expect(codigos(conPuente('sierra', 'V'))).toContain('inalcanzable');
  });

  test('una pista aislada', () => {
    const a = analizar(nivel([...BASE, pista(9, 9, '', { bloque: '5' })]));

    expect(codigos(a)).toEqual(['inalcanzable']);
    expect(afectadas(a, 'inalcanzable')).toEqual([[9, 9]]);
    expect(a.avisos[0]?.mensaje).toContain('la zona 5');
  });

  test.each(['abismo', 'agua'] as const)('un %s aislado no avisa', (tipo) => {
    expect(analizar(nivel([...BASE, pista(9, 9, '', { tipo, bloque: '5' })])).avisos).toEqual([]);
  });
});

describe('no avisa de lo que puede ser a propósito', () => {
  const abajo = (p?: PistaNivel) => analizar(nivel([...con(BASE, pista(1, 0, 'SEO', { item: 'llaveN' })), ...(p ? [p] : [])]));

  test('el mismo bloque en dos trozos', () => {
    const pistas = [pista(0, 0, 'E', { bloque: 'a' }), pista(1, 0, 'EO', { item: 'llaveN', bloque: 'b' }), ...eureka(2, 0, { bloque: 'a' })];

    expect(analizar(nivel(pistas)).avisos).toEqual([]);
  });

  test('un brazo que no da a ninguna pista: se dibuja cerrado', () => {
    expect(abajo().avisos).toEqual([]);
  });

  test('una vecina sin el brazo opuesto solo cuenta porque no se llega a ella', () => {
    expect(codigos(abajo(pista(1, 1, '')))).toEqual(['inalcanzable']);
  });

  test('una salida de túnel suelta', () => {
    expect(analizar(nivel([...BASE, tunel(5, 0, 'tunelSalida')])).avisos).toEqual([]);
  });
});

test('los importantes van primero', () => {
  const a = analizar(nivel([pista(0, 0, 'E'), pista(9, 9, '', { bloque: '5' })]));

  expect(a.avisos.map((v) => [v.importancia, v.codigo])).toEqual([
    ['importante', 'sinMeta'],
    ['leve', 'inalcanzable'],
  ]);
});

describe('maleteroCorto', () => {
  /** Llave, `n` rampas seguidas con un abismo detrás de cada una, una pista y EUREKA. En las de `conSalto`, hay uno que recoger. */
  const rampas = (n: number, ...conSalto: number[]): PistaNivel[] => [
    pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'llaveN' }),
    ...Array.from({ length: n }, (_, i) => [
      pista(2 + 2 * i, 0, 'EO', { tipo: 'rampa', rampa: 'E', ...(conSalto.includes(i) && { item: 'salto' as const }) }), pista(3 + 2 * i, 0, 'EO', { tipo: 'abismo' }),
    ]).flat(),
    pista(2 + 2 * n, 0, 'EO'), ...eureka(3 + 2 * n, 0),
  ];

  test('tres saltos seguidos caben; cuatro, no, y señala la rampa donde falta', () => {
    expect(analizar(nivel(rampas(3))).avisos).toEqual([]);
    const a = analizar(nivel(rampas(4)));
    expect(codigos(a)).toEqual(['maleteroCorto']);
    expect(afectadas(a, 'maleteroCorto')).toEqual([[8, 0]]);
    expect(a.avisos[0]!.mensaje).toContain('más de 3 saltos');
  });

  test('con otro por el camino, sí', () => {
    expect(analizar(nivel(rampas(4, 1))).avisos).toEqual([]);
    expect(analizar(nivel(rampas(6, 3))).avisos).toEqual([]);
    expect(afectadas(analizar(nivel(rampas(8, 3))), 'maleteroCorto')).toEqual([[14, 0]]);
  });

  test('si se puede ir por otro lado, no avisa', () => {
    // Por debajo, de la llave a la última pista.
    const rodeo = Array.from({ length: 10 }, (_, n) => pista(n + 1, 1, n === 0 ? 'NE' : n === 9 ? 'NO' : 'EO'));
    expect(analizar(nivel(con([...rampas(4), ...rodeo], pista(1, 0, 'SEO', { item: 'llaveN' }), pista(10, 0, 'SEO')))).avisos).toEqual([]);
  });

  test('ningún nivel del juego lo pide', () => {
    for (const archivo of readdirSync('src/datos/niveles').filter((f) => f.endsWith('.json'))) {
      const { desarrollo: _, ...resto } = leerNivel(readFileSync(`src/datos/niveles/${archivo}`, 'utf8').replaceAll('\r\n', '\n'));
      const a = analizar(resto);
      expect([archivo, a.parcial, a.ruta !== undefined, codigos(a).includes('maleteroCorto')]).toEqual([archivo, false, true, false]);
    }
  });
});

test('ningún nivel del juego necesita llaves de fuera: en cada uno se empieza sin ninguna', () => {
  for (const archivo of readdirSync('src/datos/niveles').filter((f) => f.endsWith('.json'))) {
    const { desarrollo: _, ...resto } = leerNivel(readFileSync(`src/datos/niveles/${archivo}`, 'utf8').replaceAll('\r\n', '\n'));
    expect([archivo, codigos(analizar(resto)).includes('faltaLlave'), analizar(resto).ruta !== undefined]).toEqual([archivo, false, true]);
  }
});

test('con desarrollo se omiten meta, llave y encierros, y se mantiene lo demás', () => {
  const desarrollo = { desarrollo: true };
  const roto = [...DESVIO('2'), pista(9, 9, '', { item: 'pasarNivel', bloque: '5' }), tunel(5, 0, 'tunelSalida')];

  expect(codigos(analizar(nivel(roto, desarrollo)))).toEqual(['tunelIncompleto', 'inalcanzable']);
  expect(analizar(nivel([pista(0, 0, '')], desarrollo)).avisos).toEqual([]);
  expect(analizar(nivel(con(BASE, pista(1, 0, 'EO')), desarrollo)).avisos).toEqual([]);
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
    expect(a.avisos).toEqual([]);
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
