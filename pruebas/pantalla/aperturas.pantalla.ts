// Lo que se ve abrir una sola vez en el mapa (etapa 2, sección 4): cada tienda, y el taller de la escuela de manejo.
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import type { Partida } from '../../src/nucleo/partida.ts';
import { alMapa, completarNivel1, conPartida } from './juego.ts';
import { Navegador, VENTANAS, type Pantalla } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('dev');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

const partida = (p: Pantalla): Promise<Partida | null> => p.guardado<Partida>('partida:dev');

test('la primera vez que se llega, la tienda abre, sale quien atiende y saluda; después ya está abierta', async () => {
  const p = await n.pagina({ ruta: '?dev', guardado: conPartida({ nodo: 'n2', completados: ['n1', 'n2'] }) });
  await alMapa(p);
  await p.tecla('ArrowUp', 100);
  await p.hasta('llega', async () => (await partida(p))?.nodo === 'items');
  expect(await p.seVe('.burbuja')).toBe(false);
  await p.tecla('Enter'); // todavía está abriendo
  expect(await p.seVe('.menu.local')).toBe(false);
  await p.avanzar(2200);
  expect(await p.seVe('.burbuja')).toBe(true);
  expect((await partida(p))?.visitados).toEqual(['items']);
  await p.tecla('Enter');
  await p.avanzar(500);
  expect(await p.seVe('.menu.local')).toBe(true);
  expect(p.errores).toEqual([]);
});

test('tras el Nivel 1 la escuela de manejo también es taller, y lo cuenta el mecánico', async () => {
  const p = await n.pagina({ ruta: '?dev', ventana: VENTANAS.pequena, guardado: conPartida({ nodo: 'n1' }) });
  await alMapa(p);
  await completarNivel1(p);
  await p.hasta('habla el mecánico', () => p.seVe('.recado'));
  expect(await p.texto('.recado')).toContain('taller');
  await p.avanzar(2000);
  await p.tecla('ArrowDown', 100);
  await p.hasta('llega al cruce', async () => (await partida(p))?.nodo === 'cruce');
  await p.tecla('ArrowRight', 100);
  await p.hasta('llega a la escuela', async () => (await partida(p))?.nodo === 'p0');
  await p.tecla('Enter');
  await p.avanzar(500);
  expect(await p.texto('.velo:not([hidden]) .menu')).toMatch(/Practicar.*Taller/);
  expect(p.errores).toEqual([]);
});
