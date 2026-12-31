// Lo que se conserva entre niveles (plan, 6.6).
import { describe, expect, test } from 'vitest';
import { textoSecretos } from '../src/juego/textos.ts';
import { anotarSecretos, completar, jugadorDe, partidaNueva, practicar, secretosDe, trasGameOver, type Partida } from '../src/nucleo/partida.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';
import { nivel, original, pista } from './niveles.ts';

const nueva = partidaNueva('p0');
const n1 = original('n1');
const con = (cambios: Partial<Partida>): Partida => ({ ...nueva, ...cambios });
/** Como acaba un nivel quien ha recogido y perdido cosas en él. */
const alAcabar = { ...jugadorInicial({ salto: 3, tnt: 1, llanta: 2 }), vidas: 1, dinero: 120_000, energia: 1 };

test('una partida nueva empieza como dice 6.1, y se entra a los niveles con ella', () => {
  expect(jugadorDe(nueva)).toEqual(jugadorInicial());
});

test('practicar solo apunta que se ha hecho: ni vidas, ni dinero, ni bolsa', () => {
  const antes = con({ vidas: 1, dinero: 5000, completados: ['n1'] });
  expect(practicar(antes, 'autoescuela')).toEqual({ ...antes, completados: ['n1', 'autoescuela'] });
  const hecha = practicar(antes, 'autoescuela');
  expect(practicar(hecha, 'autoescuela')).toBe(hecha);
});

describe('completar', () => {
  test('la primera vez se conserva todo lo que se lleva, y la energía se rellena', () => {
    const p = completar(nueva, 'n1', alAcabar);
    expect(p).toMatchObject({ vidas: 1, dinero: 120_000, completados: ['n1'], bolsa: { salto: 3, tnt: 1, llanta: 2 } });
    expect(jugadorDe(p)).toEqual({ ...alAcabar, energia: 3, bolsa: { ...alAcabar.bolsa, llanta: 4 } }); // y las llantas pinchadas se cambian
    expect(jugadorDe(completar(nueva, 'n1', { ...alAcabar, bolsa: { ...alAcabar.bolsa, llanta: 6 } })).bolsa.llanta).toBe(6); // los repuestos se quedan
    expect(nueva.completados).toEqual([]);
  });

  test('repetir un nivel, tantas veces como se quiera, no da ni quita nada', () => {
    let p = completar(nueva, 'n0', alAcabar);
    const antes = structuredClone(p);
    for (let i = 0; i < 5; i++) p = completar(p, 'n0', { ...jugadorDe(p), vidas: 0, dinero: p.dinero + 10_000, bolsa: { ...p.bolsa, tnt: 9 } });
    expect(p).toEqual(antes);
  });
});

test('jugar un nivel no toca la partida: salir a medias, reiniciar o cerrar la pestaña no dan ni quitan nada', () => {
  const p = con({ bolsa: { ...nueva.bolsa, salto: 1 } });
  const antes = structuredClone(p);
  const jugador = jugadorDe(p);
  const sim = new Simulacion(nivel([pista(0, 0, 'E', { item: 'salto' }), pista(1, 0, 'O')]), jugador, 1);
  for (let i = 0; i < 5; i++) sim.paso({ dx: 1, dy: 0, mira: 'E', usarItem: i === 3, siguienteItem: false, elegir: null });
  jugador.bolsa.salto = 99;
  expect(p).toEqual(antes);
});

test('tras un GAME OVER se vuelve con tres vidas, o con las que hubiera si eran más, y con la misma bolsa', () => {
  const p = con({ vidas: 0, dinero: 5000 });
  expect(trasGameOver(p)).toEqual({ ...p, vidas: 3 });
  expect(trasGameOver(con({ vidas: 5 })).vidas).toBe(5);
});

describe('secretos', () => {
  const [llave, salto] = [n1.pistas.findIndex((p) => p.x === 9 && p.y === 24), n1.pistas.findIndex((p) => p.x === 6 && p.y === 17)] as [number, number];

  test('se suman los de todos los intentos, una vez cada uno, y se guardan por su casilla', () => {
    let p = anotarSecretos(nueva, n1, { secretos: [], itemsSecretos: [llave] });
    p = anotarSecretos(p, n1, { secretos: [], itemsSecretos: [llave] });
    expect(p.secretos).toEqual({ n1: ['item 9,24'] });
    expect(anotarSecretos(p, n1, { secretos: [], itemsSecretos: [] })).toBe(p);
    expect(anotarSecretos(p, n1, { secretos: [salto], itemsSecretos: [] }).secretos).toEqual({ n1: ['item 9,24', 'pista 6,17'] });
  });

  test('una partida de antes conserva los suyos: valen lo mismo y no se apuntan dos veces', () => {
    const vieja = con({ completados: ['n1'], secretos: { n1: ['9,24', '6,17'] } });
    expect(secretosDe(vieja, n1)).toEqual({ encontrados: 2, total: 2 });
    expect(anotarSecretos(vieja, n1, { secretos: [salto], itemsSecretos: [llave] })).toBe(vieja);
    expect(anotarSecretos(con({ secretos: { n1: ['9,24'] } }), n1, { secretos: [salto], itemsSecretos: [llave] }).secretos.n1).toEqual(['9,24', 'pista 6,17']);
  });

  test('si a esa casilla se le añade el otro secreto, el de antes sigue siendo el del objeto', () => {
    const dos = { ...n1, pistas: n1.pistas.map((p, i) => (i === llave ? { ...p, secreto: true as const } : p)) };
    const vieja = con({ completados: ['n1'], secretos: { n1: ['9,24'] } });
    expect(secretosDe(vieja, dos)).toEqual({ encontrados: 1, total: 3 });
    const luego = anotarSecretos(vieja, dos, { secretos: [llave], itemsSecretos: [llave] });
    expect(luego.secretos.n1).toEqual(['9,24', 'pista 9,24']);
    expect(secretosDe(luego, dos).encontrados).toBe(2);
  });

  test('cuántos hay solo se dice con el nivel completado', () => {
    const p = anotarSecretos(nueva, n1, { secretos: [], itemsSecretos: [llave] });
    expect(secretosDe(nueva, n1)).toEqual({ encontrados: 0, total: null });
    expect(secretosDe(p, n1)).toEqual({ encontrados: 1, total: null });
    expect(secretosDe(completar(p, 'n1', alAcabar), n1)).toEqual({ encontrados: 1, total: 2 });
    expect([secretosDe(nueva, n1), secretosDe(p, n1), secretosDe(completar(p, 'n1', alAcabar), n1), { encontrados: 0, total: 0 }].map(textoSecretos)).toEqual(['', 'Secretos: 1 de ?', 'Secretos: 1 de 2', '']);
  });

  test('si el nivel cambia, uno que ya no existe no cuenta', () => {
    expect(secretosDe(con({ completados: ['n1'], secretos: { n1: ['0,0', '9,24'] } }), n1)).toEqual({ encontrados: 1, total: 2 });
  });
});
