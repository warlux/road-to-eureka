// Tiendas y taller (etapa 2, 3.3 a 3.6 y T12.1 a T12.4), y las cuentas del dinero (T13.1).
import { describe, expect, test } from 'vitest';
import { ayudasDePrueba } from '../src/juego/cochePrueba.ts';
import { TALLER, VENDEDOR, VENDEDORA } from '../src/juego/frases.ts';
import { leerPartida, escribirPartida } from '../src/juego/guardado.ts';
import { MUNDO, MUNDO_DEV, NIVELES } from '../src/juego/niveles.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { cocheDe, COCHES, MEJORAS, PRECIO_REPARAR, precioMejora, PUESTOS, puntosDeVelocidad, SIN_MEJORAS, vehiculoCon, type Coche } from '../src/nucleo/coches.ts';
import { EN_MALETERO, ITEMS, type Mercancia } from '../src/nucleo/items.ts';
import { anotarPieza, jugadorDe, partidaNueva, usarCoche, vehiculoDe, type Partida } from '../src/nucleo/partida.ts';
import {
  comprarCoche, comprarItem, entregarPieza, EN_VENTA, estaDestapado, existenciasDe, llegaMercancia, mejorar, MERCANCIAS, piezasQueFaltan, porQueNoCoche, porQueNoItem, precioDeMejorar, PRECIO_ITEM, reparar, tieneCoche, verMercancia,
} from '../src/nucleo/tiendas.ts';

const nueva = partidaNueva('cruce');
const con = (dinero: number, mas: Partial<Partida> = {}): Partida => ({ ...nueva, dinero, ...mas });
const coche = (id: string): Coche => cocheDe(id)!;
const TIENDA = 'items';

describe('tienda de items', () => {
  test('trae lo del plan, y nunca llaves', () => {
    expect(existenciasDe(nueva, TIENDA)).toEqual({ salto: 3, escudo: 2, sierra: 1, tnt: 2 });
    expect(PRECIO_ITEM).toMatchObject({ salto: 10_000, escudo: 20_000, sierra: 30_000, tnt: 30_000 });
    expect(MERCANCIAS.filter((m) => m.startsWith('llave'))).toEqual([]);
  });

  test('comprar cobra, quita uno del estante y lo pone en el maletero', () => {
    const p = comprarItem(con(25_000), TIENDA, 'escudo');
    expect(p).toMatchObject({ dinero: 5000, existencias: { items: { salto: 3, escudo: 1, sierra: 1, tnt: 2 } } });
    expect(p.bolsa.escudo).toBe(1);
    expect(jugadorDe(p).bolsa.escudo).toBe(1);
  });

  test('por qué no: se acabó, no cabe o no alcanza, en ese orden; y entonces no cambia nada', () => {
    const casos: readonly (readonly [Partida, Mercancia, string])[] = [
      [con(0, { existencias: { items: { salto: 0 } } }), 'salto', 'agotado'],
      [con(0), 'permiso', 'agotado'],
      [con(0, { bolsa: { ...nueva.bolsa, salto: 3 } }), 'salto', 'noCabe'],
      [con(9999), 'salto', 'noAlcanza'],
    ];
    for (const [p, item, por] of casos) {
      expect(porQueNoItem(p, TIENDA, item)).toBe(por);
      expect(comprarItem(p, TIENDA, item)).toBe(p);
    }
  });

  test('un permiso no ocupa maletero', () => {
    const p = comprarItem(con(50_000, { existencias: { items: { permiso: 1 } }, permisos: 4 }), TIENDA, 'permiso');
    expect(p).toMatchObject({ dinero: 0, permisos: 5, bolsa: nueva.bolsa });
  });

  test('comprando al azar, con cualquier coche, nunca falta dinero, ni sobra maletero, ni sale nada de la nada', () => {
    const serie = { azar: 11 };
    const entre = (n: number): number => Math.floor(siguienteAzar(serie) * n);
    for (let vez = 0; vez < 300; vez++) {
      let p = con(entre(400_000), { existencias: { items: Object.fromEntries(MERCANCIAS.map((m) => [m, entre(6)])) } });
      for (const c of COCHES.slice(0, 1 + entre(COCHES.length))) p = usarCoche({ ...p, coches: { ...p.coches, [c.deFabrica.id]: { coraza: 0, mejoras: SIN_MEJORAS } } }, c.deFabrica.id);
      const antes = p;
      for (let i = 0; i < 30; i++) {
        const que = entre(8);
        p = que < 5 ? comprarItem(p, TIENDA, MERCANCIAS[que]!) : que === 5 ? reparar(p) : que === 6 ? mejorar(p, MEJORAS[entre(4)]!) : comprarCoche(p, EN_VENTA[entre(EN_VENTA.length)]!);
        if (entre(4) === 0) p = usarCoche(p, COCHES[entre(COCHES.length)]!.deFabrica.id);
        expect(p.dinero).toBeGreaterThanOrEqual(0);
        for (const item of EN_MALETERO) {
          expect(p.bolsa[item]).toBeLessThanOrEqual(vehiculoDe(p).maletero);
          for (const id of Object.keys(p.coches)) expect(p.coches[id]!.guarda?.[item] ?? 0, id).toBeLessThanOrEqual(vehiculoDe({ coche: id, coches: p.coches }).maletero);
        }
        expect(p.coches[p.coche]!.guarda).toBeUndefined();
        expect(piezasQueFaltan(p)).toBeGreaterThanOrEqual(0);
      }
      for (const m of MERCANCIAS) {
        const [quedan, habia] = [existenciasDe(p, TIENDA)[m] ?? 0, existenciasDe(antes, TIENDA)[m] ?? 0];
        const tiene = (q: Partida): number => (m === 'permiso' ? q.permisos : q.bolsa[m] + Object.values(q.coches).reduce((s, c) => s + (c.guarda?.[m] ?? 0), 0));
        expect(quedan).toBeGreaterThanOrEqual(0);
        expect(tiene(p) - tiene(antes)).toBe(habia - quedan);
      }
      expect(leerPartida(escribirPartida(p), MUNDO_DEV)).toEqual({ estado: 'valida', partida: p });
    }
  });
});

