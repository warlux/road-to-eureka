import { describe, expect, test } from 'vitest';
import { desdeItemV1, ITEMS, SELECTOR, type Efecto, type ItemId } from '../src/nucleo/items.ts';
import { desdeModeloV1 } from '../src/nucleo/pistas.ts';
import v1 from '../referencia/niveles.json';

const pistas = v1.niveles.flatMap((n) => n.pistas);
const nombresV1 = [...new Set(pistas.map((p) => p.item))].sort();
const SIN_ITEM = ['', 'puenteH', 'puenteV', 'abismo'];
const RENOMBRADOS: Record<string, string> = { coraza: 'escudo', llaveS1: 'llaveFantasma' };

describe('desdeItemV1 con los niveles de referencia', () => {
  test('los niveles se han leído', () => {
    expect(nombresV1).toEqual(expect.arrayContaining(['', 'coraza', 'llaveS1', 'abismo', 'puenteH', 'puenteV']));
  });

  test.each(nombresV1.filter((n) => !SIN_ITEM.includes(n)))('"%s" está en la tabla', (nombre) => {
    const id = desdeItemV1(nombre);

    expect(id).toBe(RENOMBRADOS[nombre] ?? nombre);
    expect(Object.keys(ITEMS)).toContain(id);
  });

  test.each(SIN_ITEM)('"%s" deja la pista sin item', (nombre) => {
    expect(desdeItemV1(nombre)).toBeNull();
  });

  // Lo que se descarta lo conserva el tipo de pista.
  test.each([
    ['abismo', ['abismo', 'agua']],
    ['puenteH', ['puente']],
    ['puenteV', ['puente']],
  ])('"%s" solo aparece en pistas de tipo %j', (item, admitidos) => {
    const tipos = pistas.filter((p) => p.item === item).map((p) => desdeModeloV1(p.modelo).tipo);

    expect(tipos.length).toBeGreaterThan(0);
    for (const tipo of tipos) expect(admitidos).toContain(tipo);
  });

  test('robaObjetos existe en v1 aunque ningún nivel lo use', () => {
    expect(desdeItemV1('robaObjetos')).toBe('robaObjetos');
  });

  test.each(['cohete', 'Muro', 'escudo', 'llaveFantasma', 'toString'])('rechaza "%s" con un error claro', (nombre) => {
    expect(() => desdeItemV1(nombre)).toThrow(`Item v1 desconocido: "${nombre}"`);
  });
});

// Una fila por item de la tabla 6.2: efecto, permanente, la sierra lo destruye.
const TABLA: [ItemId, Efecto, boolean, boolean][] = [
  ['moneda', { tipo: 'dinero', cantidad: 10000 }, false, false],
  ['diamante', { tipo: 'dinero', cantidad: 100000 }, false, false],
  ['salto', { tipo: 'sumarItem', item: 'salto' }, false, false],
  ['escudo', { tipo: 'sumarItem', item: 'escudo' }, false, false],
  ['sierra', { tipo: 'sumarItem', item: 'sierra' }, false, false],
  ['tnt', { tipo: 'sumarItem', item: 'tnt' }, false, false],
  ['llanta', { tipo: 'sumarItem', item: 'llanta' }, false, false],
  ['llaveN', { tipo: 'sumarItem', item: 'llaveN' }, false, false],
  ['llaveFantasma', { tipo: 'sumarItem', item: 'llaveFantasma' }, false, false],
  ['bomba', { tipo: 'danio', unidades: 1 }, false, true],
  ['muro', { tipo: 'danio', unidades: 1 }, false, true],
  ['muroGrande', { tipo: 'danio', unidades: 2 }, false, true],
  ['clavos', { tipo: 'perderLlanta', cantidad: 1 }, true, true],
  ['peaje', { tipo: 'peaje', precio: 5000 }, true, true],
  ['robaObjetos', { tipo: 'robo' }, false, false],
  ['abismo', { tipo: 'muerte' }, true, false],
  ['tunel', { tipo: 'tunel', parte: 'entrada' }, true, false],
  ['tunelMeta', { tipo: 'tunel', parte: 'meta' }, true, false],
  ['tunelSalida', { tipo: 'tunel', parte: 'salida' }, true, false],
  ['pasarNivel', { tipo: 'pasarNivel' }, true, false],
  ['jefe1', { tipo: 'aparicionJefe' }, false, false],
];

describe('tabla de items', () => {
  test('tiene exactamente los items de 6.2', () => {
    // No son de v1 el cartel (5.23), los dos hallazgos de la etapa 2 ni lo que repara el carro.
    expect(Object.keys(ITEMS).sort()).toEqual([...TABLA.map(([id]) => id), 'cartel', 'permiso', 'pieza', 'reparacion'].sort());
    for (const i of ['permiso', 'pieza'] as const) expect(ITEMS[i]).toEqual({ efecto: { tipo: 'hallazgo' }, permanente: false, sierraLoDestruye: false });
    expect(ITEMS.reparacion).toEqual({ efecto: { tipo: 'reparar', unidades: 2 }, permanente: false, sierraLoDestruye: false });
    expect(ITEMS.cartel).toEqual({ efecto: { tipo: 'cartel' }, permanente: false, sierraLoDestruye: false });
  });

  test.each(TABLA)('%s', (id, efecto, permanente, sierraLoDestruye) => {
    expect(ITEMS[id]).toEqual({ efecto, permanente, sierraLoDestruye });
  });
});

describe('selector', () => {
  test('sigue el orden de 6.2', () => {
    expect(SELECTOR).toEqual(['salto', 'escudo', 'sierra', 'tnt', 'llaveN']);
  });

  // La llanta se acumula pero no se usa; la llave fantasma comparte casilla con la normal.
  test('solo contiene items que se usan desde la bolsa', () => {
    for (const id of SELECTOR) expect(ITEMS[id].efecto).toEqual({ tipo: 'sumarItem', item: id });
    expect(SELECTOR).not.toContain('llanta');
  });
});
