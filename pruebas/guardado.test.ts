// Guardar y leer la partida (plan, 6.6 y T6.3).
import { describe, expect, test } from 'vitest';
import { claveIlegible, CLAVE_PARTIDA, CLAVE_PARTIDA_DEV, escribirPartida, Guardado, leerPartida, VERSION_PARTIDA } from '../src/juego/guardado.ts';
import { MUNDO, MUNDO_DEV } from '../src/juego/niveles.ts';
import { partidaNueva, type Partida } from '../src/nucleo/partida.ts';

const nueva = partidaNueva('cruce');
const avanzada: Partida = {
  nodo: 'n2', vidas: 1, dinero: 125_000, bolsa: { ...nueva.bolsa, salto: 3, llanta: 2, llaveFantasma: 1 }, completados: ['n0', 'n1'], secretos: { n1: ['9,24'] },
};

/** Almacén de mentira. `lleno`: rechaza lo que se escribe. */
class Falso {
  readonly datos = new Map<string, string>();
  lleno = false;
  getItem = (c: string): string | null => this.datos.get(c) ?? null;
  setItem = (c: string, v: string): void => {
    if (this.lleno) throw new DOMException('lleno', 'QuotaExceededError');
    this.datos.set(c, v);
  };
}
const con = (cambios: object): string => JSON.stringify({ ...JSON.parse(escribirPartida(avanzada)), ...cambios });

test('lo que se guarda se lee igual, también desde otra visita', () => {
  const a = new Falso();
  expect(new Guardado(() => a, MUNDO).leer()).toEqual({ estado: 'ninguna' });
  for (const partida of [nueva, avanzada]) {
    expect(new Guardado(() => a, MUNDO).guardar(partida)).toBe(true);
    expect(new Guardado(() => a, MUNDO).leer()).toEqual({ estado: 'valida', partida });
  }
  expect([...a.datos.keys()]).toEqual([CLAVE_PARTIDA]);
});

describe('modo de desarrollo', () => {
  test('una partida parada en n0 continúa sin él desde el inicio, con todo lo demás intacto', () => {
    const enN0 = { ...avanzada, nodo: 'n0' };
    expect(leerPartida(escribirPartida(enN0), MUNDO_DEV)).toEqual({ estado: 'valida', partida: enN0 });
    expect(leerPartida(escribirPartida(enN0), MUNDO)).toEqual({ estado: 'valida', partida: { ...enN0, nodo: 'cruce' } });
  });

  test('su partida va aparte', () => {
    const a = new Falso();
    new Guardado(() => a, MUNDO).guardar(avanzada);
    const dev = new Guardado(() => a, MUNDO_DEV, CLAVE_PARTIDA_DEV);
    expect(dev.leer()).toEqual({ estado: 'ninguna' });
    dev.guardar(nueva);
    expect(new Guardado(() => a, MUNDO).leer()).toEqual({ estado: 'valida', partida: avanzada });
  });
});

