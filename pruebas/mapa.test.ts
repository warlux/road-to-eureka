// Minimapa (plan, 5.8): qué se conoce del nivel y cómo se encuadra.
import { describe, expect, test } from 'vitest';
import { analizar } from '../src/nucleo/analisis.ts';
import {
  casillaMapaAbierto,
  limites,
  MAPA_PX,
  resumenMapa,
  ventanaMapa,
  type Limites,
} from '../src/nucleo/mapa.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor, seguirRuta } from './conductor.ts';
import { eureka, nivel, original, pista, tunel } from './niveles.ts';

const resumen = (c: Conductor) => resumenMapa(c.laberinto, c.estado);

describe('resumen', () => {
  test('en n1, siguiendo la ruta sin rampas, lo visible crece como en el prototipo', () => {
    const n1 = original('n1');
    const ruta = analizar({ ...n1, pistas: n1.pistas.filter((p) => p.tipo !== 'rampa') }).ruta!;
    const c = new Conductor(n1);
    const visibles = [resumen(c).casillas.length];
    const { paso } = c;
    c.paso = (cambios) => {
      const eventos = paso.call(c, cambios);
      const n = resumen(c).casillas.length;
      if (n !== visibles.at(-1)) visibles.push(n);
      return eventos;
    };
    seguirRuta(c, ruta);

    expect(visibles).toEqual([4, 6, 10, 18, 24, 34, 40, 47, 49]); // en el prototipo eran 51: las dos de detrás de la meta ya no se enseñan
  });

  test('enseña el inicio desde el principio, y también al alejarse', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'O', { bloque: '2' })]));
    expect(resumen(c).inicio).toEqual({ x: 0, y: 0 });
    c.hastaPista('E', 1, 0);

    expect(resumen(c).inicio).toEqual({ x: 0, y: 0 });
  });

  test('el extremo de salida de una rampa no es una salida por explorar', () => {
    // En n1, bajo el inicio está la rampa suelta (5,38), que apunta hacia él.
    const { salidas } = resumen(new Conductor(original('n1')));

    expect(salidas).toEqual([{ x: 4, y: 36, lado: 'N' }, { x: 6, y: 36, lado: 'N' }]);
  });

  test('salidas por explorar: brazos transitables hacia un bloque sin descubrir', () => {
    const pistas = [
      pista(1, 1, 'NSEO', { flechas: ['O'] }),
      pista(2, 1, 'O', { bloque: '2' }), // transitable
      pista(1, 0, 'N', { bloque: '3' }), // sin brazo de vuelta
      pista(0, 1, 'E', { bloque: '4' }), // la flecha impide salir por ahí
    ];
    const c = new Conductor(nivel(pistas, { inicio: { x: 1, y: 1 } }));
    expect(resumen(c).salidas).toEqual([{ x: 1, y: 1, lado: 'E' }]);
    c.hastaPista('E', 2, 1);

    expect(resumen(c).salidas).toEqual([]);
    expect(resumen(c).casillas.map((p) => [p.x, p.activo])).toEqual([[1, false], [2, true]]);
    expect(resumen(c).puerta).toEqual({ x: 2, y: 1, lado: 'O' });
  });

  test('cruzando una flecha no se enseña nada del bloque nuevo, ni su puerta', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2', flechas: ['O'] })]));
    c.hasta('E', () => c.estado.fase === 'entrando');

    expect(c.estado.puerta).not.toBeNull();
    expect(resumen(c)).toMatchObject({ casillas: [{ x: 0, activo: false }], puerta: null });
  });

  test('túneles: cerrados, abiertos y EUREKA', () => {
    const pistas = [tunel(0, 0, 'tunel'), tunel(1, 0), tunel(2, 0, 'tunelSalida'), ...eureka(3, 0), tunel(9, 0, 'tunelSalida')];
    const c = new Conductor(nivel(pistas), jugadorInicial({ llaveN: 1 }));
    c.usarItem('llaveN');

    expect(resumen(c).bocas).toEqual([
      { x: 0, y: 0, interior: 'E', meta: false, abierto: true },
      { x: 2, y: 0, interior: 'O', meta: false, abierto: true },
      { x: 3, y: 0, interior: 'E', meta: true, abierto: false },
      { x: 5, y: 0, interior: 'O', meta: true, abierto: false, ciega: true },
    ]);
    expect(resumen(c).casillas.map((p) => p.x)).toEqual([0, 1, 2, 3, 4, 9]);
  });

  test('el abismo en el que se cae sin descubrir su bloque no sale en el mapa', () => {
    const c = new Conductor({ ...original('n1'), inicio: { x: 7, y: 31 } });
    c.hasta('N', () => c.estado.huecosVistos.length > 0);

    expect(resumen(c).casillas.some((p) => p.tipo === 'abismo')).toBe(false);
  });
});

