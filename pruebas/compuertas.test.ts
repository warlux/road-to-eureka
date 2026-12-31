// Compuertas (plan, 5.14): se cierran con el modo jefe y se abren al terminar.
import { describe, expect, test } from 'vitest';
import { analizar } from '../src/nucleo/analisis.ts';
import { firmaMapa, resumenMapa } from '../src/nucleo/mapa.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { queFrena } from '../src/juego/vision.ts';
import { Conductor } from './conductor.ts';
import { eureka, nivel, pista } from './niveles.ts';

/** Bloque 1, la arena de (2,0) a (5,0) y el bloque 3. Compuertas a la entrada y a la derecha; por abajo, una salida normal. */
const ARENA = (extra: Partial<PistaNivel> = {}): PistaNivel[] => [
  pista(0, 0, 'E'), pista(1, 0, 'EO'),
  pista(2, 0, 'EO', { bloque: '2', compuertas: ['O'] }), pista(3, 0, 'SEO', { bloque: '2' }), pista(4, 0, 'NEO', { bloque: '2' }), pista(4, -0 + 1, 'O', { bloque: '9' }),
  pista(5, 0, 'EO', { bloque: '2', compuertas: ['E'], ...extra }), pista(6, 0, 'EO', { bloque: '3' }), pista(7, 0, 'O', { bloque: '3' }),
  pista(3, 1, 'N', { bloque: '4' }),
].map((p) => (p.x === 4 && p.y === 0 ? { ...p, brazos: ['E', 'O'], item: 'jefe1' as const } : p));
const conductor = (bolsa: Partial<Jugador['bolsa']> = {}, extra: Partial<PistaNivel> = {}, resto: Partial<Jugador> = {}): Conductor => {
  const c = new Conductor(nivel(ARENA(extra)), { ...jugadorInicial(bolsa), energia: 1e6, ...resto });
  return c;
};
const cerradas = (c: Conductor): string[] => c.estado.compuertas.map(({ pista: i, lado }) => `${c.nivel.pistas[i]!.x}${lado}`).sort();
const arena = (c: Conductor): Conductor => c.hastaPista('E', 2, 0);
const derrotar = (c: Conductor): void => {
  c.mundo.estado.jefes = [];
};

