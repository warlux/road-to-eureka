// Guardar y leer la partida (plan, 6.6 y T6.3).
import { describe, expect, test } from 'vitest';
import { claveIlegible, CLAVE_PARTIDA, CLAVE_PARTIDA_DEV, escribirPartida, Guardado, leerPartida, VERSION_PARTIDA } from '../src/juego/guardado.ts';
import { MUNDO, MUNDO_DEV } from '../src/juego/niveles.ts';
import { jugadorDe, partidaNueva, type Partida } from '../src/nucleo/partida.ts';

const nueva = partidaNueva('cruce');
const avanzada: Partida = {
  nodo: 'n2', vidas: 1, dinero: 125_000, bolsa: { ...nueva.bolsa, salto: 3, llanta: 2, llaveFantasma: 1 }, completados: ['n0', 'n1'], secretos: { n1: ['9,24'] },
  coche: 'todoterreno', coches: { ...nueva.coches, todoterreno: { coraza: 1, mejoras: { energia: 1, coraza: 2, velocidad: 0, maletero: 0 } } },
  piezas: ['llamas'], destapados: ['llamas'], existencias: { items1: { salto: 2, escudo: 0 }, items2: {} },
  novedades: ['items'], visitados: ['items', 'coches'], permisos: 2, huellas: {
    n1: { gastado: { '9,24': 'usado', '4,34': 'destruido' }, zonas: ['0', '4'], puentes: ['17,34'], huecos: ['8,30'], vencidos: [] },
    n0: { gastado: {}, zonas: ['0'], puentes: [], huecos: [], vencidos: [{ casa: '4,8', x: 330.5, y: 812, mira: 'E' }] },
  },
};
/** Escrita por la versión 0.2.2, tal cual: antes de que hubiera coches. */
const DE_022 = '{"version":1,"nodo":"n1","vidas":2,"dinero":115000,"bolsa":{"salto":5,"escudo":1,"sierra":0,"tnt":2,"llanta":3,"llaveN":1,"llaveFantasma":1},"completados":["n1"],"secretos":{"n1":["item 9,24","pista 6,17"]}}';

/** Almacén de mentira. `lleno`: rechaza lo que se escribe. */
class Falso {
  readonly datos = new Map<string, string>();
  lleno = false;
  getItem = (c: string): string | null => this.datos.get(c) ?? null;
  setItem = (c: string, v: string): void => {
    if (this.lleno) throw new DOMException('lleno', 'QuotaExceededError');
    this.datos.set(c, v);
  };
  removeItem = (c: string): void => void this.datos.delete(c);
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

test('al terminar la partida no queda nada de ella, ni de lo que no se hubiera podido guardar; la otra no se toca', () => {
  const a = new Falso();
  const dev = new Guardado(() => a, MUNDO_DEV, CLAVE_PARTIDA_DEV);
  const g = new Guardado(() => a, MUNDO);
  for (const x of [dev, g]) x.guardar(avanzada);
  a.lleno = true;
  dev.guardar(nueva);
  dev.borrar();
  expect(dev.leer()).toEqual({ estado: 'ninguna' });
  expect(dev.falla).toBe(false);
  expect(g.leer()).toEqual({ estado: 'valida', partida: avanzada });
  expect(() => new Guardado(() => { throw new DOMException('bloqueado', 'SecurityError'); }, MUNDO).borrar()).not.toThrow();
});

describe('coches (etapa 2)', () => {
  const partida = (texto: string): Partida => (leerPartida(texto, MUNDO) as { partida: Partida }).partida;

  test('una partida de la 0.2 se lee sin perder nada, con el coche de siempre, y se puede seguir guardando', () => {
    const { version: _, ...antes } = JSON.parse(DE_022) as Partida & { version: number };
    const leida = partida(DE_022);
    expect(leida).toEqual({ ...antes, coche: 'inicial', coches: { inicial: { coraza: 0, mejoras: { energia: 0, coraza: 0, velocidad: 0, maletero: 0 } } }, piezas: [], destapados: [], existencias: {}, novedades: [], visitados: [], permisos: 0, huellas: {} });
    expect(partida(escribirPartida(leida))).toEqual(leida);
    const { salto, llanta, dinero, energia } = { ...jugadorDe(leida), ...jugadorDe(leida).bolsa };
    expect({ salto, llanta, dinero, energia }).toEqual({ salto: 5, llanta: 4, dinero: 115_000, energia: 3 });
  });

  test('un coche que ya no está en el catálogo se olvida, y si era el que se llevaba, se sigue con el inicial', () => {
    const p = partida(con({ coche: 'nave', coches: { ...avanzada.coches, nave: { coraza: 9, mejoras: {} } } }));
    expect(p).toEqual({ ...avanzada, coche: 'inicial' });
  });

  test('el inicial está siempre, y una mejora que no existía al guardar es que no se tiene', () => {
    const p = partida(con({ coches: { todoterreno: { coraza: 1, mejoras: { energia: 1, turbo: 3 } } } }));
    expect(p.coches).toEqual({ ...nueva.coches, todoterreno: { coraza: 1, mejoras: { energia: 1, coraza: 0, velocidad: 0, maletero: 0 } } });
  });

  test('lo que antes se dejaba en el taller espera ahora en otro de sus coches', () => {
    const coches = { todoterreno: { coraza: 1, mejoras: {} } };
    expect(partida(con({ coche: 'todoterreno', coches, taller: { tnt: 2, nave: 1 } })).coches.inicial).toMatchObject({ guarda: { tnt: 2 } });
    expect(partida(con({ coche: 'inicial', coches, taller: { tnt: 2 } })).coches.todoterreno).toMatchObject({ guarda: { tnt: 2 } });
    expect(partida(con({ coche: 'todoterreno', coches, taller: {} })).coches.inicial).not.toHaveProperty('guarda');
  });

  test('si se baja lo que admite un coche, no se lleva más de lo que puede', () => {
    const p = partida(con({ coches: { todoterreno: { coraza: 50, mejoras: { energia: 9, coraza: 9, velocidad: 9, maletero: 9 } } } }));
    expect(jugadorDe(p)).toMatchObject({ coraza: 4, energia: 5, vehiculo: { maletero: 4 } });
  });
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
    ['coche que no es texto', con({ coche: 3 })], ['coches en lista', con({ coches: [] })], ['coche sin coraza', con({ coches: { inicial: { mejoras: {} } } })], ['coraza negativa', con({ coches: { llamas: { coraza: -1, mejoras: {} } } })],
    ['mejoras como texto', con({ coches: { llamas: { coraza: 1, mejoras: { energia: 'x' } } } })], ['piezas con números', con({ piezas: [1] })], ['destapados con números', con({ destapados: [1] })], ['taller con texto', con({ taller: { tnt: 'x' } })], ['maletero con texto', con({ coches: { llamas: { coraza: 1, mejoras: {}, guarda: { tnt: 'x' } } } })], ['existencias sin cantidades', con({ existencias: { items1: 4 } })],
    ['permisos negativos', con({ permisos: -1 })], ['huellas en lista', con({ huellas: [] })],
    ...Object.entries({ gastado: { '9,24': 'perdido' }, zonas: [4], puentes: 'x', huecos: null, vencidos: [{ casa: '4,8', x: 1, y: 2, mira: 'arriba' }] }).map(([que, v]) => [`huella con ${que} raro`, con({ huellas: { n1: { ...avanzada.huellas.n1, [que]: v } } })] as [string, string]),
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
        expect(() => jugadorDe(l.partida)).not.toThrow();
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
