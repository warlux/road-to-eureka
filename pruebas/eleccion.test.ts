// Elegir items (plan, 5.13): solo lo que se tiene, solo cuando es evidente, y directo con su tecla.
import { describe, expect, test } from 'vitest';
import { SELECTOR, type ItemContable } from '../src/nucleo/items.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

const con = (bolsa: Partial<Jugador['bolsa']>, items: readonly ItemContable[] = []): Conductor =>
  new Conductor(nivel([pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })), pista(items.length + 1, 0, 'O')]), jugadorInicial(bolsa));

test('con cualquier combinación de la bolsa, Q recorre solo las casillas llenas, y null solo sale con la bolsa vacía', () => {
  for (let bits = 0; bits < 64; bits++) {
    const casillas = [...SELECTOR, 'llaveFantasma'] as const;
    const c = con(Object.fromEntries(casillas.map((item, i) => [item, bits & (1 << i) ? 2 : 0])));
    const llenas = SELECTOR.filter((item, i) => bits & (1 << i) || (item === 'llaveN' && bits & 32));
    const vistas = Array.from({ length: llenas.length + 1 }, () => {
      const { seleccionado } = c.estado;
      c.paso({ siguienteItem: true });
      return seleccionado;
    });

    expect(vistas).toEqual(llenas.length ? [...llenas, llenas[0]] : [null]);
  }
});

describe('se elige solo cuando es evidente', () => {
  test('lo primero que se coge queda elegido; lo siguiente no cambia la elección', () => {
    const c = con({}, ['tnt', 'salto']);
    expect(c.estado.seleccionado).toBeNull();
    c.hastaPista('E', 2, 0);
    expect(c.estado.seleccionado).toBe('tnt');
    c.hastaPista('E', 3, 0);

    expect(c.estado.jugador.bolsa.salto).toBe(1);
    expect(c.estado.seleccionado).toBe('tnt');
  });

  test('al gastar el último no queda ninguno elegido, y seguir pulsando no gasta otra cosa', () => {
    const c = con({ sierra: 1, tnt: 2, salto: 1 });
    c.usarItem('tnt');
    expect(c.estado.seleccionado).toBe('tnt');
    c.usar();
    expect(c.estado.seleccionado).toBeNull();
    for (let n = 0; n < 5; n++) expect(c.usar()).toEqual([{ tipo: 'usoVacio', item: null }]);
    expect(c.estado.jugador.bolsa).toMatchObject({ sierra: 1, tnt: 0, salto: 1 });
    // Q va al primero que se tenga, y cada tecla, al suyo.
    c.paso({ siguienteItem: true });
    expect(c.estado.seleccionado).toBe('salto');
    c.usar('E');
    c.aterrizar();
    expect(c.estado.seleccionado).toBeNull();
    c.paso({ elegir: 'sierra' });
    expect(c.estado.seleccionado).toBe('sierra');
  });

  test('sin nada elegido pero con algo en la bolsa, coger otra cosa no la elige; con la bolsa vacía, sí', () => {
    const c = con({ escudo: 1, salto: 1 }, ['tnt', 'sierra']);
    c.paso({ elegir: 'escudo' });
    c.mundo.estado.jugador.bolsa.escudo = 0;
    c.hastaPista('E', 2, 0);
    expect(c.estado.jugador.bolsa.tnt).toBe(1);
    expect(c.estado.seleccionado).toBeNull();
    Object.assign(c.mundo.estado.jugador.bolsa, { tnt: 0, salto: 0 });
    c.paso();
    c.hastaPista('E', 3, 0);
    expect(c.estado.seleccionado).toBe('sierra');
  });

  test('el escudo que absorbe el golpe también cuenta', () => {
    const c = con({ escudo: 1 }, ['llanta']);
    c.usar();
    expect(c.estado.seleccionado).toBe('escudo');
    c.mundo.estado.jugador.bolsa.escudo = 0;
    c.mundo.estado.escudoActivo = false;
    c.paso();

    expect(c.estado.seleccionado).toBeNull();
  });
});

test('elegir directamente una casilla vacía no cambia nada', () => {
  const c = con({ salto: 1, tnt: 1 });
  c.paso({ elegir: 'tnt' });
  expect(c.estado.seleccionado).toBe('tnt');
  c.paso({ elegir: 'sierra' });

  expect(c.estado.seleccionado).toBe('tnt');
});

test('con solo la llave fantasma la casilla se elige, y usarla avisa sin gastar nada', () => {
  const c = con({ llaveFantasma: 1 });
  expect(c.estado.seleccionado).toBe('llaveN');

  expect(c.usar()).toEqual([{ tipo: 'llaveSinUso', por: 'otraLlave' }]);
  expect(c.estado.jugador.bolsa.llaveFantasma).toBe(1);
});

test('con la bolsa vacía, pulsarlo todo sin parar no rompe nada', () => {
  const c = con({});
  for (let n = 0; n < 200; n++) c.paso({ siguienteItem: true, usarItem: true, elegir: SELECTOR[n % 5]! });

  expect(c.estado.seleccionado).toBeNull();
  expect(new Set(c.tipos())).toEqual(new Set(['usoVacio']));
});
