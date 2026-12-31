import { describe, expect, test } from 'vitest';
import { convertirNivel } from '../herramientas/niveles-v1.ts';
import { ErrorNivel, escribirNivel, leerNivel, type Nivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1 } from '../src/nucleo/pistas.ts';
import v1 from '../referencia/niveles.json';

// Los archivos tal como están en disco, sin pasar por el analizador de JSON. Los edita el autor: aquí no se fija ni cuáles hay ni qué llevan.
const archivos = import.meta.glob<string>('../src/datos/niveles/*.json', { query: '?raw', import: 'default', eager: true });

// Independiente de desdeItemV1, para comparar contra el original.
const SIN_ITEM = ['', 'puenteH', 'puenteV', 'abismo'];
const RENOMBRADOS: Record<string, string> = { coraza: 'escudo', llaveS1: 'llaveFantasma' };
/** Lo único que no viene de v1: las casillas que el autor marcó como secreto (5.11). */
const SECRETOS: Record<string, string[]> = { n1: ['9,24', '6,17'] };

// Lo que hace el conversor con los niveles de v1, que no cambian.
describe.each([
  ['n0', 40, { x: 4, y: 4 }, false],
  ['n1', 203, { x: 5, y: 37 }, false],
  ['prueba', 54, { x: 4, y: 4 }, true],
])('%s', (id, cuantas, inicio, desarrollo) => {
  const original = v1.niveles.find((n) => n.idNivel === id)!;
  const texto = escribirNivel(convertirNivel(original));
  const nivel = leerNivel(texto);

  test('conserva los datos del nivel', () => {
    expect(nivel).toMatchObject({ id, ancho: original.ancho, alto: original.alto, inicio });
    expect(nivel.desarrollo ?? false).toBe(desarrollo);
  });

  test(`tiene las ${cuantas} pistas del original, con su posición, bloque, item y geometría`, () => {
    const esperadas = original.pistas.map((p) => ({
      x: p.x / 100,
      y: p.y / 100,
      bloque: p.bloque,
      ...(!SIN_ITEM.includes(p.item) && { item: RENOMBRADOS[p.item] ?? p.item }),
      ...(SECRETOS[id]?.includes(`${p.x / 100},${p.y / 100}`) && (p.item ? { itemSecreto: true } : { secreto: true })),
      // pistas.test.ts compara estas formas con las clases Java.
      ...desdeModeloV1(p.modelo),
    }));
    const enOrden = <T extends { x: number; y: number }>(pistas: readonly T[]) =>
      [...pistas].sort((a, b) => a.y - b.y || a.x - b.x);

    expect(original.pistas).toHaveLength(cuantas);
    expect(nivel.pistas).toHaveLength(cuantas);
    expect(enOrden(nivel.pistas)).toStrictEqual(enOrden(esperadas));
  });

  test('leer y volver a escribir da el mismo texto', () => {
    expect(escribirNivel(nivel)).toBe(texto);
  });
});

test('la tabla de arriba tiene todos los niveles de v1', () => {
  expect(v1.niveles.map((n) => n.idNivel).sort()).toEqual(['n0', 'n1', 'prueba']);
});

test('todos los niveles guardados se leen, llevan el nombre de su archivo y se vuelven a escribir igual', () => {
  expect(Object.keys(archivos).length).toBeGreaterThan(0);
  for (const [ruta, texto] of Object.entries(archivos)) {
    const nivel = leerNivel(texto);
    expect(`${nivel.id}.json`).toBe(ruta.split('/').at(-1));
    expect(escribirNivel(nivel), ruta).toBe(texto);
  }
});

