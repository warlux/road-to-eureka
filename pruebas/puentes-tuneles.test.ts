import { describe, expect, test } from 'vitest';
import { indexar, trasLaMeta, type Nivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { cajaSierra, sierraActiva } from '../src/nucleo/sim/recoger.ts';
import { Conductor, Girado, murosMoviles } from './conductor.ts';
import { eureka, nivel, original, pista, traspuesto, tunel } from './niveles.ts';

const V = 188 / 60;

const conductor = (pistas: PistaNivel[], bolsa: Partial<Jugador['bolsa']> = {}, extra: Partial<Nivel> = {}) =>
  new Conductor(nivel(pistas, extra), jugadorInicial(bolsa));

// ---------------------------------------------------------------------------
// Puentes
// ---------------------------------------------------------------------------

/**
 * Puente en (1,1) con el inicio al oeste. Al salir por el este, una curva lleva por arriba hasta su
 * lado norte: se cruza por los dos ejes sin cambiar de bloque.
 */
const LAZO = (tablero: 'H' | 'V', bloque = '1'): PistaNivel[] => [
  pista(0, 1, 'E'),
  pista(1, 1, 'NSEO', { tipo: 'puente', tablero, bloque }),
  pista(2, 1, 'NO'),
  pista(2, 0, 'SO'),
  pista(1, 0, 'SE'),
  pista(1, 2, 'N'),
];
const PUENTE = 1;
const OESTE = { inicio: { x: 0, y: 1 } };

/** Entra al puente por el oeste, o por el norte dando la vuelta. */
const porOeste = (tablero: 'H' | 'V', bolsa: Partial<Jugador['bolsa']> = {}) =>
  conductor(LAZO(tablero), bolsa, OESTE).hastaPista('E', 1, 1);
const porNorte = (tablero: 'H' | 'V', bolsa: Partial<Jugador['bolsa']> = {}) =>
  conductor(LAZO(tablero), bolsa, { inicio: { x: 1, y: 0 } }).hastaPista('S', 1, 1);

describe('puente entero', () => {
  test('L7: se cruza por los dos ejes en la misma visita', () => {
    const c = conductor(LAZO('H'), {}, OESTE).hastaPista('E', 1, 1);
    expect(c.estado.ejePuente).toBe('H');
    c.hastaPista('E', 2, 1);
    expect(c.estado.ejePuente).toBeNull();
    c.hastaPista('NE', 2, 0).hastaPista('ON', 1, 0).hastaPista('SO', 1, 1);
    expect(c.estado.ejePuente).toBe('V');
    c.hastaPista('S', 1, 2);

    expect(c.eventos).toEqual([]);
  });

  test('las barandas impiden salir por el otro eje, por arriba y por abajo', () => {
    for (const tablero of ['H', 'V'] as const) {
      const h = porOeste(tablero).hasta('E', (c) => c.local(1, 1).x >= 38);
      h.mover('N', 20);
      expect(h.local(1, 1).y).toBe(30);
      h.mover('S', 20);
      expect(h.local(1, 1).y).toBe(50);

      const v = porNorte(tablero).hasta('S', (c) => c.local(1, 1).y >= 38);
      v.mover('E', 20);
      expect(v.local(1, 1).x).toBe(50);
      v.mover('O', 20);
      expect(v.local(1, 1).x).toBe(30);
    }
  });

  test('un salto al puente fija el eje por el que vuela', () => {
    const c = conductor(LAZO('H'), { salto: 1 }, { inicio: { x: 1, y: 0 } });
    c.usar('S');
    c.aterrizar();

    expect(c.casilla).toEqual([1, 1]);
    expect(c.estado.ejePuente).toBe('V');
  });
});

describe('romper el puente', () => {
  test('por el tablero con la sierra: cae al centro con el eje inferior y la sierra se apaga', () => {
    const c = porOeste('H', { sierra: 1 });
    c.usarItem('sierra');
    c.hasta('E', () => c.estado.puentesRotos.length > 0);

    expect(c.estado.puentesRotos).toEqual([PUENTE]);
    expect(c.local(1, 1)).toEqual({ x: 40, y: 40 });
    expect(c.estado.ejePuente).toBe('V');
    expect(sierraActiva(c.estado)).toBe(false);
    expect(c.estado.jugador.bolsa.sierra).toBe(0);
    expect(c.tipos()).toEqual(['itemUsado', 'puenteRoto', 'caidaPuente']);
    // Abajo solo se sale por el eje inferior.
    c.mover('E', 30);
    expect(c.local(1, 1).x).toBe(50);
    c.hastaPista('S', 1, 2);
  });

  test('la caja de la sierra tiene que estar entera en el centro', () => {
    const c = porOeste('H', { sierra: 1 });
    c.usarItem('sierra');
    while (!c.estado.puentesRotos.length) {
      const antes = cajaSierra(c.estado).x - 100;
      c.mover('E', 1);
      if (c.estado.puentesRotos.length) expect(antes + V).toBeGreaterThanOrEqual(30);
      else expect(cajaSierra(c.estado).x - 100).toBeLessThan(30);
    }
  });

  test('con el tablero en vertical, igual', () => {
    const c = porNorte('V', { sierra: 1 });
    c.usarItem('sierra');
    c.hasta('S', () => c.estado.puentesRotos.length > 0);

    expect(c.estado.ejePuente).toBe('H');
    c.hastaPista('E', 2, 1);
  });

  test('desde abajo no se rompe', () => {
    for (const c of [porNorte('H', { sierra: 1 }), porOeste('V', { sierra: 1 })]) {
      const lado = c.estado.ejePuente === 'H' ? 'E' : 'S';
      c.usarItem('sierra');
      c.hasta(lado, () => c.casilla[0] !== 1 || c.casilla[1] !== 1);

      expect(sierraActiva(c.estado)).toBe(true); // la llevó encendida todo el cruce
      expect(c.tipos()).toEqual(['itemUsado']);
    }
  });

  test('sin sierra no se rompe', () => {
    const c = porOeste('H').hastaPista('E', 2, 1);

    expect(c.estado.puentesRotos).toEqual([]);
  });

  test('el puente (17,34) de n1 se rompe en su sitio', () => {
    const c = new Conductor({ ...original('n1'), inicio: { x: 18, y: 34 } }, jugadorInicial({ sierra: 1 }));
    c.hastaPista('O', 17, 34);
    c.usarItem('sierra');
    c.hasta('O', () => c.estado.ejePuente === 'V');

    expect(c.estado.puentesRotos).toHaveLength(1);
  });
});

describe('puente roto', () => {
  /** Rompe el puente yendo por el tablero: el carro queda abajo, en el centro. */
  const roto = (tablero: 'H' | 'V', bolsa: Partial<Jugador['bolsa']> = {}): Conductor => {
    const c = conductor(LAZO(tablero), { sierra: 1, ...bolsa }, tablero === 'H' ? OESTE : { inicio: { x: 1, y: 0 } });
    const lado = tablero === 'H' ? 'E' : 'S';
    c.hastaPista(lado, 1, 1);
    c.usarItem('sierra');
    c.hasta(lado, () => c.estado.puentesRotos.length > 0);
    return c;
  };
  /** Desde el centro, da la vuelta por el lazo y vuelve a entrar por el tablero. */
  const volverPorElTablero = (c: Conductor): Conductor =>
    c.estado.ejePuente === 'V'
      ? c.hastaPista('N', 1, 0).hastaPista('EN', 2, 0).hastaPista('SE', 2, 1).hastaPista('OS', 1, 1)
      : c.hastaPista('E', 2, 1).hastaPista('NE', 2, 0).hastaPista('ON', 1, 0).hastaPista('SO', 1, 1);

  test('por el tablero, al tocar el centro cae al eje inferior', () => {
    for (const tablero of ['H', 'V'] as const) {
      const c = volverPorElTablero(roto(tablero));
      expect(c.estado.ejePuente).toBe(tablero);

      c.hasta(tablero === 'H' ? 'O' : 'S', () => c.estado.ejePuente !== tablero, 10);

      expect(c.local(1, 1)).toEqual({ x: 40, y: 40 });
      expect(c.tipos().filter((t) => t === 'caidaPuente')).toHaveLength(2);
      expect(c.tipos().filter((t) => t === 'puenteRoto')).toHaveLength(1);
    }
  });

  test('por debajo se pasa como siempre', () => {
    const c = roto('H').hastaPista('S', 1, 2).hastaPista('N', 1, 1).hastaPista('N', 1, 0);

    expect(c.tipos().filter((t) => t === 'caidaPuente')).toHaveLength(1);
  });

  test('con un salto desde el brazo cruza: 70 px en 750 ms', () => {
    for (const tablero of ['H', 'V'] as const) {
      const c = volverPorElTablero(roto(tablero, { salto: 1 }));
      const lado = tablero === 'H' ? 'O' : 'S';
      const antes = c.local(1, 1);
      c.usarItem('salto', lado);

      expect(c.aterrizar()).toBe(45);

      const { x, y } = c.local(1, 1);
      expect(Math.abs(x - antes.x) + Math.abs(y - antes.y)).toBeCloseTo(70);
      expect(c.estado.ejePuente).toBe(tablero);
      expect(c.estado.jugador.bolsa.salto).toBe(0);
      // Sigue por arriba y sale por el otro lado.
      if (tablero === 'H') c.hastaPista('O', 0, 1);
      else c.hastaPista('S', 1, 2);
      expect(c.tipos().filter((t) => t === 'caidaPuente')).toHaveLength(1);
    }
  });

  test('sin mirar al hueco, el salto no lo cruza', () => {
    const c = volverPorElTablero(roto('H', { salto: 1 }));
    c.usarItem('salto', 'E');
    c.aterrizar();

    expect(c.casilla).toEqual([2, 1]);
  });

  test('el salto no se mete en la puerta que cierra el otro lado', () => {
    // El puente es de otro bloque: al volver por el este se cierra esa puerta. Cruza hacia el oeste
    // y, en el salto de regreso, la puerta lo recorta.
    const c = conductor(LAZO('H', '2'), { sierra: 1, salto: 2 }, OESTE).hastaPista('E', 1, 1);
    c.usarItem('sierra');
    c.hasta('E', () => c.estado.puentesRotos.length > 0);
    volverPorElTablero(c);
    expect(c.estado.puerta).toEqual({ pista: PUENTE, lado: 'E' });
    c.usarItem('salto', 'O');
    c.aterrizar();
    c.hasta('O', () => c.local(1, 1).x <= 3).hasta('E', () => c.local(1, 1).x > 10 - V);
    c.usar('E');
    c.aterrizar();

    expect(c.local(1, 1).x).toBeGreaterThan(70);
    expect(c.local(1, 1).x).toBeLessThanOrEqual(78);
    expect(c.estado.ejePuente).toBe('H');
  });
});

describe('sierra', () => {
  test('gasta una, dura 1500 ms y no se encadena mientras esté activa', () => {
    const c = conductor([pista(0, 0, 'E')], { sierra: 2 });
    c.usarItem('sierra');
    for (let n = 1; n < 90; n++) {
      expect(c.usar()).toEqual([]);
      expect(sierraActiva(c.estado)).toBe(true);
    }
    expect(c.estado.jugador.bolsa.sierra).toBe(1);

    c.paso();
    expect(sierraActiva(c.estado)).toBe(false);
    expect(c.usar()).toEqual([{ tipo: 'itemUsado', item: 'sierra' }]);
    expect(c.estado.jugador.bolsa.sierra).toBe(0);
  });

  test('sigue contando durante un vuelo', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'O')], { sierra: 1, salto: 1 });
    c.usarItem('sierra');
    const fin = c.estado.sierraHasta;
    c.usarItem('salto', 'E');
    while (c.estado.vuelo) {
      expect(sierraActiva(c.estado)).toBe(c.estado.paso < fin);
      c.paso();
    }

    expect(c.estado.sierraHasta).toBe(fin);
    expect(fin - c.estado.paso).toBeLessThan(90 - 45);
  });

  test('la caja va 17 px por delante, hacia la mira', () => {
    const c = conductor([pista(0, 0, 'NSEO')]);
    const cajas = (['N', 'S', 'E', 'O'] as const).map((mira) => {
      c.paso({ mira });
      return cajaSierra(c.estado);
    });

    expect(cajas).toEqual([
      { x: 40, y: 23, w: 20, h: 20 },
      { x: 40, y: 57, w: 20, h: 20 },
      { x: 57, y: 40, w: 20, h: 20 },
      { x: 23, y: 40, w: 20, h: 20 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Túneles
// ---------------------------------------------------------------------------

/** Túnel corriente en 1, 2 y 3, con una recta a cada lado. */
const TUNEL = [pista(0, 0, 'E'), tunel(1, 0, 'tunel'), tunel(2, 0), tunel(3, 0, 'tunelSalida'), pista(4, 0, 'O')];
const ENTRADA = 1;
const llaves = (c: Conductor): number => c.estado.jugador.bolsa.llaveN;

describe.each(['de oeste a este', 'de norte a sur'])('túneles %s', (sentido) => {
  /** De norte a sur se juega el nivel traspuesto, y todo lo demás se dice igual. */
  const vertical = sentido === 'de norte a sur';
  const jugar = (n: Nivel, bolsa: Partial<Jugador['bolsa']> = {}): Conductor => new (vertical ? Girado : Conductor)(n, jugadorInicial(bolsa));
  const conductor = (pistas: PistaNivel[], bolsa: Partial<Jugador['bolsa']> = {}, extra: Partial<Nivel> = {}): Conductor => jugar(nivel(pistas, extra), bolsa);

  test('cerrado no deja pasar por ninguna de las dos bocas', () => {
    const este = conductor(TUNEL).mover('E', 200);
    expect(este.local(1, 0).x).toBe(50);

    const oeste = conductor(TUNEL, {}, { inicio: { x: 4, y: 0 } }).mover('O', 200);
    expect(oeste.local(3, 0).x).toBe(30);
  });

  test('un salto tampoco atraviesa la boca cerrada', () => {
    const c = conductor(TUNEL, { salto: 1 }).hasta('E', (c) => c.local(1, 0).x >= 40);
    c.usar('E');
    c.aterrizar();

    expect(c.local(1, 0).x).toBe(50);
  });

  test('L6: la llave abre las dos bocas y se gasta exactamente una', () => {
    for (const [inicio, boca, lado, vuelta] of [[0, 1, 'E', 'O'], [4, 3, 'O', 'E']] as const) {
      const c = conductor(TUNEL, { llaveN: 2 }, { inicio: { x: inicio, y: 0 } }).hastaPista(lado, boca, 0);
      c.hasta(lado, () => c.local(boca, 0).x >= 30 && c.local(boca, 0).x <= 50);

      expect(c.usarItem('llaveN')).toEqual([
        { tipo: 'tunelAbierto', pista: ENTRADA },
        { tipo: 'itemUsado', item: 'llaveN' },
      ]);

      expect(llaves(c)).toBe(1);
      // Cruza entero y vuelve, sin gastar más aunque lo intente en cada paso.
      const intentar = (hacia: 'E' | 'O', x: number): void => {
        for (let n = 0; c.casilla[0] !== x; n++) {
          if (n > 400) throw new Error('No cruza');
          c.paso({ dx: hacia === 'E' ? 1 : -1, mira: hacia, usarItem: true });
        }
      };
      intentar(lado, 4 - inicio);
      intentar(vuelta, inicio);
      expect(llaves(c)).toBe(1);
      expect(c.estado.tunelesAbiertos).toEqual([ENTRADA]);
    }
  });

  test('la llave no se gasta fuera del centro de una boca, ni en la pista de en medio, ni sin llaves', () => {
    const fuera = conductor(TUNEL, { llaveN: 1 }).hastaPista('E', 1, 0); // aún en el brazo
    expect(fuera.local(1, 0).x).toBeLessThan(30);
    fuera.usarItem('llaveN');
    expect(llaves(fuera)).toBe(1);

    const medio = conductor(TUNEL, { llaveN: 1 }, { inicio: { x: 2, y: 0 } });
    medio.usarItem('llaveN');
    expect(llaves(medio)).toBe(1);

    const sin = conductor(TUNEL, {}, { inicio: { x: 1, y: 0 } });
    sin.usarItem('llaveN');
    expect(sin.estado.tunelesAbiertos).toEqual([]);
    expect(llaves(sin)).toBe(0);
  });

  test('cada túnel se abre por separado', () => {
    const dos = [...TUNEL.slice(0, 4), tunel(4, 0, 'tunel'), tunel(5, 0), tunel(6, 0, 'tunelSalida')];
    const c = conductor(dos, { llaveN: 1 }, { inicio: { x: 1, y: 0 } });
    c.usarItem('llaveN');
    c.mover('E', 300);

    expect(c.local(4, 0).x).toBe(50);
  });

  test('una salida suelta no tiene cierre, ni gasta la llave', () => {
    const c = conductor([pista(0, 0, 'E'), tunel(1, 0, 'tunelSalida')], { llaveN: 1 }, { inicio: { x: 1, y: 0 } });
    c.usarItem('llaveN');
    expect(llaves(c)).toBe(1);
    expect(murosMoviles(c)).toEqual([]);
    c.hastaPista('O', 0, 0);
  });

  test('n1: la salida suelta (19,18) no estorba para entrar por el este', () => {
    const c = jugar({ ...original('n1'), inicio: { x: 19, y: 18 } }).mover('O', 60);

    expect(c.casilla).toEqual([18, 18]);
    expect(c.local(18, 18).x).toBe(30); // esta sí es la boca cerrada
  });

  test('EUREKA: con la llave se llega a la meta', () => {
    const c = conductor([pista(0, 0, 'E'), ...eureka(1, 0)], { llaveN: 1 }).mover('E', 60);
    expect(c.estado.fin).toBeNull();
    c.usarItem('llaveN');
    c.hasta('E', () => c.estado.fin !== null);

    expect(c.tipos()).toEqual(['tunelAbierto', 'itemUsado', 'nivelCompleto']);
    // Termina en cuanto está entero dentro de la boca, sin llegar al centro del túnel.
    expect(c.casilla).toEqual([1, 0]);
    expect(c.local(1, 0).x).toBeGreaterThanOrEqual(70);
    expect(c.local(1, 0).x).toBeLessThan(70 + 188 / 60);
  });

  test('EUREKA por su otra boca, si el nivel sigue por ahí', () => {
    const c = conductor([...eureka(1, 0), pista(4, 0, 'O')], { llaveN: 1 }, { inicio: { x: 4, y: 0 } }).mover('O', 60);
    c.usarItem('llaveN');
    c.hasta('O', () => c.estado.fin !== null);

    expect(c.casilla).toEqual([3, 0]);
    expect(c.local(3, 0).x).toBeLessThanOrEqual(10);
  });

  test('lo que hay solo detrás de la meta no se enseña; si se llega por otro camino, sí', () => {
    const detras = (pistas: PistaNivel[], inicio = 0): string[] => {
      const suyas = vertical ? traspuesto(nivel(pistas)).pistas : pistas;
      return [...trasLaMeta(suyas, indexar(suyas), inicio)].map((i) => `${pistas[i]!.x},${pistas[i]!.y}`).sort();
    };
    const alFinal = [pista(0, 0, 'E'), ...eureka(1, 0), pista(4, 0, 'EO'), pista(5, 0, 'O')];
    expect(detras(alFinal)).toEqual(['3,0', '4,0', '5,0']);
    expect(detras(alFinal, 5)).toEqual(['0,0', '1,0']);
    const rodeo = [pista(0, 0, 'SE'), ...eureka(1, 0), pista(4, 0, 'SO'), ...[4, 3, 2, 1, 0].map((x) => pista(x, 1, x === 4 ? 'NO' : x ? 'EO' : 'NE'))];
    expect(detras(rodeo)).toEqual([]);
    // Volando desde una rampa también se llega.
    expect(detras([pista(0, 0, 'E'), ...eureka(1, 0), pista(4, 0, 'NO'), pista(4, 1, 'N', { tipo: 'rampa', rampa: 'N' }), pista(4, 2, 'N')])).toEqual(['3,0', '4,0', '4,1']);
    expect(detras([pista(0, 0, 'ES', { tipo: 'rampa', rampa: 'S' }), ...eureka(1, 0), pista(0, 2, 'E'), pista(1, 2, 'EO'), pista(2, 2, 'EO'), pista(3, 2, 'NO'), pista(3, 1, 'S')])).toEqual(['3,0']);
  });

  test('cruzar un túnel corriente no completa el nivel', () => {
    const c = conductor(TUNEL, { llaveN: 1 }, { inicio: { x: 1, y: 0 } });
    c.usarItem('llaveN');
    c.hastaPista('E', 4, 0);

    expect(c.estado.fin).toBeNull();
  });

  test('aterrizar en la boca cerrada no cuela el carro dentro', () => {
    const pistas = [
      pista(0, 0, 'EO', { tipo: 'rampa', rampa: 'E' }),
      pista(1, 0, 'NS'),
      ...TUNEL.slice(1).map((p) => ({ ...p, x: p.x + 1 })),
    ];
    const c = conductor(pistas, { salto: 1 }).hasta('E', (c) => c.local(0, 0).x >= 65);
    c.usarItem('salto');
    c.aterrizar();

    expect(c.casilla).toEqual([2, 0]);
    expect(c.local(2, 0).x).toBe(50);
    c.mover('E', 60);
    expect(c.local(2, 0).x).toBe(50);
  });
});
