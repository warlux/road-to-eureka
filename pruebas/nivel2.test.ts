// El Nivel 2: la llave está en lo más alto, y EUREKA, junto a la entrada, pero por el otro lado. Se recorre con el coche inicial y las reglas del juego.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { analizar } from '../src/nucleo/analisis.ts';
import { leerNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor, seguirRuta } from './conductor.ts';
import { original } from './niveles.ts';

const n = leerNivel(readFileSync('src/datos/niveles/n2.json', 'utf8'));
const items = (cual: string) => n.pistas.filter((p) => p.item === cual);

/** De esquina a esquina, todas las casillas. */
function tramo(esquinas: string): { x: number; y: number }[] {
  const puntos = esquinas.split(' ').map((c) => c.split(',').map(Number) as [number, number]);
  const casillas = [{ x: puntos[0]![0], y: puntos[0]![1] }];
  for (const [x, y] of puntos.slice(1)) {
    for (let { x: a, y: b } = casillas.at(-1)!; a !== x || b !== y;) {
      a += Math.sign(x - a);
      b += Math.sign(y - b);
      casillas.push({ x: a, y: b });
    }
  }
  return casillas;
}
/** Un camino sin un solo golpe, para quien ya se lo sabe: solo se pinchan dos llantas. */
const SUBIR = '11,75 11,73 14,73 14,71 18,71 18,69 19,69 19,66 14,66 14,63 13,63 13,59 12,59 12,57 14,57 14,56 18,56 18,53 17,53 17,48 11,48 11,47 10,47 10,44 9,44 9,38 11,38 11,37 13,37 13,41 6,41 6,42 4,42 4,40 2,40 2,37 1,37 1,35 2,35 2,33 4,33 4,32 6,32 6,33 9,33 9,31 7,31 7,30 5,30 5,27 6,27 6,26 9,26 9,24 6,24 6,23 4,23 4,21 6,21 6,20 14,20 14,16 13,16 13,15 11,15 11,13 9,13 9,14 7,14 7,13 3,13 3,11 5,11 5,9 7,9 7,8 14,8 14,6 15,6 15,4 13,4 13,2 11,2 11,0';
const VOLVER = '11,0 16,0 16,2 18,2 18,4 20,4 20,6 22,6 22,10 20,10 20,12 19,12 19,14 21,14 21,16 22,16 22,19 21,19 21,21 19,21 19,30 21,30 21,32 22,32 22,37 21,37 21,40 19,40 19,42 20,42 20,44 16,44 16,60 20,60 20,62 22,62 22,68 20,68 20,75 15,75 15,73 16,73';

const conductor = (bolsa: Parameters<typeof jugadorInicial>[0] = {}, inicio = n.inicio): Conductor => new Conductor({ ...n, ...(inicio && { inicio }) }, jugadorInicial(bolsa));
const secretos = (c: Conductor): number => c.estado.secretos.length + c.estado.itemsSecretos.length;

describe('como lo recuerda su autor', () => {
  test('es más del doble que el Nivel 1, y crece hacia arriba', () => {
    expect(n.pistas.length).toBeGreaterThan(2 * original('n1').pistas.length);
    expect(n.alto).toBeGreaterThan(3 * n.ancho);
  });

  test('tiene puentes, de los dos sentidos, y ni jefes, ni ladrones, ni permisos', () => {
    const tableros = n.pistas.flatMap((p) => p.tablero ?? []);
    expect(tableros.length).toBeGreaterThanOrEqual(6);
    expect(new Set(tableros)).toEqual(new Set(['H', 'V']));
    for (const que of ['jefe1', 'robaObjetos', 'permiso', 'pieza', 'peaje', 'tnt']) expect(items(que), que).toEqual([]);
  });

  test('un diamante, cinco monedas, una sierra y tres secretos', () => {
    expect(['diamante', 'moneda', 'sierra', 'llaveN'].map((que) => items(que).length)).toEqual([1, 5, 1, 1]);
    expect(n.pistas.filter((p) => p.secreto).length + n.pistas.filter((p) => p.itemSecreto).length).toBe(3);
  });

  test('la llave está en lo más al norte; EUREKA, cerca de la entrada, pero sin llegar por ahí', () => {
    const [llave, eureka] = [items('llaveN')[0]!, items('tunelMeta')[0]!];
    expect(llave.y).toBe(Math.min(...n.pistas.map((p) => p.y)));
    expect(Math.abs(eureka.x - n.inicio!.x) + Math.abs(eureka.y - n.inicio!.y)).toBeLessThan(10);
    // Se ve nada más empezar: es de la misma zona que el primer pasillo.
    const zona = (x: number, y: number) => n.pistas.find((p) => p.x === x && p.y === y)!.bloque;
    expect(zona(eureka.x, eureka.y)).toBe(zona(12, 73));
    const c = conductor({ llaveN: 1 });
    seguirRuta(c, tramo('11,75 11,73 14,73'), false);
    c.mover('E', 120);
    expect(c.casilla).toEqual([14, 73]);
  });
});

