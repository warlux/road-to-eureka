// Los Niveles 2, 3 y 4 de relleno (etapa 2, T11.2), con el permiso y la pieza que esconden.
import { describe, expect, test } from 'vitest';
import { MUNDO, MUNDO_DEV, NIVELES } from '../src/juego/niveles.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { ITEMS } from '../src/nucleo/items.ts';
import type { Nivel } from '../src/nucleo/nivel.ts';
import { nodoDe, sePuedeEntrar } from '../src/nucleo/overworld.ts';
import { anotarHuella, anotarPieza, comoSeDejo, completar, jugadorDe, partidaNueva, quedaAlgo, sinSuPieza } from '../src/nucleo/partida.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor, seguirRuta } from './conductor.ts';

const de = (id: string): Nivel => NIVELES.get(id)!;
const camino = (texto: string) => texto.split(' ').map((c) => ({ x: Number(c.split(',')[0]), y: Number(c.split(',')[1]) }));
const nueva = partidaNueva('cruce');

test.each([['n1', 110_000], ['n2', 150_000], ['n3', 200_000], ['n4', 300_000]])('%s reparte lo que dice el plan, y se puede completar', (id, dinero) => {
  const suma = de(id).pistas.reduce((s, { item }) => {
    const efecto = item && ITEMS[item].efecto;
    return s + (efecto && efecto.tipo === 'dinero' ? efecto.cantidad : 0);
  }, 0);
  expect(suma).toBe(dinero);
  const { avisos, ruta } = analizar(de(id));
  expect(avisos.filter((a) => a.importancia === 'importante')).toEqual([]);
  expect(ruta).toBeDefined();
});

test('solo se juegan con el modo de desarrollo: en la web, el Nivel 2 sigue por venir', () => {
  const listos = ['n1', 'n2', 'n3'];
  expect(sePuedeEntrar(MUNDO_DEV, nodoDe(MUNDO_DEV, 'n2'), ['n1'])).toBe(true);
  expect(sePuedeEntrar(MUNDO, nodoDe(MUNDO, 'n2'), listos)).toBe(false);
  expect(nodoDe(MUNDO, 'n2')).toMatchObject({ proximamente: true });
  expect(JSON.stringify(MUNDO)).not.toContain('provisional');
});

describe('el permiso del Nivel 3', () => {
  const n = de('n3');
  test('se encuentra, y al completar el nivel es un permiso más; antes, no', () => {
    const c = new Conductor(n, jugadorInicial({}));
    // Por el túnel con llave hasta el fondo, y de vuelta por la salida de un solo sentido.
    const ruta = camino('1,5 2,5 3,5 4,5 5,5 6,5 7,5 8,5 9,5 9,6 9,7 10,7 11,7 11,6 11,5 12,5 13,5 14,5 15,5 15,6 15,7 15,8 14,8 13,8 13,9 13,8 12,8 11,8 11,7');
    seguirRuta(c, ruta.map((p) => (p.x === 12 && p.y === 5 ? { ...p, usarLlave: true as const } : p)), false);
    expect(c.estado.hallados.permiso).toBe(1);
    expect(c.estado.itemsSecretos).toHaveLength(1);
    const { estado } = c;
    const p = completar(anotarHuella(nueva, n, estado), n.id, estado.jugador, { permisos: estado.hallados.permiso! });
    expect(p.permisos).toBe(1);
    // Ya no está al volver.
    const i = n.pistas.findIndex((x) => x.item === 'permiso');
    expect(comoSeDejo(p, n).gastados[i]).toBe('usado');
  });
});

describe('la pieza del Nivel 4', () => {
  const n = de('n4');
  const pista = n.pistas.findIndex((p) => p.item === 'pieza');

  test('está debajo del puente: se rompe con la sierra, se cae, y se vuelve por un solo sentido', () => {
    const c = new Conductor(n, jugadorInicial({ sierra: 1 }));
    seguirRuta(c, camino('7,11 7,10 7,9 6,9 5,9 4,9'), false);
    c.hasta('O', () => c.estado.carro.x <= 462);
    c.usarItem('sierra', 'O');
    c.hasta('O', () => c.tipos().includes('caidaPuente'), 100);
    seguirRuta(c, camino('4,9 4,10 4,11 3,11 2,11 1,11 1,10 1,9 2,9'), false);
    expect(c.estado.hallados.pieza).toBe(1);
    expect(c.casilla).toEqual([2, 9]);
  });

  test('se guarda al encontrarla, una vez, y no vuelve a salir aunque el nivel no se completara', () => {
    expect(sinSuPieza(nueva, n)).toBeNull();
    const p = anotarPieza(nueva, 'n4');
    expect(p.piezas).toEqual(['llamas']);
    expect(anotarPieza(p, 'n4')).toBe(p);
    expect(anotarPieza(nueva, 'n3')).toBe(nueva);
    expect(sinSuPieza(p, de('n3'))).toBeNull();
    const c = new Conductor(n, jugadorDe(p), 1, sinSuPieza(p, n)!);
    expect(c.estado.itemsGastados).toEqual({ [pista]: 'usado' });
    expect(c.estado.jefes).toHaveLength(1);
  });

  test('si se completa sin ella, queda algo por lo que volver', () => {
    const c = new Conductor(n);
    const p = completar(anotarHuella(nueva, n, c.mundo.estado), n.id, c.estado.jugador);
    expect(quedaAlgo(p, n)).toBe(true);
    expect(comoSeDejo(p, n).gastados[pista]).toBeUndefined();
  });
});
