import { beforeEach, describe, expect, test } from 'vitest';
import { esTeclaDelJuego, Teclas } from '../src/juego/teclas.ts';
import { SELECTOR } from '../src/nucleo/items.ts';

let t: Teclas;
beforeEach(() => {
  t = new Teclas();
});
const pulsar = (...teclas: string[]) => teclas.forEach((x) => t.pulsar(x));

test('sin teclas, quieto y conservando la mira', () => {
  expect(t.leer()).toEqual({ dx: 0, dy: 0, mira: null, usarItem: false, siguienteItem: false, elegir: null });
});

test('de 1 a 5 eligen su casilla durante un solo paso; con dos, la última', () => {
  SELECTOR.forEach((item, i) => {
    for (const tecla of [`Digit${i + 1}`, `Numpad${i + 1}`]) {
      t.pulsar(tecla);
      expect(t.leer().elegir).toBe(item);
      expect(t.leer().elegir).toBeNull();
      t.soltar(tecla);
    }
  });
  pulsar('Digit1', 'Digit4');
  expect(t.leer().elegir).toBe('tnt');
  for (const tecla of ['Digit0', 'Digit6']) expect(esTeclaDelJuego(tecla)).toBe(false);
});

test('las dos formas de elegir conviven: Q y Control pasan al siguiente, y los números van directos', () => {
  for (const tecla of ['KeyQ', 'ControlLeft', 'ControlRight']) {
    pulsar(tecla, 'Digit3');
    expect(t.leer()).toMatchObject({ siguienteItem: true, elegir: 'sierra' });
    t.soltar(tecla);
    t.soltar('Digit3');
  }
});

test.each([
  ['ArrowUp', 'KeyW', 0, -1, 'N'],
  ['ArrowDown', 'KeyS', 0, 1, 'S'],
  ['ArrowRight', 'KeyD', 1, 0, 'E'],
  ['ArrowLeft', 'KeyA', -1, 0, 'O'],
])('%s y %s mueven igual', (flecha, letra, dx, dy, mira) => {
  for (const tecla of [flecha, letra]) {
    t.soltarTodo();
    t.pulsar(tecla);
    expect(t.leer()).toMatchObject({ dx, dy, mira });
  }
});

describe('direcciones', () => {
  test('la última pulsada manda en la mira, y al soltarla vuelve la anterior', () => {
    pulsar('ArrowUp', 'ArrowRight');
    expect(t.leer()).toMatchObject({ dx: 1, dy: -1, mira: 'E' });
    t.soltar('ArrowRight');
    expect(t.leer()).toMatchObject({ dx: 0, dy: -1, mira: 'N' });
    t.soltar('ArrowUp');
    expect(t.leer()).toMatchObject({ dx: 0, dy: 0, mira: null });
  });

  test('soltar la más antigua no cambia la mira', () => {
    pulsar('ArrowUp', 'ArrowRight');
    t.leer();
    t.soltar('ArrowUp');
    expect(t.leer()).toMatchObject({ dx: 1, dy: 0, mira: 'E' });
  });

  test('entre dos opuestas también manda la última', () => {
    pulsar('ArrowLeft', 'ArrowRight');
    expect(t.leer()).toMatchObject({ dx: 1, mira: 'E' });
    t.soltar('ArrowRight');
    expect(t.leer()).toMatchObject({ dx: -1, mira: 'O' });
  });

  test('con dos teclas para el mismo lado, soltar una no detiene el carro', () => {
    pulsar('ArrowUp', 'KeyW');
    t.leer();
    t.soltar('ArrowUp');
    expect(t.leer().dy).toBe(-1);
  });
});

describe('pulsaciones', () => {
  test.each([
    ['Space', 'usarItem'],
    ['ControlLeft', 'siguienteItem'],
    ['ControlRight', 'siguienteItem'],
    ['KeyQ', 'siguienteItem'],
  ] as const)('%s vale un solo paso aunque se mantenga', (tecla, campo) => {
    t.pulsar(tecla);
    expect(t.leer()[campo]).toBe(true);
    t.pulsar(tecla, true); // repetición automática
    t.pulsar(tecla);
    expect(t.leer()[campo]).toBe(false);
    t.soltar(tecla);
    t.pulsar(tecla);
    expect(t.leer()[campo]).toBe(true);
  });

  test('una pulsación corta entre dos pasos no se pierde y dura un paso', () => {
    pulsar('Space', 'ArrowLeft');
    t.soltar('Space');
    t.soltar('ArrowLeft');
    expect(t.leer()).toMatchObject({ dx: -1, mira: 'O', usarItem: true });
    expect(t.leer()).toMatchObject({ dx: 0, mira: null, usarItem: false });
  });

  test('soltar y volver a pulsar entre dos pasos la deja pulsada y como la más reciente', () => {
    pulsar('ArrowUp', 'ArrowRight');
    t.soltar('ArrowUp');
    t.pulsar('ArrowUp');
    expect(t.leer().mira).toBe('N');
    expect(t.leer()).toMatchObject({ dx: 1, dy: -1, mira: 'N' });
  });
});

test('al perder el foco se suelta todo, y la repetición de una tecla mantenida no la revive', () => {
  pulsar('ArrowUp', 'Space', 'KeyM');
  t.soltarTodo();
  t.pulsar('ArrowUp', true);
  expect(t.leer()).toMatchObject({ dy: 0, mira: null, usarItem: false });
  expect(t.leerOrdenes()).toEqual([]);
  t.soltar('ArrowUp');
  t.pulsar('ArrowUp');
  expect(t.leer().dy).toBe(-1);
});

test('M y Escape se reconocen y no llegan a la simulación', () => {
  pulsar('KeyM', 'Escape');
  expect(t.leer()).toEqual({ dx: 0, dy: 0, mira: null, usarItem: false, siguienteItem: false, elegir: null });
  expect(t.leerOrdenes()).toEqual(['mapa', 'pausa']);
  expect(t.leerOrdenes()).toEqual([]);
});

test('no se apropia de otras teclas', () => {
  for (const tecla of ['F5', 'F12', 'KeyR', 'Tab', 'toString']) expect(esTeclaDelJuego(tecla)).toBe(false);
});
