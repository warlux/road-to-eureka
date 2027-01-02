// Un nivel por dentro: los marcadores, el escudo, perder una vida y el GAME OVER.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import type { Partida } from '../../src/nucleo/partida.ts';
import { alMapa, conPartida, enMapa, entrar, estado, malColocado, poner } from './juego.ts';
import { Navegador, VENTANAS, type Pantalla } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('dev');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

const BOLSA = { salto: 3, escudo: 2, sierra: 1, tnt: 3, llanta: 4, llaveN: 0, llaveFantasma: 0 };
const casilla = (p: Pantalla, cual: number): Promise<string> => p.pagina.locator('.casilla').nth(cual - 1).evaluate((e) => e.className);

describe.each(Object.entries(VENTANAS))('en una pantalla %s', (_, ventana) => {
  test('los marcadores caben, también con mucho de todo', async () => {
    const p = await n.pagina({ ruta: '?dev', ventana, guardado: conPartida({ nodo: 'n1', vidas: 9, dinero: 1_234_500, bolsa: BOLSA }) });
    await alMapa(p);
    await entrar(p);
    for (const caja of ['.panel.estado', '.panel.items']) expect(await malColocado(p, caja), caja).toEqual([]);
    expect(p.errores).toEqual([]);
  });
});

test('el escudo: se enciende, late al final, se acaba y se recarga', async () => {
  const p = await n.pagina({ ruta: '?dev', ventana: VENTANAS.pequena, guardado: conPartida({ nodo: 'n1', bolsa: BOLSA }) });
  await alMapa(p);
  await entrar(p);
  await p.tecla('Digit2');
  await p.tecla('Space');
  expect(await casilla(p, 2)).toContain('encendido');
  await p.tecla('Space');
  expect(await casilla(p, 2)).toContain('bloqueada');
  expect((await estado(p)).jugador.bolsa.escudo).toBe(1);
  await poner(p, (e) => {
    e.escudoHasta = e.paso + 120; // le quedan dos segundos
  });
  await p.avanzar(1500);
  expect(await casilla(p, 2)).toContain('encendido');
  await p.avanzar(1000);
  expect(await casilla(p, 2)).not.toContain('encendido');
  expect(await p.seVe('.casilla .recarga')).toBe(true);
  await p.avanzar(3000);
  expect(await p.seVe('.casilla .recarga')).toBe(false);
  expect(p.errores).toEqual([]);
});

test('sin energía el coche estalla y se pierde una vida; sin vidas, la grúa lo lleva a casa', async () => {
  const p = await n.pagina({ ruta: '?dev', ventana: VENTANAS.pequena, guardado: conPartida({ nodo: 'n1', vidas: 1, dinero: 100_000, bolsa: { ...BOLSA, escudo: 0 } }) });
  await alMapa(p);
  await entrar(p);
  for (const vidas of [0, null]) {
    await poner(p, ({ jugador }) => {
      jugador.energia = 1;
      jugador.bolsa.tnt = 1;
    });
    await p.tecla('Digit4');
    await p.tecla('Space');
    await p.hasta('muere', async () => (await estado(p)).jugador.energia === 0);
    await p.avanzar(4000);
    if (vidas !== null) expect((await estado(p)).jugador.vidas).toBe(vidas);
  }
  await p.hasta('ofrece la grúa', () => p.seVe('.velo:not([hidden]) .menu'));
  await p.avanzar(1000);
  expect(await p.texto('.velo:not([hidden]) .menu')).toMatch(/GAME OVER.*Continuar.*20\.000 monedas.*Terminar la partida/);
  expect(await malColocado(p, '.velo:not([hidden]) .menu')).toEqual([]);

  await p.pulsar('Continuar');
  await enMapa(p);
  await p.avanzar(6000); // lo que tarda en traerlo
  expect(await p.guardado<Partida>('partida:dev')).toMatchObject({ nodo: 'cruce', vidas: 3, dinero: 80_000 });
  await p.tecla('ArrowUp', 100);
  await p.avanzar(1500);
  expect(await p.guardado<Partida>('partida:dev')).toMatchObject({ nodo: 'n1' });
  expect(p.errores).toEqual([]);
});