describe('compuertas', () => {
  test('abiertas hasta que empieza el modo; la de entrada espera a que el carro pase del todo', () => {
    const c = conductor();
    c.hastaPista('E', 1, 0).mover('', 100);
    expect(cerradas(c)).toEqual([]);
    arena(c);
    while (!cerradas(c).includes('2O')) {
      expect(c.local(2, 0).x).toBeLessThan(6);
      c.paso({ dx: 1, mira: 'E' });
    }

    expect(cerradas(c)).toEqual(['2O', '5E']);
    expect(c.local(2, 0).x).toBeGreaterThanOrEqual(6 - 1e-6);
  });

  test('cerradas frenan por los dos lados, cuentan como tope y se ven en el mapa', () => {
    const c = conductor();
    arena(c).mover('E', 4);
    c.mundo.estado.jefes[0]!.contactoDesde = 1e9;
    c.mover('E', 200);
    expect(c.local(5, 0).x).toBeCloseTo(100 - 6 - 20);
    expect(c.estado.topes).toEqual(['E']);
    expect(queFrena(c.laberinto, c.estado, 'E')).toBe('compuerta');
    expect(resumenMapa(c.laberinto, c.estado).compuertas).toEqual([{ x: 2, y: 0, lado: 'O', cerrada: true }, { x: 5, y: 0, lado: 'E', cerrada: true }]);
    Object.assign(c.estado.carro, { x: 600, y: 40 });
    c.mover('O', 3);

    expect(c.estado.carro.x).toBeCloseTo(600);
  });

  test.each([['por una compuerta', { x: 0, y: 0 }, 'E'], ['por una salida normal', { x: 3, y: 1 }, 'N']] as const)('el minimapa se rehace con cada cambio que enseña, entrando %s', (_, inicio, lado) => {
    const c = new Conductor(nivel(ARENA(), { inicio }), { ...jugadorInicial(), energia: 1e6 });
    /** Lo que había con cada firma. */
    const vistos = new Map<string, string>();
    const mirar = (): void => {
      const [firma, mapa] = [firmaMapa(c.estado), JSON.stringify(resumenMapa(c.laberinto, c.estado))];
      expect(vistos.get(firma) ?? mapa).toBe(mapa);
      vistos.set(firma, mapa);
    };
    while (cerradas(c).length < 2) {
      c.mover(lado, 1);
      mirar();
    }
    derrotar(c);
    c.paso();
    expect(cerradas(c)).toEqual([]);
    mirar();
  });

  test('se abren al derrotar al jefe, y no vuelven a cerrarse', () => {
    const c = conductor();
    arena(c).mover('E', 20);
    derrotar(c);
    c.paso();
    expect(cerradas(c)).toEqual([]);
    expect(c.tipos().filter((t) => t === 'compuertasAbiertas')).toHaveLength(1);
    c.mover('O', 60).hastaPista('E', 7, 0);

    expect(cerradas(c)).toEqual([]);
  });

  test('por la que se entró también se vuelve: su puerta se abre con ella, y ya no se cierra al entrar otra vez', () => {
    const c = conductor();
    arena(c).mover('E', 20);
    expect(c.estado.puerta).toMatchObject({ lado: 'O' });
    derrotar(c);
    c.paso();
    expect(c.estado.puerta).toBeNull();
    c.hastaPista('O', 1, 0);
    const antes = c.eventos.length;
    arena(c).mover('E', 10);

    expect(c.estado.puerta).toBeNull();
    expect(c.eventos.slice(antes)).toEqual([]);
    c.hastaPista('O', 1, 0);
  });

  test('una sala sin otra salida no es un callejón: vencido el jefe, se vuelve con su llave', () => {
    const conSala = (compuertas: PistaNivel['compuertas']): PistaNivel[] => [
      pista(0, 1, 'E'), pista(1, 1, 'NEO'),
      pista(1, 0, 'SE', { bloque: '2', ...(compuertas && { compuertas }) }), pista(2, 0, 'O', { bloque: '2', item: 'jefe1' }),
      ...eureka(2, 1),
    ];
    const problemas = (pistas: PistaNivel[]) => analizar(nivel(pistas, { inicio: { x: 0, y: 1 } })).avisos.flatMap((a) => (a.importancia === 'importante' ? [a.codigo] : []));
    expect(problemas(conSala(undefined))).toContain('faltaLlave');

    expect(problemas(conSala(['S']))).toEqual([]);
  });

  test('por una salida normal se puede huir: el jefe se duerme y todas se abren', () => {
    const c = conductor();
    arena(c).hasta('E', () => c.local(3, 0).x >= 38);
    c.hastaPista('S', 3, 1);

    expect(c.estado.jefes[0]!.modo).toBe('dormido');
    expect(cerradas(c)).toEqual([]);
  });

  test('al morir se abren: se puede volver a entrar', () => {
    const c = conductor({ tnt: 1 }, {}, { energia: 1 });
    arena(c).mover('E', 10);
    c.usarItem('tnt');
    c.hasta('', () => c.estado.reapareceEn !== null).hasta('', () => c.estado.reapareceEn === null);
    expect(cerradas(c)).toEqual([]);
    arena(c).mover('E', 4);

    expect(cerradas(c)).toEqual(['2O', '5E']);
  });

  test('una rampa no lanza por encima de una compuerta cerrada, y un salto en ella se queda delante; abierta, lanza', () => {
    const c = conductor({ salto: 2 }, { tipo: 'rampa', rampa: 'E' });
    arena(c).mover('E', 4);
    c.mundo.estado.jefes[0]!.contactoDesde = 1e9;
    c.hastaPista('E', 5, 0).hasta('E', () => c.local(5, 0).x >= 35);
    c.usarItem('salto', 'E');
    expect(c.estado.vuelo).toMatchObject({ tipo: 'salto', duracion: 45 });
    c.aterrizar();
    expect(c.local(5, 0).x).toBeCloseTo(100 - 6 - 20);
    c.mover('E', 60);
    // Ya pegado a ella, en el sitio.
    c.usarItem('salto', 'E');
    c.aterrizar();
    expect(c.local(5, 0).x).toBeCloseTo(100 - 6 - 20);
    expect(c.casilla).toEqual([5, 0]);
    expect(c.eventos.filter((e) => e.tipo === 'despegue')).toEqual([{ tipo: 'despegue', vuelo: 'salto' }, { tipo: 'despegue', vuelo: 'salto' }]);
    expect(c.estado.jugador.bolsa.salto).toBe(0);
    derrotar(c);
    c.mover('E', 5);

    expect(c.eventos.at(-1)).toEqual({ tipo: 'despegue', vuelo: 'rampa' });
  });

  test('el analizador las da por cruzables, y avisa, como leve, si están en un bloque sin jefe', () => {
    const sinPareja = (pistas: PistaNivel[]) => analizar(nivel(pistas)).avisos.filter((a) => a.codigo === 'compuertaSinJefe');
    expect(sinPareja(ARENA())).toEqual([]);
    expect(analizar(nivel(ARENA())).alcanzables).toContainEqual({ x: 7, y: 0 });

    expect(sinPareja([pista(0, 0, 'E', { compuertas: ['E'] }), pista(1, 0, 'O')])).toMatchObject([{ importancia: 'leve', casillas: [{ x: 0, y: 0 }] }]);
  });
});