/** Nivel de `ancho` × `alto` cuya primera pista está en (3,2). */
const de = (ancho: number, alto: number): Limites => limites([{ x: 3, y: 2 }, { x: 3 + ancho - 1, y: 2 + alto - 1 }]);

describe('encuadre', () => {
  test('los límites son los de las pistas, no los de la rejilla', () => {
    expect(limites(original('n0').pistas)).toEqual({ x: 1, y: 2, ancho: 7, alto: 8 });
    expect(de(1, 1)).toEqual({ x: 3, y: 2, ancho: 1, alto: 1 });
  });

  test.each([
    [1, 1, 24],
    [7, 8, 22],
    [15, 15, 12],
  ])('%i×%i cabe entero y centrado, a %i px, y no se desplaza', (ancho, alto, px) => {
    const lim = de(ancho, alto);
    const [x1, y1, x2, y2] = [lim.x + 0.5, lim.y + 0.5, lim.x + ancho - 0.5, lim.y + alto - 0.5];
    const v = ventanaMapa(lim, x1, y1);

    expect(v.casilla).toBe(px);
    expect(v.lado * v.casilla).toBeCloseTo(MAPA_PX);
    // El mismo hueco a cada lado, y nunca negativo.
    expect(lim.x - v.x).toBeCloseTo(v.x + v.lado - (lim.x + ancho));
    expect(lim.y - v.y).toBeCloseTo(v.y + v.lado - (lim.y + alto));
    expect(Math.min(lim.x - v.x, lim.y - v.y)).toBeGreaterThanOrEqual(0);
    for (const [cx, cy] of [[x2, y1], [x1, y2], [x2, y2]] as const) {
      expect(ventanaMapa(lim, cx, cy)).toEqual(v);
    }
  });

  test('16×4 se desplaza a lo ancho y queda centrado a lo alto', () => {
    const lim = de(16, 4);

    expect(ventanaMapa(lim, 3.5, 2.5)).toEqual({ x: 3, y: 2 + 2 - 7.5, lado: 15, casilla: 12 });
    expect(ventanaMapa(lim, 18.5, 5.5)).toEqual({ x: 4, y: 2 + 2 - 7.5, lado: 15, casilla: 12 });
  });

  test('60×60 lleva el carro en el centro y se detiene en las cuatro esquinas', () => {
    const lim = de(60, 60);

    expect(ventanaMapa(lim, 33, 30)).toEqual({ x: 25.5, y: 22.5, lado: 15, casilla: 12 });
    for (const [cx, x] of [[3.5, 3], [62.5, 48]] as const) {
      for (const [cy, y] of [[2.5, 2], [61.5, 47]] as const) {
        expect(ventanaMapa(lim, cx, cy)).toEqual({ x, y, lado: 15, casilla: 12 });
      }
    }
  });

  test('sigue al carro que una rampa lanza fuera del nivel', () => {
    const lim = de(60, 60);
    expect(ventanaMapa(lim, 2, 30)).toEqual({ x: 1.9, y: 22.5, lado: 15, casilla: 12 });
    expect(ventanaMapa(lim, 64, 30).x + 15).toBeCloseTo(64.1);
  });

  test('el mapa abierto enseña el nivel entero con 1 casilla de margen y casillas de 32 px como mucho', () => {
    expect(casillaMapaAbierto(de(1, 1), 1024, 576)).toBe(32);
    expect(casillaMapaAbierto(de(7, 8), 1024, 576)).toBe(32);
    expect(casillaMapaAbierto(de(21, 40), 1024, 576)).toBe(13); // 576 / 42
    expect(casillaMapaAbierto(de(60, 60), 680, 712)).toBe(10); // 680 / 62
    expect(casillaMapaAbierto(de(60, 60), 30, 30)).toBe(1);
  });
});
