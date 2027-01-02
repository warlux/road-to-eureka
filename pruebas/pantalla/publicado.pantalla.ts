// Lo que se sube a la web, tal cual: sin `?dev` ni ayudas para desarrollar.
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { VERSION } from '../../src/juego/version.ts';
import { alMapa, enPortada, entrar } from './juego.ts';
import { Navegador } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('publicado');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

/** Escrita por la versión 0.2.2, tal cual: antes de que hubiera coches. */
const DE_022 = '{"version":1,"nodo":"n1","vidas":2,"dinero":115000,"bolsa":{"salto":5,"escudo":1,"sierra":0,"tnt":2,"llanta":3,"llaveN":1,"llaveFantasma":1},"completados":["n1"],"secretos":{"n1":["item 9,24","pista 6,17"]}}';

test('de la portada a un nivel, con una partida nueva', async () => {
  const p = await n.pagina();
  await enPortada(p);
  expect(await p.texto('.firma')).toContain(VERSION);
  expect(await p.seVe('button:visible >> text=Editor')).toBe(false);
  await alMapa(p);
  await p.tecla('ArrowUp', 100);
  await p.avanzar(1500);
  await entrar(p);
  expect(await p.pagina.evaluate(() => '__juego' in window)).toBe(false);
  expect(p.errores).toEqual([]);
});

test('una partida de antes sigue donde estaba, y el Nivel 2 aún está por venir', async () => {
  const p = await n.pagina({ guardado: { partida: DE_022 } });
  await alMapa(p);
  expect(await p.texto('.lleva')).toMatch(/^2 115\.000/);
  await p.tecla('ArrowUp', 100);
  await p.avanzar(3000);
  expect(await p.texto('.donde')).toContain('Próximamente');
  await p.tecla('ArrowUp', 100);
  expect(await p.texto('.motivo')).toContain('Nivel 2');
  expect(p.errores).toEqual([]);
});