describe('escribirNivel', () => {
  const nivel: Nivel = {
    id: 'mi-nivel_2',
    ancho: 8,
    alto: 6,
    desarrollo: true,
    inicio: { x: 1, y: 2 },
    pistas: [
      { x: 3, y: 2, bloque: '2', tipo: 'puente', brazos: ['N', 'S', 'E', 'O'], flechas: [], tablero: 'H' },
      { x: 2, y: 2, bloque: '1', tipo: 'rampa', brazos: ['E', 'O'], flechas: [], rampa: 'E', item: 'moneda', itemSecreto: true },
      { x: 5, y: 1, bloque: '1', tipo: 'pista', brazos: ['N', 'S', 'O'], flechas: ['S', 'O'], compuertas: ['N', 'O'] },
    ],
  };
  const texto = `{
  "version": 2,
  "id": "mi-nivel_2",
  "desarrollo": true,
  "ancho": 8, "alto": 6,
  "inicio": { "x": 1, "y": 2 },
  "pistas": [
    { "x": 5, "y": 1, "bloque": "1", "brazos": "NSO", "flechas": "SO", "compuertas": "NO" },
    { "x": 2, "y": 2, "bloque": "1", "tipo": "rampa", "brazos": "EO", "rampa": "E", "item": "moneda", "secreto": true },
    { "x": 3, "y": 2, "bloque": "2", "tipo": "puente", "brazos": "NSEO", "tablero": "H" }
  ]
}
`;

  test('produce el formato de 6.5: una pista por línea, ordenadas por y y x', () => {
    expect(escribirNivel(nivel)).toBe(texto);
  });

  test('da lo mismo venga en el orden que venga', () => {
    const desordenado: Nivel = {
      ...nivel,
      pistas: [...nivel.pistas].reverse().map((p) => ({ ...p, brazos: [...p.brazos].reverse() })),
    };

    expect(escribirNivel(desordenado)).toBe(texto);
  });

  test('un nivel vacío, sin inicio, se guarda y se abre', () => {
    const vacio: Nivel = { id: 'nuevo', ancho: 1, alto: 1, pistas: [] };
    const escrito = escribirNivel(vacio);

    expect(escrito).toBe('{\n  "version": 2,\n  "id": "nuevo",\n  "ancho": 1, "alto": 1,\n  "pistas": []\n}\n');
    expect(leerNivel(escrito)).toStrictEqual(vacio);
  });

  test('lo escrito se vuelve a leer igual', () => {
    expect(escribirNivel(leerNivel(texto))).toBe(texto);
  });
});

const RECTA = { x: 1, y: 2, bloque: '1', brazos: 'EO' };
const BASE = { version: 2, id: 'a', ancho: 4, alto: 3, pistas: [RECTA] };
const conPista = (cambios: object) => ({ ...BASE, pistas: [{ ...RECTA, ...cambios }] });

function errores(json: unknown): readonly string[] {
  try {
    leerNivel(json);
  } catch (error) {
    if (error instanceof ErrorNivel) return error.errores;
    throw error;
  }
  return [];
}