describe('mercancía nueva', () => {
  const tras = (nivel: string, antes: readonly string[], dinero = 50_000) => llegaMercancia(con(dinero, { completados: [...antes, nivel] }), MUNDO_DEV, nivel, antes);

  test('a una tienda a la que aún no se podía ir no llega nada, tampoco a la que se acaba de abrir', () => {
    for (const [nivel, antes] of [['n1', []], ['n2', ['n1']]] as const) {
      const r = tras(nivel, antes);
      expect(r.tienda).toBeNull();
      expect(r.partida.existencias).toEqual({});
    }
    expect(tras('n3', ['n1', 'n2']).tienda).toBe(TIENDA);
  });

  test('solo la primera vez que se completa un nivel, y fuera del modo de desarrollo no hay tiendas', () => {
    expect(llegaMercancia(con(0, { completados: ['n1', 'n2', 'n3'] }), MUNDO_DEV, 'n3', ['n1', 'n2', 'n3']).tienda).toBeNull();
    expect(llegaMercancia(con(0, { completados: ['n1'] }), MUNDO, 'n1', []).tienda).toBeNull();
  });

  test('la misma partida da siempre lo mismo; llegan 1 o 2, y quedan por ver hasta que se entra', () => {
    const cuenta: Record<string, number> = {};
    for (let dinero = 0; dinero < 4000; dinero++) {
      const r = tras('n3', ['n1', 'n2'], dinero);
      expect(tras('n3', ['n1', 'n2'], dinero)).toEqual(r);
      const nuevas = MERCANCIAS.map((m) => (existenciasDe(r.partida, TIENDA)[m] ?? 0) - (existenciasDe(nueva, TIENDA)[m] ?? 0));
      const suma = nuevas.reduce((a, b) => a + b, 0);
      expect(suma === 1 || suma === 2).toBe(true);
      MERCANCIAS.forEach((m, i) => (cuenta[m] = (cuenta[m] ?? 0) + nuevas[i]!));
    }
    // Lo más común, los saltos; un permiso, muy de vez en cuando.
    const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
    expect(cuenta.salto! / total).toBeCloseTo(0.39, 1);
    expect(cuenta.permiso! / total).toBeGreaterThan(0.02);
    expect(cuenta.permiso! / total).toBeLessThan(0.06);

    const { partida } = tras('n3', ['n1', 'n2']);
    expect(partida.novedades).toEqual([TIENDA]);
    const vista = verMercancia(partida, TIENDA);
    expect(vista.novedades).toEqual([]);
    expect(verMercancia(vista, TIENDA)).toBe(vista);
  });
});

