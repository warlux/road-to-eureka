// Tiendas y taller (etapa 2, sección 5): cómo se ven en cada pantalla y cómo se compra.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import type { Partida } from '../../src/nucleo/partida.ts';
import { alMapa, conPartida, malColocado } from './juego.ts';
import { Navegador, VENTANAS, type Pantalla } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('dev');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

const TODOS = ['n1', 'n2', 'n3', 'n4'];
const SITIOS = ['items', 'taller2', 'coches'];
const partida = (p: Pantalla): Promise<Partida | null> => p.guardado<Partida>('partida:dev');

describe.each(Object.entries(VENTANAS))('en una pantalla %s', (_, ventana) => {
  test.each(SITIOS)('%s: nada se corta ni se sale', async (nodo) => {
    const p = await n.pagina({ ruta: '?dev', ventana, guardado: conPartida({ nodo, completados: TODOS, visitados: SITIOS, dinero: 900_000, piezas: ['llamas'], destapados: ['llamas'] }) });
    await alMapa(p);
    await p.tecla('Enter');
    await p.hasta('se abre', () => p.seVe('.menu.local'));
    await p.avanzar(1500);
    expect(await malColocado(p, '.menu.local')).toEqual([]);
    // Con el celular tumbado el juego es muy estrecho: ahí puede pasar por encima del marco.
    if (ventana !== VENTANAS.tumbado) {
      const [local, juego] = await p.pagina.evaluate(() => ['.menu.local', '#juego canvas'].map((s) => document.querySelector(s)!.getBoundingClientRect().width));
      expect(local).toBeLessThanOrEqual(juego!);
    }
    expect(p.errores).toEqual([]);
  });
});

test('comprar un coche: se celebra, y hasta decir si se lleva no hay nada más que pulsar', async () => {
  const p = await n.pagina({ ruta: '?dev', guardado: conPartida({ nodo: 'coches', completados: TODOS, visitados: SITIOS, dinero: 900_000 }) });
  await alMapa(p);
  await p.tecla('Enter');
  await p.hasta('se abre la tienda', () => p.seVe('.menu.local'));
  await p.avanzar(1500);
  await p.pulsar('Comprar');
  await p.avanzar(1500);
  expect(await p.texto()).toContain('¡Es tuyo!');
  await p.hasta('pregunta', async () => !(await p.texto()).includes('¡Es tuyo!'));
  await p.avanzar(1000);
  expect(await p.pagina.locator('.menu.local button:visible').count()).toBe(2);
  await p.tecla('Escape');
  expect(await p.seVe('button:visible >> text=me lo llevo')).toBe(true);
  expect(await partida(p)).toMatchObject({ coche: 'inicial', dinero: 800_000 });
  await p.pulsar('me lo llevo');
  await p.avanzar(500);
  expect(await partida(p)).toMatchObject({ coche: 'utilitario' });
  expect(p.errores).toEqual([]);
});