test('el editor no avisa de nada: se llega a todo, y no se puede quedar encerrado en ningún sitio', () => {
  const { avisos, parcial, ruta } = analizar(n);
  expect(parcial).toBe(false);
  expect(ruta).toBeDefined();
  expect(avisos).toEqual([]);
});

test('se completa de principio a fin con el coche inicial, sin perder energía', () => {
  const c = conductor();
  seguirRuta(c, tramo(`${SUBIR} 12,0`), false);
  expect(c.estado.jugador.bolsa).toMatchObject({ llaveN: 1, sierra: 1 });
  seguirRuta(c, tramo(VOLVER).slice(1).map((p) => (p.x === 16 && p.y === 73 ? { ...p, usarLlave: true as const } : p)).concat({ x: 17, y: 73 }));
  expect(c.estado.fin).toBe('nivelCompleto');
  expect(c.estado.jugador).toMatchObject({ energia: 3, vidas: 3 });
});

describe('el puente viejo de la vuelta', () => {
  const ANTES = { x: 19, y: 22 };

  test('con la sierra se rompe, y debajo están el secreto y el diamante; luego se sigue hacia EUREKA', () => {
    const c = conductor({ sierra: 1 }, ANTES);
    seguirRuta(c, tramo('19,22 19,25'), false);
    c.usarItem('sierra', 'S');
    c.hasta('S', () => c.tipos().includes('caidaPuente'), 100);
    seguirRuta(c, tramo('19,25 21,25 21,26 22,26 22,28 19,28 19,31'), false);
    expect(c.estado.jugador.dinero).toBe(100_000);
    expect(secretos(c)).toBe(1);
  });

  test('sin ella se pasa de largo', () => {
    const c = conductor({}, ANTES);
    seguirRuta(c, tramo('19,22 19,31'), false);
    expect(secretos(c)).toBe(0);
    expect(c.tipos()).not.toContain('caidaPuente');
  });
});

describe('un solo salto, y dos rampas que lo piden', () => {
  test('la de abajo lleva a un secreto con una moneda', () => {
    const c = conductor({ salto: 1 }, { x: 12, y: 57 });
    seguirRuta(c, [...tramo('12,57 12,55'), ...tramo('12,53 12,52 14,52 14,46 10,46 10,45')], false);
    expect(secretos(c)).toBe(1);
    expect(c.estado.jugador).toMatchObject({ dinero: 10_000, bolsa: { salto: 0 } });
  });

  test('la de arriba, derecho a la llave', () => {
    const c = conductor({ salto: 1 }, { x: 11, y: 13 });
    seguirRuta(c, [...tramo('11,13 11,12'), ...tramo('11,10 11,0 12,0')], false);
    expect(c.estado.jugador.bolsa).toMatchObject({ salto: 0, llaveN: 1 });
  });

  test('sin él, las dos acaban en el abismo', () => {
    for (const inicio of [{ x: 12, y: 57 }, { x: 11, y: 13 }]) {
      const c = conductor({}, inicio);
      c.hasta('N', () => c.tipos().includes('muerte'), 400);
    }
  });
});

test('la trampa: cuesta una vida, pero la moneda no se pierde', () => {
  const c = conductor({}, { x: 5, y: 30 });
  seguirRuta(c, tramo('5,30 5,29 3,29 3,28 2,28'), false);
  expect(c.estado.puerta).not.toBeNull(); // no deja volver
  c.hasta('O', () => c.tipos().includes('muerte'), 400);
  expect(c.estado.jugador.dinero).toBe(10_000);
});