describe('taller', () => {
  const abollado = (dinero: number, coraza = 0): Partida => con(dinero, { coche: 'todoterreno', coches: { ...nueva.coches, todoterreno: { coraza, mejoras: SIN_MEJORAS } } });

  test('reparar cuesta por pieza, y si no alcanza para todas, arregla las que puede', () => {
    expect(piezasQueFaltan(abollado(0))).toBe(2);
    expect(reparar(abollado(50_000))).toMatchObject({ dinero: 50_000 - 2 * PRECIO_REPARAR, coches: { todoterreno: { coraza: 2 } } });
    expect(reparar(abollado(PRECIO_REPARAR + 1))).toMatchObject({ dinero: 1, coches: { todoterreno: { coraza: 1 } } });
    const sinDinero = abollado(PRECIO_REPARAR - 1);
    expect(reparar(sinDinero)).toBe(sinDinero);
    const entero = abollado(50_000, 2);
    expect(reparar(entero)).toBe(entero);
  });

  test('cada mejora sube lo suyo y cuesta más que la anterior, hasta donde admite el coche', () => {
    let p = abollado(10_000_000, 1);
    for (const m of MEJORAS) {
      const { admite } = coche('todoterreno');
      for (let i = 0; i < admite[m]; i++) {
        const [antes, precio] = [p, precioDeMejorar(p, m)!];
        expect(precio).toBe(precioMejora(coche('todoterreno'), { ...SIN_MEJORAS, [m]: i }, m));
        p = mejorar(p, m);
        expect(p.dinero).toBe(antes.dinero - precio);
      }
      expect(precioDeMejorar(p, m)).toBeNull();
      expect(mejorar(p, m)).toBe(p);
    }
    expect(vehiculoDe(p)).toMatchObject({ energiaMax: 5, corazaMax: 4, maletero: 4 });
    // Las dos placas nuevas vienen puestas; la que ya faltaba sigue faltando.
    expect(p.coches.todoterreno!.coraza).toBe(3);
    const pobre = abollado(49_999);
    expect(mejorar(pobre, 'energia')).toBe(pobre);
  });

  test('mejorar o reparar un coche no toca lo que guardan los demás', () => {
    const coches = { inicial: { coraza: 0, mejoras: SIN_MEJORAS, guarda: { salto: 2 } }, familiar: { coraza: 0, mejoras: SIN_MEJORAS } };
    const p = reparar(mejorar(con(100_000, { coche: 'familiar', coches, bolsa: { ...nueva.bolsa, salto: 4 } }), 'maletero'));
    expect(p.bolsa.salto).toBe(4);
    expect(p.coches).toMatchObject({ inicial: { guarda: { salto: 2 } }, familiar: { coraza: 1, mejoras: { maletero: 1 } } });
  });

  test('la velocidad se enseña en puntos enteros, y cada mejora suma uno', () => {
    expect(COCHES.map((c) => puntosDeVelocidad(c.deFabrica))).toEqual([20, 22, 20, 15, 24]);
    for (const c of COCHES) for (let n = 0; n < c.admite.velocidad; n++) {
      const con = (velocidad: number): number => puntosDeVelocidad(vehiculoCon(c, { ...SIN_MEJORAS, velocidad }));
      expect(con(n + 1) - con(n), c.nombre).toBe(1);
    }
  });
});

