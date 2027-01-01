// Catálogo de coches y mejoras (plan de la etapa 2, 3.3 y 3.4), y que todo nivel se pueda completar con cualquiera de ellos.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cocheDePrueba } from '../src/juego/cochePrueba.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { COCHE_INICIAL, cocheDe, COCHES, MEJORAS, precioMejora, PUESTOS, SIN_MEJORAS, TOPES, vehiculoCon, type Mejoras } from '../src/nucleo/coches.ts';
import { VELOCIDAD_CARRO, VELOCIDAD_JEFE } from '../src/nucleo/constantes.ts';
import { leerNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { velocidadCarro } from '../src/nucleo/sim/Simulacion.ts';
import { RESISTENCIAS, type Vehiculo } from '../src/nucleo/vehiculos.ts';
import { pelear } from './botJefe.ts';
import { Conductor, seguirRuta } from './conductor.ts';
import { sinJefes } from './niveles.ts';

const con = (mejoras: Partial<Mejoras>): Mejoras => ({ ...SIN_MEJORAS, ...mejoras });
const de = (id: string) => cocheDe(id)!;
/** Cada coche, como sale de la tienda y con todo lo que admite. */
const TODOS: readonly (readonly [string, Vehiculo])[] = COCHES.flatMap((c) => [
  [c.nombre, vehiculoCon(c, SIN_MEJORAS)] as const, [`${c.nombre} mejorado`, vehiculoCon(c, c.admite)] as const,
]);

describe('catálogo', () => {
  test('la tabla del plan', () => {
    const tabla = COCHES.map(({ deFabrica: f, precio, pieza, admite }) => [
      f.id, precio, pieza, f.energiaMax, f.corazaMax, f.llantas, Math.round((100 * f.velocidad) / VELOCIDAD_CARRO), f.maletero, MEJORAS.map((m) => admite[m]).join(' '), f.resistencias.join(),
    ]);
    expect(tabla).toEqual([
      ['inicial', 0, false, 3, 0, 4, 100, 3, '1 0 1 0', ''],
      ['utilitario', 100_000, false, 3, 1, 4, 110, 3, '1 1 1 0', ''],
      ['familiar', 160_000, false, 4, 1, 4, 100, 4, '1 1 0 1', ''],
      ['todoterreno', 250_000, false, 4, 2, 6, 70, 4, '1 2 1 0', ''],
      ['llamas', 4_300_000, true, 5, 4, 4, 140, 3, '1 2 0 0', 'fuego'],
    ]);
  });

  test('cada uno en su puesto, sin repetir, y los de en medio quedan para más adelante', () => {
    const puestos = COCHES.map((c) => c.puesto);
    expect(puestos).toEqual([...new Set(puestos)].sort((a, b) => a - b));
    expect([puestos[0], puestos.at(-1)]).toEqual([1, PUESTOS]);
    expect(PUESTOS - COCHES.length).toBe(5);
    expect(new Set(COCHES.map((c) => c.deFabrica.id)).size).toBe(COCHES.length);
  });

  test('cada coche cuesta unas 1,6 veces el anterior', () => {
    for (const { nombre, puesto, precio } of COCHES.slice(1)) expect(precio / (100_000 * 1.6 ** (puesto - 2)), nombre).toBeCloseTo(1, 1);
  });

  test('ninguno pasa de los topes con todas sus mejoras, y el inicial no puede llevar coraza', () => {
    for (const [nombre, v] of TODOS) {
      expect(v.energiaMax, nombre).toBeLessThanOrEqual(TOPES.energia);
      expect(v.corazaMax, nombre).toBeLessThanOrEqual(TOPES.coraza);
      expect(v.velocidad, nombre).toBeLessThanOrEqual(TOPES.velocidad);
      expect(v.maletero, nombre).toBeGreaterThanOrEqual(3);
    }
    expect(vehiculoCon(COCHE_INICIAL, con({ coraza: 5 })).corazaMax).toBe(0);
  });
});

describe('mejoras', () => {
  test('cada una suma lo suyo, sin pasar de las que admite', () => {
    const v = vehiculoCon(de('todoterreno'), con({ energia: 1, coraza: 9, velocidad: 1, maletero: 3 }));
    expect(v).toEqual({ ...de('todoterreno').deFabrica, energiaMax: 5, corazaMax: 4, velocidad: expect.closeTo(VELOCIDAD_CARRO * 0.8) as number });
    expect(vehiculoCon(de('familiar'), con({ maletero: 1 })).maletero).toBe(5);
    for (const c of COCHES) expect(vehiculoCon(c, SIN_MEJORAS)).toEqual(c.deFabrica);
  });

  test('cuestan la quinta parte del coche; la segunda de la misma clase, el doble; y si no admite más, no tienen precio', () => {
    expect(precioMejora(COCHE_INICIAL, SIN_MEJORAS, 'energia')).toBe(20_000);
    expect(precioMejora(COCHE_INICIAL, SIN_MEJORAS, 'coraza')).toBeNull();
    expect(precioMejora(de('utilitario'), SIN_MEJORAS, 'coraza')).toBe(20_000);
    const caro = de('todoterreno');
    expect([0, 1, 2].map((coraza) => precioMejora(caro, con({ coraza }), 'coraza'))).toEqual([50_000, 100_000, null]);
    // Cada clase va por su cuenta.
    expect(precioMejora(caro, con({ coraza: 2 }), 'energia')).toBe(50_000);
    expect(precioMejora(de('llamas'), SIN_MEJORAS, 'energia')).toBe(860_000);
  });
});

describe('llantas', () => {
  const va = (vehiculo: Vehiculo, llanta: number): number => velocidadCarro({ jugador: jugadorInicial({ llanta }, vehiculo) });

  test('perderlas todas frena lo mismo, lleve las que lleve, y cada una, menos cuantas más sean', () => {
    for (const llantas of [4, 6]) {
      const v = { ...COCHE_INICIAL.deFabrica, llantas };
      for (let n = 0; n <= llantas; n++) expect(va(v, n) / v.velocidad, `${n} de ${llantas}`).toBeCloseTo(1 - (0.4 * (llantas - n)) / llantas);
    }
  });

  test('por pinchado que vaya, cualquier coche es más rápido que un jefe, y nunca más que con todas', () => {
    for (const [nombre, v] of TODOS) for (let n = 0; n <= v.llantas; n++) {
      expect(va(v, n), `${nombre} con ${n}`).toBeGreaterThan(1.1 * VELOCIDAD_JEFE);
      expect(va(v, n), `${nombre} con ${n}`).toBeLessThanOrEqual(v.velocidad);
    }
  });
});

describe('todos los niveles se completan con cualquiera', () => {
  const NIVELES = readdirSync('src/datos/niveles').filter((f) => f.endsWith('.json')).map((f) => leerNivel(readFileSync(`src/datos/niveles/${f}`, 'utf8').replaceAll('\r\n', '\n')));
  const sale = (vehiculo: Vehiculo, bolsa: Partial<Jugador['bolsa']> = {}): Jugador => jugadorInicial(bolsa, vehiculo);

  test.each(TODOS)('%s', (_, vehiculo) => {
    for (const nivel of NIVELES) {
      const { ruta } = analizar(nivel);
      const jefes = nivel.pistas.some((p) => p.item === 'jefe1');
      // Con jefe, la llave la suelta él: eso se juega aparte.
      for (const llanta of [vehiculo.llantas, 0]) {
        const c = new Conductor(sinJefes(nivel), sale(vehiculo, { llanta, llaveN: jefes ? 1 : 0 }));
        seguirRuta(c, ruta!);
        expect(c.estado.fin, `${nivel.id} con ${llanta} llantas`).toBe('nivelCompleto');
      }
      if (jefes) expect(pelear(new Conductor(nivel, sale(vehiculo), 7919)).gana, `${nivel.id}, con su jefe`).toBe(true);
    }
  });
});

describe('coche de prueba, desde la dirección', () => {
  test('uno del catálogo, de fábrica o con todas sus mejoras, y como recién reparado', () => {
    const entra = (d: string, bolsa: Partial<Jugador['bolsa']> = {}): Jugador => cocheDePrueba(d)!(jugadorInicial(bolsa));
    for (const c of COCHES) {
      expect(entra(`?coche=${c.deFabrica.id}`, { salto: 2 })).toEqual(jugadorInicial({ salto: 2 }, c.deFabrica));
      expect(entra(`?coche=${c.deFabrica.id}&mejorado`)).toEqual(jugadorInicial({}, vehiculoCon(c, c.admite)));
    }
    expect(entra('?coche=todoterreno', { llanta: 3 }).bolsa.llanta).toBe(5); // le sigue faltando una
  });

  test('lo que se pide a medida cambia lo del coche, y uno que no existe no es ninguno', () => {
    expect(cocheDePrueba('?coche=llamas&coraza=1&resiste=hielo')!(jugadorInicial())).toEqual(
      jugadorInicial({}, { ...de('llamas').deFabrica, corazaMax: 1, resistencias: [RESISTENCIAS[3]!] }),
    );
    expect(cocheDePrueba('?coche=nave')).toBeNull();
  });
});
