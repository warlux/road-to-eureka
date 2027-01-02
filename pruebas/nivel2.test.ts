// El Nivel 2: la llave está en lo más alto, y EUREKA, junto a la entrada, pero por el otro lado. Se recorre con el coche inicial y las reglas del
// juego, y cumple lo que pide su autor para cualquier nivel: zonas solo en los cruces, golpes que se ven venir y un recorrido perfecto.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { analizar } from '../src/nucleo/analisis.ts';
import { seGana } from '../src/nucleo/items.ts';
import { leerNivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS, OPUESTO, VECINO } from '../src/nucleo/pistas.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor, seguirRuta } from './conductor.ts';
import { original } from './niveles.ts';

const n = leerNivel(readFileSync('src/datos/niveles/n2.json', 'utf8'));
const en = (x: number, y: number): PistaNivel | undefined => n.pistas.find((p) => p.x === x && p.y === y);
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
/** Lo que haría quien se lo sabe de memoria: recogerlo todo sin perder nada. */
const SUBIR = '11,54 11,52 14,52 14,50 18,50 18,48 19,48 19,45 14,45 14,42 13,42 13,39 12,39 12,38 10,38 10,39 9,39 9,40 5,40 5,41 4,41 4,44 2,44 2,46 1,46 1,44 4,44 4,41 5,41 5,40 9,40 9,39 10,39 10,38 12,38 12,36 10,36 10,37 7,37 7,34 9,34 9,37 10,37 10,36 12,36 12,34';
const SIGUE = '12,32 12,31 14,31 14,29 11,29 11,27 10,27 10,23 9,23 9,17 11,17 11,16 13,16 13,20 6,20 6,21 4,21 4,19 2,19 2,16 1,16 1,14 2,14 2,13 5,13 5,12 11,12 11,10 8,10 8,9 5,9 5,6 7,6 7,5 14,5 14,3 13,3 13,2 11,2 11,0 15,0 15,1 18,1 18,3 20,3 20,6 18,6 18,9 19,9 19,14';
const ACABA = '19,14 21,14 21,15 22,15 22,17 19,17 19,18 18,18 18,21 21,21 21,22 22,22 22,24 20,24 20,26 18,26 18,28 20,28 20,30 22,30 22,34 20,34 20,39 22,39 22,41 21,41 21,43 22,43 22,46 21,46 21,49 22,49 22,54 15,54 15,52 16,52';

const conductor = (bolsa: Parameters<typeof jugadorInicial>[0] = {}, inicio = n.inicio): Conductor => new Conductor({ ...n, ...(inicio && { inicio }) }, jugadorInicial(bolsa));
const secretos = (c: Conductor): number => c.estado.secretos.length + c.estado.itemsSecretos.length;
const conLlave = (ruta: { x: number; y: number }[]) => [...ruta.slice(0, -1), { ...ruta.at(-1)!, usarLlave: true as const }, { x: 17, y: 52 }];
/** Rompe el puente de la vuelta yendo hacia el sur, y se queda debajo. */
const romper = (c: Conductor): void => {
  c.usarItem('sierra', 'S');
  c.hasta('S', () => c.tipos().includes('caidaPuente'), 100);
};

describe('como lo recuerda su autor', () => {
  test('es el doble que el Nivel 1, y crece hacia arriba', () => {
    expect(n.pistas.length).toBeGreaterThan(2 * original('n1').pistas.length);
    expect(n.alto).toBeGreaterThan(2 * n.ancho);
  });

  test('tiene puentes, de los dos sentidos, y ni jefes, ni ladrones, ni permisos', () => {
    const tableros = n.pistas.flatMap((p) => p.tablero ?? []);
    expect(tableros.length).toBeGreaterThanOrEqual(4);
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
    expect(eureka.bloque).toBe(en(12, 52)!.bloque);
    const c = conductor({ llaveN: 1 });
    seguirRuta(c, tramo('11,54 11,52 14,52'), false);
    c.mover('E', 120);
    expect(c.casilla).toEqual([14, 52]);
  });
});