describe('tienda de coches', () => {
  test('se compra, se paga y espera en el taller: el que se lleva no cambia hasta que se elige', () => {
    const p = comprarCoche(con(150_000), coche('utilitario'));
    expect(p).toMatchObject({ dinero: 50_000, coche: 'inicial', coches: { inicial: {}, utilitario: { coraza: 1 } } });
    expect(usarCoche(p, 'utilitario')).toMatchObject({ dinero: 50_000, coche: 'utilitario', coches: { inicial: {}, utilitario: { coraza: 1 } } });
    expect(porQueNoCoche(p, coche('utilitario'))).toBe('yaEsTuyo');
    expect(comprarCoche(p, coche('utilitario'))).toBe(p);
    expect(porQueNoCoche(p, coche('familiar'))).toBe('noAlcanza');
  });

  test('sin entregar la pieza no se puede comprar, aunque sobre dinero', () => {
    const rico = con(9_000_000);
    expect(porQueNoCoche(rico, coche('llamas'))).toBe('faltaPieza');
    expect(comprarCoche(rico, coche('llamas'))).toBe(rico);
    expect(entregarPieza(rico, coche('llamas'))).toBe(rico);
    // Con ella en la mano sigue tapado: hay que entregarla.
    const conPieza = anotarPieza(rico, coche('llamas').pieza!);
    expect(porQueNoCoche(conPieza, coche('llamas'))).toBe('tapado');
    expect(comprarCoche(conPieza, coche('llamas'))).toBe(conPieza);
    const destapado = entregarPieza(conPieza, coche('llamas'));
    expect(destapado).toEqual({ ...conPieza, destapados: ['llamas'] });
    expect(entregarPieza(destapado, coche('llamas'))).toBe(destapado);
    expect(tieneCoche(comprarCoche(destapado, coche('llamas')), 'llamas')).toBe(true);
    // Los demás no llevan lona.
    for (const c of EN_VENTA) expect(estaDestapado(nueva, c), c.nombre).toBe(c.pieza === null);
  });

  test('cada pieza está en un nivel que existe, y de cada coche se dice algo', () => {
    for (const c of EN_VENTA) {
      expect(VENDEDORA.presenta, c.nombre).toHaveProperty(c.deFabrica.id);
      if (c.pieza === null) continue;
      expect(NIVELES.get(c.pieza)!.pistas.filter((p) => p.item === 'pieza'), c.nombre).toHaveLength(1);
      expect(VENDEDORA.pista, c.nombre).toHaveProperty(c.deFabrica.id);
    }
    expect(EN_VENTA.every((c) => c.puesto > 1 && c.puesto <= PUESTOS)).toBe(true);
  });

  test('cada coche tiene su nombre, y ninguno se repite', () => {
    expect(COCHES.map((c) => c.nombre)).toEqual(['Carcacha', 'Pulga', 'Trotamundos', 'Mastodonte', 'Salamandra']);
  });

  test('cuesta siempre más que el anterior', () => {
    for (let i = 1; i < EN_VENTA.length; i++) expect(EN_VENTA[i]!.precio).toBeGreaterThan(EN_VENTA[i - 1]!.precio);
  });
});

describe('las cuentas', () => {
  const reparte = (id: string): number => NIVELES.get(id)!.pistas.reduce((s, { item }) => {
    const e = item && ITEMS[item].efecto;
    return s + (e && e.tipo === 'dinero' ? e.cantidad : 0);
  }, 0);
  const hasta = (...ids: string[]): number => ids.reduce((s, id) => s + reparte(id), 0);

  test('en cuanto se llega a la tienda de coches alcanza para alguno, por cualquiera de los dos caminos, y dejándose algo', () => {
    for (const camino of [['n1', 'n2', 'n3'], ['n1', 'n2', 'n4']]) expect(0.75 * hasta(...camino)).toBeGreaterThan(coche('todoterreno').precio);
  });

  test('tras el Nivel 4 alcanza para los tres cotidianos, pero no para todo: hay que elegir', () => {
    const todo = hasta('n1', 'n2', 'n3', 'n4');
    const cotidianos = ['utilitario', 'familiar', 'todoterreno'].reduce((s, id) => s + coche(id).precio, 0);
    expect(todo).toBeGreaterThan(cotidianos);
    const mejoras = EN_VENTA.filter((c) => c.pieza === null).reduce((s, c) => s + MEJORAS.reduce((t, m) => t + Array.from({ length: c.admite[m] }, (_, i) => precioMejora(c, { ...SIN_MEJORAS, [m]: i }, m)!).reduce((a, b) => a + b, 0), 0), 0);
    expect(todo).toBeLessThan(cotidianos + mejoras);
  });
});

test('para probar, el dinero y las piezas se piden en la dirección; nunca quitan nada', () => {
  expect(ayudasDePrueba('?dev')).toBeNull();
  expect(ayudasDePrueba('?dev&dinero=x')).toBeNull();
  const p = ayudasDePrueba('?dev&dinero=500000&piezas')!(con(100));
  expect(p).toMatchObject({ dinero: 500_000, piezas: ['llamas'] });
  expect(ayudasDePrueba('?dev&dinero=5')!(p)).toEqual(p);
});

test('quienes atienden hablan en frases enteras: cortas, sin dos puntos y sin nada vacío', () => {
  const textos = (v: unknown): string[] => (typeof v === 'string' ? [v] : Object.values(v as object).flatMap(textos));
  const masLargo = COCHES.map((c) => c.nombre).sort((a, b) => b.length - a.length)[0]!;
  for (const escrita of textos([VENDEDOR, VENDEDORA, TALLER])) {
    const frase = escrita.replace('{coche}', masLargo);
    expect(frase.length, frase).toBeLessThanOrEqual(72);
    expect(frase, frase).not.toContain(':');
    expect(frase, frase).toMatch(/[.?!]$/);
  }
});
