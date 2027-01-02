// Avisos de lo conseguido (plan, 5.9), sin DOM.
import { describe, expect, test } from 'vitest';
import { Avisos, avance, esMomento, ganancia, textoAviso } from '../src/juego/avisos.ts';
import { ITEMS, type ItemId } from '../src/nucleo/items.ts';

test('qué se anuncia y con qué texto', () => {
  const texto = (item: ItemId): string | null => {
    const cantidad = ganancia(item);
    return cantidad === null ? null : textoAviso({ item, cantidad });
  };
  const textos = Object.fromEntries((Object.keys(ITEMS) as ItemId[]).flatMap((i) => (texto(i) === null ? [] : [[i, texto(i)]])));

  expect(textos).toEqual({
    moneda: '+10.000',
    diamante: '+100.000',
    salto: 'Salto +1',
    escudo: 'Escudo +1',
    sierra: 'Sierra +1',
    tnt: 'TNT +1',
    llanta: 'Llanta +1',
    llaveN: 'Llave +1',
    llaveFantasma: 'Llave fantasma +1',
    permiso: 'Permiso de chatarrería +1',
    pieza: 'Pieza única',
    reparacion: 'Energía +2',
  });
});

test('momentos especiales: llave, diamante y solo la primera llave fantasma', () => {
  const especiales = (conocia: boolean) => (Object.keys(ITEMS) as ItemId[]).filter((i) => esMomento(i, conocia));

  expect(especiales(false)).toEqual(['diamante', 'llaveN', 'llaveFantasma', 'permiso', 'pieza']);
  expect(especiales(true)).toEqual(['diamante', 'llaveN', 'permiso', 'pieza']);
});

describe('avisos en pantalla', () => {
  const PASO = 1000 / 60;
  /** Deja pasar `ms`. Devuelve lo que ha llegado a su casilla. */
  const pasar = (avisos: Avisos, ms: number) => {
    const llegados = [];
    for (let t = 0; t < ms; t += PASO) llegados.push(...avisos.avanzar(PASO));
    return llegados;
  };

  test('uno solo sube, espera alrededor de un segundo y llega una vez', () => {
    const avisos = new Avisos();
    avisos.agregar('salto', 1);
    expect(pasar(avisos, 1000)).toEqual([]);
    expect(avisos.lista).toMatchObject([{ item: 'salto', fase: 'espera' }]);

    expect(pasar(avisos, 1000)).toMatchObject([{ item: 'salto', cantidad: 1 }]);
    expect(avisos.lista).toEqual([]);
  });

  test('diez monedas seguidas son un único aviso que suma', () => {
    const avisos = new Avisos();
    const llegados = [];
    for (let n = 0; n < 10; n++) {
      avisos.agregar('moneda', 10_000);
      expect(avisos.lista).toHaveLength(1);
      llegados.push(...pasar(avisos, (100 / 188) * 1000)); // una casilla a la velocidad normal
    }
    expect(llegados).toEqual([]);

    expect(pasar(avisos, 2000)).toMatchObject([{ item: 'moneda', cantidad: 100_000 }]);
  });

  test('uno distinto despide al anterior, y ninguno se pierde', () => {
    const avisos = new Avisos();
    avisos.agregar('moneda', 10_000);
    pasar(avisos, 300);
    avisos.agregar('llaveN', 1);
    expect(avisos.lista).toMatchObject([{ item: 'moneda', fase: 'vuela' }, { item: 'llaveN', fase: 'sube' }]);
    // La que ya vuela no se retoca: empieza otro aviso.
    avisos.agregar('moneda', 10_000);
    expect(avisos.lista).toHaveLength(3);

    expect(pasar(avisos, 3000).map((a) => `${a.item} ${a.cantidad}`).sort()).toEqual(['llaveN 1', 'moneda 10000', 'moneda 10000']);
  });

  test('en pausa no avanza', () => {
    const avisos = new Avisos();
    const aviso = avisos.agregar('salto', 1);
    avisos.avanzar(100);
    const antes = avance(aviso);
    for (let n = 0; n < 500; n++) expect(avisos.avanzar(0)).toEqual([]);

    expect(avance(aviso)).toBe(antes);
  });
});