describe('como tiene que ser un nivel', () => {
  /** Los pasos de una casilla a otra de distinta zona. */
  const cambios = n.pistas.flatMap((p) => p.brazos.flatMap((lado) => {
    const q = en(p.x + VECINO[lado][0], p.y + VECINO[lado][1]);
    return q && q.brazos.includes(OPUESTO[lado]) && q.bloque !== p.bloque ? [{ de: p, a: q }] : [];
  }));

  test('solo se cambia de zona en un cruce; volando, al caer', () => {
    const cruce = (p: PistaNivel): boolean => p.brazos.length > 2 && p.tipo !== 'puente';
    const sueltos = cambios.filter(({ de, a }) => !cruce(de) && !cruce(a) && de.tipo !== 'abismo' && a.tipo !== 'abismo');
    // Lo que hay bajo el puente que se rompe es un secreto: no se enseña con él.
    expect(sueltos.map(({ de, a }) => [de.x, de.y, a.x, a.y])).toEqual([[19, 14, 20, 14], [20, 14, 19, 14]]);
  });

  test('lo que golpea o pincha se ve venir: nunca está nada más entrar en una zona', () => {
    const malos = ['bomba', 'muro', 'muroGrande', 'clavos'];
    expect(cambios.filter(({ de, a }) => malos.includes(a.item ?? '') && !de.flechas.includes(LADOS.find((l) => de.x + VECINO[l][0] === a.x && de.y + VECINO[l][1] === a.y)!)).map(({ a }) => [a.x, a.y])).toEqual([]);
  });

  test('el editor no avisa de nada: se llega a todo, y no se puede quedar encerrado en ningún sitio', () => {
    const { avisos, parcial, ruta } = analizar(n);
    expect(parcial).toBe(false);
    expect(ruta).toBeDefined();
    expect(avisos).toEqual([]);
  });

  test('quien se lo sabe lo recoge todo y lo completa con el coche inicial, sin un golpe ni un pinchazo', () => {
    const c = conductor();
    seguirRuta(c, [...tramo(SUBIR), ...tramo(SIGUE)], false);
    expect(c.estado.jugador.bolsa).toMatchObject({ llaveN: 1, sierra: 1, salto: 0 });
    romper(c);
    seguirRuta(c, conLlave(tramo(ACABA)));
    expect(c.estado.fin).toBe('nivelCompleto');
    expect(c.estado.jugador).toMatchObject({ energia: 3, vidas: 3, dinero: 150_000, bolsa: { llanta: 4 } });
    expect(secretos(c)).toBe(3);
    for (const malo of ['golpe', 'pinchazo', 'muerte']) expect(c.tipos()).not.toContain(malo);
    // Solo queda sin tocar lo que no le hizo falta.
    const dejado = n.pistas.filter((p, i) => p.item && seGana(p.item) && c.estado.itemsGastados[i] === undefined);
    expect(dejado.map((p) => p.item).sort()).toEqual(['llanta', 'reparacion', 'reparacion']);
  });
});

describe('el puente viejo de la vuelta', () => {
  const ANTES = { x: 19, y: 11 };

  test('con la sierra se rompe, y debajo están el secreto y el diamante; luego se sigue hacia EUREKA', () => {
    const c = conductor({ sierra: 1 }, ANTES);
    seguirRuta(c, tramo('19,11 19,14'), false);
    romper(c);
    seguirRuta(c, tramo('19,14 21,14 21,15 22,15 22,17 19,17 19,18 18,18'), false);
    expect(c.estado.jugador.dinero).toBe(100_000);
    expect(secretos(c)).toBe(1);
  });

  test('sin ella se pasa de largo', () => {
    const c = conductor({}, ANTES);
    seguirRuta(c, tramo('19,11 19,18 18,18'), false);
    expect(secretos(c)).toBe(0);
    expect(c.tipos()).not.toContain('caidaPuente');
  });
});

describe('un solo salto, y dos rampas que lo piden', () => {
  test('la de abajo lleva a un secreto con una moneda', () => {
    const c = conductor({ salto: 1 }, { x: 12, y: 36 });
    seguirRuta(c, [...tramo('12,36 12,34'), ...tramo('12,32 12,31 14,31 14,29 13,29')], false);
    expect(secretos(c)).toBe(1);
    expect(c.estado.jugador).toMatchObject({ dinero: 10_000, bolsa: { salto: 0 } });
  });

  test('la de arriba, derecho a la llave', () => {
    const c = conductor({ salto: 1 }, { x: 11, y: 11 });
    seguirRuta(c, [...tramo('11,11 11,9'), ...tramo('11,7 11,0 12,0')], false);
    expect(c.estado.jugador.bolsa).toMatchObject({ salto: 0, llaveN: 1 });
  });

  test('las dos se ven antes de decidir, y sin salto se puede dar la vuelta', () => {
    for (const [x, abajo, rampa] of [[12, 36, 34], [11, 10, 9]] as const) {
      expect(en(x, rampa)).toMatchObject({ tipo: 'rampa', bloque: en(x, abajo)!.bloque });
      expect(en(x, rampa - 1)).toMatchObject({ tipo: 'abismo', bloque: en(x, abajo)!.bloque });
    }
    const c = conductor({}, { x: 12, y: 37 });
    seguirRuta(c, tramo('12,37 12,35 12,36 11,36'), false);
    expect(c.tipos()).not.toContain('muerte');
  });
});