describe('datos que no valen', () => {
  test.each([
    ['vacío', ''], ['JSON cortado', escribirPartida(avanzada).slice(0, -9)], ['nulo', 'null'], ['número', '7'], ['lista', '[]'],
    ['sin versión', con({ version: undefined })], ['versión futura', con({ version: VERSION_PARTIDA + 1 })], ['versión como texto', con({ version: '1' })],
    ['vidas negativas', con({ vidas: -1 })], ['vidas partidas', con({ vidas: 1.5 })], ['dinero como texto', con({ dinero: '9' })], ['dinero enorme', con({ dinero: 1e300 })],
    ['sin bolsa', con({ bolsa: undefined })], ['bolsa con texto', con({ bolsa: { salto: 'muchos' } })], ['completados que no es lista', con({ completados: 'n1' })],
    ['completados con números', con({ completados: [1] })], ['secretos sin lista', con({ secretos: { n1: 2 } })], ['sin secretos', con({ secretos: null })],
  ])('%s: se dice que no se puede leer, sin romper nada', (_, texto) => {
    expect(leerPartida(texto, MUNDO)).toEqual({ estado: 'ilegible' });
  });

  test('cortada o cambiada por cualquier sitio, nunca lanza un error, y si se da por buena está entera', () => {
    const texto = escribirPartida(avanzada);
    for (let i = 0; i < texto.length; i++) {
      for (const t of [texto.slice(0, i), texto.slice(0, i) + texto.slice(i + 1), `${texto.slice(0, i)}9${texto.slice(i + 1)}`]) {
        const l = leerPartida(t, MUNDO);
        if (l.estado !== 'valida') continue;
        expect(Object.keys(l.partida.bolsa)).toEqual(Object.keys(nueva.bolsa));
        expect(MUNDO.nodos.some((n) => n.id === l.partida.nodo)).toBe(true);
      }
    }
  });

  test('antes de escribir encima de algo ilegible se guarda una copia', () => {
    const a = new Falso();
    const futura = con({ version: 9 });
    a.setItem(CLAVE_PARTIDA, futura);
    const g = new Guardado(() => a, MUNDO);
    expect(g.leer()).toEqual({ estado: 'ilegible' });
    g.guardar(nueva);
    g.guardar(avanzada);
    expect(a.getItem(claveIlegible(CLAVE_PARTIDA))).toBe(futura);
    expect(g.leer()).toEqual({ estado: 'valida', partida: avanzada });
  });
});

describe('lo que se puede arreglar se arregla', () => {
  const partida = (texto: string): Partida => (leerPartida(texto, MUNDO) as { partida: Partida }).partida;

  test('un sitio que ya no existe, o al que no se llega, devuelve al inicio con todo lo demás', () => {
    for (const cambios of [{ nodo: 'z9' }, { nodo: 7 }]) expect(partida(con(cambios))).toEqual({ ...avanzada, nodo: 'cruce' });
    expect(partida(con({ completados: [] }))).toEqual({ ...avanzada, completados: [], nodo: 'cruce' });
  });

  test('un item que no existía al guardar empieza como en una partida nueva, y uno que ya no existe se olvida', () => {
    const { salto: _, ...resto } = avanzada.bolsa;
    expect(partida(con({ bolsa: { ...resto, cohete: 5 } })).bolsa).toEqual({ ...avanzada.bolsa, salto: 0 });
  });

  test('lo repetido cuenta una vez', () => {
    expect(partida(con({ completados: ['n1', 'n1'], secretos: { n1: ['9,24', '9,24'] } }))).toMatchObject({ completados: ['n1'], secretos: { n1: ['9,24'] } });
  });
});

describe('cuando no se puede guardar', () => {
  test('almacén lleno: lo dice, y la partida sigue en memoria hasta que se pueda', () => {
    const a = new Falso();
    const g = new Guardado(() => a, MUNDO);
    g.guardar(nueva);
    a.lleno = true;
    expect(g.guardar(avanzada)).toBe(false);
    expect(g.falla).toBe(true);
    expect(g.leer()).toEqual({ estado: 'valida', partida: avanzada });
    expect(new Guardado(() => a, MUNDO).leer()).toEqual({ estado: 'valida', partida: nueva });
    a.lleno = false;
    expect(g.guardar(avanzada)).toBe(true);
    expect(g.falla).toBe(false);
    expect(new Guardado(() => a, MUNDO).leer()).toEqual({ estado: 'valida', partida: avanzada });
  });

  test('almacén bloqueado: ni leer ni guardar lanzan un error', () => {
    const g = new Guardado(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    }, MUNDO);
    expect(g.leer()).toEqual({ estado: 'ninguna' });
    expect(g.guardar(avanzada)).toBe(false);
    expect(g.leer()).toEqual({ estado: 'valida', partida: avanzada });
  });
});