describe('leerNivel', () => {
  test('acepta el texto o el objeto, y ordena los lados', () => {
    const json = conPista({ brazos: 'OSN', flechas: 'ON', tipo: 'pista' });

    expect(leerNivel(json)).toStrictEqual(leerNivel(JSON.stringify(json)));
    expect(leerNivel(json).pistas[0]).toMatchObject({ brazos: ['N', 'S', 'O'], flechas: ['N', 'O'] });
  });

  const EN = 'pistas[0], casilla (1, 2), ';

  test.each<[string, unknown, string]>([
    ['versión 1', { ...BASE, version: 1 }, 'version: se esperaba 2 y hay 1'],
    ['sin versión', { ...BASE, version: undefined }, 'version: se esperaba 2 y hay nada'],
    ['id con mayúsculas', { ...BASE, id: 'N1' }, 'id: solo admite a-z, 0-9, "_" y "-", y hay "N1"'],
    ['id con ruta', { ...BASE, id: '../a' }, 'id: solo admite a-z, 0-9, "_" y "-", y hay "../a"'],
    ['id vacío', { ...BASE, id: '' }, 'id: solo admite a-z, 0-9, "_" y "-", y hay ""'],
    ['ancho 0', { ...BASE, ancho: 0 }, 'ancho: se esperaba un entero mayor que 0 y hay 0'],
    ['alto decimal', { ...BASE, alto: 2.5 }, 'alto: se esperaba un entero mayor que 0 y hay 2.5'],
    ['ancho como texto', { ...BASE, ancho: '4' }, 'ancho: se esperaba un entero mayor que 0 y hay "4"'],
    ['desarrollo no booleano', { ...BASE, desarrollo: 'si' }, 'desarrollo: se esperaba true o false y hay "si"'],
    ['inicio no objeto', { ...BASE, inicio: null }, 'inicio: se esperaba un objeto con x e y, y hay null'],
    ['inicio fuera', { ...BASE, inicio: { x: 4, y: 0 } }, 'inicio, x: 4 está fuera de la rejilla (de 0 a 3)'],
    ['inicio sin y', { ...BASE, inicio: { x: 0 } }, 'inicio, y: se esperaba un número entero y hay nada'],
    ['pistas no lista', { ...BASE, pistas: {} }, 'pistas: se esperaba una lista y hay {}'],
    ['pista no objeto', { ...BASE, pistas: [7] }, 'pistas[0]: se esperaba un objeto y hay 7'],
    ['x fuera', conPista({ x: 4 }), 'pistas[0], casilla (4, 2), x: 4 está fuera de la rejilla (de 0 a 3)'],
    ['y negativa', conPista({ y: -1 }), 'pistas[0], casilla (1, -1), y: -1 está fuera de la rejilla (de 0 a 2)'],
    ['x decimal', conPista({ x: 1.5 }), 'pistas[0], casilla (1.5, 2), x: se esperaba un número entero y hay 1.5'],
    [
      'casilla repetida',
      { ...BASE, pistas: [RECTA, RECTA] },
      'pistas[1], casilla (1, 2), x e y: casilla repetida, ya la usa pistas[0]',
    ],
    ['bloque numérico', conPista({ bloque: 1 }), `${EN}bloque: se esperaba una cadena y hay 1`],
    ['tipo desconocido', conPista({ tipo: 'lava' }), `${EN}tipo: tipo desconocido "lava"`],
    ['sin brazos', conPista({ brazos: undefined }), `${EN}brazos: se esperaba una cadena de lados (NSEO) y hay nada`],
    ['brazo desconocido', conPista({ brazos: 'EOX' }), `${EN}brazos: lado desconocido "X" en "EOX"`],
    ['brazo repetido', conPista({ brazos: 'EOE' }), `${EN}brazos: lado "E" repetido en "EOE"`],
    ['flecha desconocida', conPista({ flechas: 'e' }), `${EN}flechas: lado desconocido "e" en "e"`],
    ['flecha repetida', conPista({ flechas: 'EE' }), `${EN}flechas: lado "E" repetido en "EE"`],
    ['compuerta desconocida', conPista({ compuertas: 'X' }), `${EN}compuertas: lado desconocido "X" en "X"`],
    ['compuerta sin brazo', conPista({ compuertas: 'N' }), `${EN}compuertas: el lado "N" no tiene brazo`],
    ['flecha sin brazo', conPista({ flechas: 'N' }), `${EN}flechas: el lado "N" no tiene brazo`],
    ['rampa sin dirección', conPista({ tipo: 'rampa' }), `${EN}rampa: falta en una pista de tipo "rampa"`],
    ['rampa en una recta', conPista({ rampa: 'E' }), `${EN}rampa: solo va en pistas de tipo "rampa"`],
    ['rampa desconocida', conPista({ tipo: 'rampa', rampa: 'X' }), `${EN}rampa: lado desconocido "X"`],
    ['puente sin tablero', conPista({ tipo: 'puente' }), `${EN}tablero: falta en una pista de tipo "puente"`],
    ['tablero en una recta', conPista({ tablero: 'H' }), `${EN}tablero: solo va en pistas de tipo "puente"`],
    ['tablero desconocido', conPista({ tipo: 'puente', tablero: 'N' }), `${EN}tablero: se esperaba "H" o "V" y hay "N"`],
    ['item desconocido', conPista({ item: 'cohete' }), `${EN}item: item desconocido "cohete"`],
    ['item con nombre de v1', conPista({ item: 'coraza' }), `${EN}item: item desconocido "coraza"`],
    ['item heredado de Object', conPista({ item: 'toString' }), `${EN}item: item desconocido "toString"`],
    [
      'item abismo',
      conPista({ tipo: 'abismo', item: 'abismo' }),
      `${EN}item: "abismo" no es un item de nivel: ese efecto lo da el tipo de pista`,
    ],
    ['secreto no booleano', conPista({ secreto: 'si' }), `${EN}secreto: se esperaba true, false, "pista", "item", "ambos" y hay "si"`],
    ['clave de pista mal escrita', conPista({ flecha: 'E' }), `${EN}flecha: clave desconocida`],
    ['clave de nivel desconocida', { ...BASE, titulo: 'Uno' }, 'titulo: clave desconocida'],
    ['clave de inicio desconocida', { ...BASE, inicio: { x: 0, y: 0, z: 0 } }, 'inicio, z: clave desconocida'],
    ['raíz no objeto', [], 'el nivel: se esperaba un objeto y hay []'],
  ])('rechaza: %s', (_, json, mensaje) => {
    expect(errores(json)).toEqual([mensaje]);
  });

  test('"secreto": false es lo mismo que no ponerlo', () => {
    expect(leerNivel(conPista({ secreto: false }))).toStrictEqual(leerNivel(BASE));
    expect(leerNivel(conPista({ secreto: true })).pistas[0]).toHaveProperty('secreto', true);
  });

  // [lo que dice el archivo, el item, si es secreta la pista, si lo es el item, lo que se vuelve a escribir]
  test.each([
    [true, undefined, true, undefined, true],
    [true, 'muro', true, undefined, true],
    [true, 'moneda', undefined, true, true], // como valía antes
    ['pista', 'moneda', true, undefined, 'pista'],
    ['item', 'moneda', undefined, true, true],
    ['ambos', 'moneda', true, true, 'ambos'],
    ['pista', undefined, true, undefined, true],
  ] as const)('secreto: %j con el item %s', (secreto, item, dePista, deItem, escrito) => {
    const leido = leerNivel(conPista({ secreto, item }));
    expect([leido.pistas[0]!.secreto, leido.pistas[0]!.itemSecreto]).toEqual([dePista, deItem]);
    const texto = escribirNivel(leido);
    expect(JSON.parse(texto).pistas[0].secreto).toBe(escrito);
    expect(leerNivel(texto)).toStrictEqual(leido);
  });

  test('un objeto que no se gana no puede ser secreto', () => {
    for (const secreto of ['item', 'ambos']) for (const item of ['muro', undefined]) expect(errores(conPista({ secreto, item }))).toHaveLength(1);
  });

  test('rechaza un texto que no es JSON', () => {
    expect(errores('{')).toEqual([expect.stringContaining('el archivo no es JSON válido')]);
  });

  test('reúne todos los errores, también en el mensaje', () => {
    const json = { ...BASE, id: 'A', pistas: [{ ...RECTA, brazos: 'X', item: 'x' }, { ...RECTA, x: 9 }, RECTA] };

    expect(errores(json)).toHaveLength(5);
    expect(() => leerNivel(json)).toThrow(/id: [\s\S]*brazos: [\s\S]*item: [\s\S]*x: 9 [\s\S]*casilla repetida/);
  });

  test('no rechaza inconsistencias de diseño', () => {
    const aMedias = {
      ...BASE,
      inicio: { x: 0, y: 0 }, // casilla sin pista
      pistas: [
        { x: 1, y: 2, bloque: '', brazos: '' },
        { x: 3, y: 0, bloque: '7', tipo: 'tunel', brazos: 'EO', item: 'tunelMeta' },
        { x: 0, y: 1, bloque: '1', tipo: 'rampa', brazos: 'N', rampa: 'S' },
      ],
    };

    expect(errores(aMedias)).toEqual([]);
    expect(errores({ ...BASE, pistas: [] })).toEqual([]);
  });
});
