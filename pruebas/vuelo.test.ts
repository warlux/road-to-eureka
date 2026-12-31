import { describe, expect, test } from 'vitest';
import { esDanino, ITEMS, type ItemId } from '../src/nucleo/items.ts';
import { cajaItem } from '../src/nucleo/muros.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { OPUESTO, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { Conductor } from './conductor.ts';
import { nivel, original, pista } from './niveles.ts';

const V = 188 / 60;

const conductor = (pistas: PistaNivel[], bolsa: Partial<Jugador['bolsa']> = { salto: 3 }, extra: Partial<Nivel> = {}) =>
  new Conductor(nivel(pistas, extra), jugadorInicial(bolsa));

const recta = (x: number, extra: Partial<PistaNivel> = {}): PistaNivel => pista(x, 0, 'EO', extra);
const rampa = (x: number, lado: Lado, extra: Partial<PistaNivel> = {}, y = 0): PistaNivel =>
  pista(x, y, lado + OPUESTO[lado], { tipo: 'rampa', rampa: lado, ...extra });
const abismo = (x: number, extra: Partial<PistaNivel> = {}): PistaNivel => pista(x, 0, 'NSEO', { tipo: 'abismo', ...extra });

const saltos = (c: Conductor): number => c.estado.jugador.bolsa.salto;

// ---------------------------------------------------------------------------
// Una prueba por fila de la tabla de 5.6. La del puente roto está en puentes-tuneles.test.ts.
// ---------------------------------------------------------------------------

describe('rampa', () => {
  test('lanza sola en los últimos 25 px: 65 px en 300 ms', () => {
    const c = conductor([recta(0), rampa(1, 'E'), recta(2)]).hasta('E', (c) => c.estado.vuelo !== null);
    const salida = c.local(1, 0).x;
    expect(salida).toBeGreaterThanOrEqual(75);
    expect(salida).toBeLessThan(75 + V);

    expect(c.aterrizar()).toBe(18);

    expect(c.local(1, 0).x).toBeCloseTo(salida + 65);
    expect(c.casilla).toEqual([2, 0]);
    expect(c.tipos()).toEqual(['despegue', 'aterrizaje']);
    expect(saltos(c)).toBe(3);
  });

  test.each(['N', 'S', 'E', 'O'] as const)('hacia %s cae en el centro de la pista siguiente', (lado) => {
    const [dx, dy] = VECINO[lado];
    const pistas = [rampa(3, lado, {}, 3), pista(3 + dx, 3 + dy, 'NSEO')];
    const c = conductor(pistas, {}, { inicio: { x: 3, y: 3 } }).hasta(lado, (c) => c.estado.vuelo !== null);

    c.aterrizar();

    const { x, y } = c.local(3 + dx, 3 + dy);
    expect(Math.abs(x - 40)).toBeLessThanOrEqual(3);
    expect(Math.abs(y - 40)).toBeLessThanOrEqual(3);
  });

  test('sin salto hacia un abismo o hacia el agua, mata', () => {
    for (const tipo of ['abismo', 'agua'] as const) {
      const c = conductor([rampa(0, 'E'), abismo(1, { tipo }), recta(2)]).hasta('E', (c) => muerto(c.estado));

      expect(muerto(c.estado)).toBe(true);
      expect(c.tipos()).toEqual(['despegue', 'muerte']);
      expect(c.paso({ dx: 1 })).toEqual([]); // muerto, no se mueve
    }
  });
});

describe('rampa con salto', () => {
  test('200 px en 750 ms, por encima de un abismo, y gasta un salto', () => {
    const c = conductor([rampa(0, 'E'), abismo(1), recta(2)]);

    expect(c.usar('E')).toEqual([
      { tipo: 'despegue', vuelo: 'rampaConSalto' },
      { tipo: 'itemUsado', item: 'salto' },
    ]);
    expect(c.aterrizar()).toBe(45);

    expect(c.local(2, 0)).toEqual({ x: 40, y: 40 });
    expect(c.casilla).toEqual([2, 0]);
    expect(saltos(c)).toBe(2);
  });

  test('avanza hacia donde lanza la rampa, se mire donde se mire', () => {
    const c = conductor([rampa(0, 'E'), abismo(1), recta(2)]);
    c.usar('O');
    c.aterrizar();

    expect(c.casilla).toEqual([2, 0]);
  });

  test('antes de la zona (del 30 al 95) es un salto normal', () => {
    // Entrando en la rampa, a menos de 30 px de su borde.
    const c = conductor([recta(0), rampa(1, 'E'), abismo(2), recta(3)]).hastaPista('E', 1, 0);
    expect(c.local(1, 0).x).toBeLessThan(30);

    c.usar('E');

    expect(c.estado.vuelo?.tipo).toBe('salto');
  });

  test('aterrizar en una casilla vacía es caer', () => {
    const c = conductor([rampa(0, 'E'), abismo(1)]);
    c.usar('E');
    c.aterrizar();

    expect(muerto(c.estado)).toBe(true);
    expect(c.tipos()).toEqual(['despegue', 'itemUsado', 'muerte']);
  });
});

/** Salta sin sitio delante: gasta un salto, está 750 ms en el aire y cae donde estaba, sin que pase nada más. */
function enElSitio(c: Conductor, lado: Lado): void {
  const [{ x, y }, antes, n] = [c.estado.carro, saltos(c), c.eventos.length];
  expect(c.usarItem('salto', lado)).toEqual([{ tipo: 'despegue', vuelo: 'salto' }, { tipo: 'itemUsado', item: 'salto' }]);
  expect(c.aterrizar()).toBe(45);
  expect(c.estado.carro.x).toBeCloseTo(x);
  expect(c.estado.carro.y).toBeCloseTo(y);
  expect(saltos(c)).toBe(antes - 1);
  expect(muerto(c.estado)).toBe(false);
  expect(c.eventos.slice(n + 2).map((e) => e.tipo)).toEqual(['aterrizaje']);
}

describe('salto en el sitio', () => {
  test.each(['N', 'S', 'E', 'O'] as const)('pegado a la pared de %s', (lado) => {
    enElSitio(conductor([pista(0, 0, 'NSEO')]).mover(lado, 40), lado);
  });

  test('sobre el tablero de un puente y por debajo sigue en su altura', () => {
    const cruce = (tablero: 'H' | 'V') => [recta(0), pista(1, 0, 'NSEO', { tipo: 'puente', tablero }), recta(2)];
    for (const [tablero, eje] of [['H', 'H'], ['V', 'H']] as const) {
      const c = conductor(cruce(tablero)).hasta('E', (c) => c.local(1, 0).x >= 38).mover('N', 20);
      enElSitio(c, 'N'); // contra la baranda
      expect(c.estado.ejePuente).toBe(eje);
      c.hastaPista('E', 2, 0);
    }
  });

  test('encima de un item o de un obstáculo que ya se ha tocado, no lo toca otra vez', () => {
    for (const item of ['moneda', 'muro', 'clavos', 'peaje'] as const) {
      const c = conductor([recta(0), recta(1, { item }), recta(2)]).hasta('E', (c) => c.tipos().includes('itemRecogido'));
      c.mover('', 30).mover('E', 5).mover('N', 20);
      expect(c.casilla).toEqual([1, 0]);
      const { jugador } = structuredClone(c.estado) as typeof c.estado;
      enElSitio(c, 'N');
      c.mover('', 5);
      expect(c.estado.jugador).toEqual({ ...jugador, bolsa: { ...jugador.bolsa, salto: jugador.bolsa.salto - 1 } });
    }
  });

  test('al lado de un abismo, mirando a la pared', () => {
    const c = conductor([recta(0), abismo(1)]).hasta('E', (c) => c.estado.carro.x > 74).mover('N', 20);
    enElSitio(c, 'N');
    expect(c.casilla).toEqual([0, 0]);
  });

  test('contra la puerta que se acaba de cerrar', () => {
    const c = conductor([recta(0), recta(1, { bloque: '2' })]).hastaPista('E', 1, 0).mover('O', 10);
    expect(c.local(1, 0).x).toBe(2);
    enElSitio(c, 'O');
    expect(c.estado.puerta).toEqual({ pista: 1, lado: 'O' });
    expect(c.casilla).toEqual([1, 0]);
  });

  test('contra una flecha y contra un túnel cerrado', () => {
    enElSitio(conductor([pista(0, 0, 'EO', { flechas: ['E'] }), recta(1)]).mover('E', 20), 'E');
    enElSitio(conductor([recta(0), pista(1, 0, 'EO', { tipo: 'tunel', item: 'tunel' }), pista(2, 0, 'EO', { tipo: 'tunel' }), pista(3, 0, 'EO', { tipo: 'tunel', item: 'tunelSalida' })]).mover('E', 80), 'E');
  });

  test('aturdido o muerto no se salta', () => {
    const c = conductor([recta(0), recta(1, { item: 'muro' }), recta(2)]).hasta('E', (c) => c.tipos().includes('golpe'));
    c.usarItem('salto', 'O');
    expect(c.estado.vuelo).toBeNull();
    expect(saltos(c)).toBe(3);
  });
});

describe('salto normal', () => {
  test('70 px en 750 ms', () => {
    const c = conductor([recta(0), recta(1)]);
    c.usar('E');

    expect(c.estado.vuelo).toEqual({
      tipo: 'salto',
      lado: 'E',
      desde: { x: 40, y: 40 },
      hasta: { x: 110, y: 40 },
      inicio: 1,
      duracion: 45,
    });
    expect(c.aterrizar()).toBe(45);
    expect(c.estado.carro.x).toBe(110);
    expect(c.casilla).toEqual([1, 0]);
    expect(saltos(c)).toBe(2);
  });

  test('va hacia la mira, aunque no se pulse nada', () => {
    const c = conductor([pista(0, 0, 'S'), pista(0, 1, 'N')]);
    c.paso({ mira: 'S' });
    c.usar();
    c.aterrizar();

    expect([c.estado.carro.x, c.estado.carro.y]).toEqual([40, 110]);
  });

  test('L3: recortado por un muro, dura lo mismo y se ve avanzar', () => {
    const c = conductor([recta(0)]); // al este no hay pista: 40 px libres
    c.usar('E');
    const xs: number[] = [];
    while (c.estado.vuelo) {
      c.paso();
      xs.push(c.estado.carro.x);
    }

    expect(xs).toHaveLength(45); // siempre 750 ms: también sirve para esquivar
    expect(xs.at(-1)).toBe(80);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeCloseTo(40 / 45);
  });

  test('recortado por una flecha en contra; a favor, no', () => {
    const conFlecha = (lado: Lado) => conductor([pista(0, 0, 'EO', { flechas: [lado] }), recta(1)]);
    const contra = conFlecha('E');
    contra.usar('E');
    contra.aterrizar();
    expect(contra.estado.carro.x).toBe(50);

    const favor = conductor([recta(0), pista(1, 0, 'EO', { flechas: ['O'] })]).hasta('E', (c) => c.estado.carro.x >= 75);
    const { x } = favor.estado.carro;
    favor.usar('E');
    favor.aterrizar();
    expect(favor.estado.carro.x).toBeCloseTo(x + 70);
  });

  test('recortado por la puerta', () => {
    const c = conductor([recta(0), recta(1, { bloque: '2' })]).hasta('E', (c) => c.local(1, 0).x >= 40);
    c.usar('O');
    c.aterrizar();

    expect(c.local(1, 0).x).toBe(2);
  });

  test('recortado por el cambio de bloque', () => {
    const c = conductor([recta(0), recta(1, { bloque: '2' })]);
    c.usar('E');
    c.aterrizar();

    expect(c.estado.carro.x).toBe(80);
    expect(c.estado).toMatchObject({ bloqueActivo: '1', descubiertos: ['1'] });
  });

  test('asomado a otro bloque: hacia él salta en el sitio, sin entrar; hacia atrás avanza', () => {
    const asomado = () => conductor([recta(0), recta(1, { bloque: '2' })]).hasta('E', (c) => c.estado.carro.x > 85);
    const c = asomado();
    expect(c.casilla).toEqual([0, 0]);

    enElSitio(c, 'E');
    expect(c.casilla).toEqual([0, 0]);
    expect(c.estado).toMatchObject({ bloqueActivo: '1', descubiertos: ['1'], puerta: null });
    c.usar('O');
    expect(c.estado.vuelo!.desde.x - c.estado.vuelo!.hasta.x).toBeCloseTo(70);
  });

  test('con más potencia llega más lejos y tarda más, en la misma proporción', () => {
    const largo = { ...jugadorInicial({ salto: 1 }), vehiculo: { ...jugadorInicial().vehiculo, potenciaSalto: 2 } };
    const c = new Conductor(nivel([recta(0), recta(1)]), largo);
    c.usar('E');

    expect(c.estado.vuelo).toMatchObject({ hasta: { x: 130, y: 40 }, duracion: Math.round((45 * 90) / 70) });
  });

  test('sin saltos no hay vuelo', () => {
    const c = conductor([recta(0), recta(1)], {});

    expect(c.usar('E')).toEqual([{ tipo: 'usoVacio', item: null }]);
    expect(c.estado.vuelo).toBeNull();
  });

  test('desde el brazo de una flecha hasta más allá del centro, el bloque se descubre al aterrizar', () => {
    const c = conductor([recta(0), recta(1, { bloque: '2', flechas: ['O'] })]).hastaPista('E', 1, 0);
    c.usar('E');
    c.mover('', 20);
    expect(c.estado).toMatchObject({ fase: 'entrando', descubiertos: ['1'] });

    c.aterrizar();
    expect(c.estado).toMatchObject({ fase: 'activo', puerta: null, descubiertos: ['1', '2'] });
  });

  test('cae al abismo si aterriza en su pista', () => {
    const c = conductor([recta(0), abismo(1)]);
    c.usar('E');
    c.aterrizar();

    expect(muerto(c.estado)).toBe(true);
  });

  test('la potencia del vehículo alarga el salto 10 px por punto', () => {
    const jugador = jugadorInicial({ salto: 1 });
    const c = new Conductor(nivel([recta(0), recta(1)]), { ...jugador, vehiculo: { ...jugador.vehiculo, potenciaSalto: 2 } });
    c.usar('E');
    c.aterrizar();

    expect(c.estado.carro.x).toBe(130);
  });
});

describe('el salto se alarga para librar un objeto', () => {
  /** Un pasillo de cinco pistas hacia `lado`, con `item` en la del medio, y el carro a `falta` px de tocarlo. */
  const ante = (item: ItemId, falta: number, lado: Lado = 'E', medio: Partial<PistaNivel> = {}, n = 5): Conductor => {
    const [dx, dy] = VECINO[lado];
    const pistas = Array.from({ length: n }, (_, i) => pista(3 + dx * (i - 2), 3 + dy * (i - 2), lado + OPUESTO[lado], i === 2 ? { item, ...medio } : {}));
    const c = conductor(pistas, { salto: 3 }, { inicio: { x: 3 - 2 * dx, y: 3 - 2 * dy } });
    return c.hasta(lado, () => restan(c.estado.carro, lado, item) <= falta);
  };
  /** Medio objeto, en el sentido del camino. */
  const medio = (item: ItemId): number => cajaItem({ brazos: ['E', 'O'] }, item).w / 2;
  /** Px que le quedan al morro para tocar el objeto de (3, 3). Negativo: ya lo ha tocado. */
  const restan = ({ x, y }: { x: number; y: number }, lado: Lado, item: ItemId): number => {
    const [dx, dy] = VECINO[lado];
    return dx * (350 - x - 10) + dy * (350 - y - 10) - 10 - medio(item);
  };
  const danos = (Object.keys(ITEMS) as ItemId[]).filter(esDanino);
  const tocado = (c: Conductor): boolean => c.tipos().includes('itemRecogido');

  test.each(['N', 'S', 'E', 'O'] as const)('hacia %s libra todos los que hacen daño, se salte desde donde se salte a menos de 70 px', (lado) => {
    for (const item of danos) {
      for (const falta of [69, 50, 30, 12, 4]) {
        const c = ante(item, falta, lado);
        const antes = restan(c.estado.carro, lado, item);
        c.usarItem('salto', lado);
        expect(c.aterrizar()).toBe(45); // dura lo de siempre
        // O el salto de siempre ya lo libraba, o cae justo detrás.
        expect(restan(c.estado.carro, lado, item)).toBeCloseTo(Math.min(antes - 70, -(2 * medio(item) + 22)));
        c.hasta(lado, () => restan(c.estado.carro, lado, item) < -100);
        expect(tocado(c), `${item} a ${falta}`).toBe(false);
      }
    }
  });

  test('si se queda corto y no llega a tocarlo, no se alarga: hay que elegir el momento', () => {
    const c = ante('clavos', 80);
    const { x } = c.estado.carro;
    c.usar('E');
    c.aterrizar();
    expect(c.estado.carro.x).toBeCloseTo(x + 70);
    c.mover('E', 10);
    expect(tocado(c)).toBe(true);
  });

  test('sobre lo que se gana, sobre un cartel o sobre uno ya gastado, el salto es el de siempre', () => {
    for (const item of ['moneda', 'llaveN', 'salto', 'cartel'] as const) {
      const c = ante(item, 40);
      const { x } = c.estado.carro;
      c.usar('E');
      c.aterrizar();
      expect(c.estado.carro.x, item).toBeCloseTo(x + 70);
    }
    const c = ante('bomba', 40);
    c.mundo.estado.itemsGastados[2] = 'destruido';
    const { x } = c.estado.carro;
    c.usar('E');
    c.aterrizar();
    expect(c.estado.carro.x).toBeCloseTo(x + 70);
  });

  test('si detrás no cabe el carro, tampoco: ni atraviesa muros, ni flechas, ni cambia de zona', () => {
    const curva = ante('bomba', 40, 'E', { brazos: ['S', 'O'] });
    const flecha = ante('bomba', 40, 'E', { flechas: ['E'] });
    for (const c of [curva, flecha]) {
      const { x } = c.estado.carro;
      c.usar('E');
      expect(c.estado.vuelo!.hasta.x).toBeLessThanOrEqual(x + 70 + 1e-6);
      c.aterrizar();
      c.mover('', 1);
      expect(c.casilla).toEqual([3, 3]);
      expect(tocado(c)).toBe(true);
    }
    // El objeto es de otra zona: el salto se recorta en su borde, como siempre.
    const otra = ante('bomba', 40, 'E', { bloque: '2' });
    otra.usar('E');
    otra.aterrizar();
    expect(otra.estado.carro.x).toBeLessThanOrEqual(380);
  });

  test('justo antes de una puerta, de otra zona o de un abismo, cae en la pista del objeto', () => {
    const c = conductor([recta(0), recta(1, { item: 'clavos' }), abismo(2)]).hasta('E', (c) => c.estado.carro.x > 75);
    c.usar('E');
    c.aterrizar();
    expect(c.casilla).toEqual([1, 0]);
    expect(tocado(c)).toBe(false);
    expect(muerto(c.estado)).toBe(false);
  });

  test('desde una rampa no cambia nada: cae donde cae', () => {
    const c = conductor([rampa(0, 'E'), abismo(1), recta(2, { item: 'bomba' })]);
    c.usar('E');
    c.aterrizar();
    expect(c.local(2, 0)).toEqual({ x: 40, y: 40 });
  });
});

describe('aterrizaje', () => {
  test('C8: se vuelve a conducir ya en el sitio de llegada, nunca desde el de salida', () => {
    const vuelos: [string, Conductor, Lado][] = [
      ['salto', conductor([recta(0), recta(1), recta(2)]), 'E'],
      ['rampaConSalto', conductor([rampa(0, 'E'), abismo(1), recta(2), recta(3)]), 'E'],
      ['rampa', conductor([rampa(0, 'E'), recta(1), recta(2)]), 'E'],
    ];
    for (const [tipo, c, lado] of vuelos) {
      if (tipo === 'rampa') c.hasta(lado, () => c.estado.vuelo !== null);
      else c.usar(lado);
      const { hasta, tipo: cual } = c.estado.vuelo!;
      expect(cual).toBe(tipo);
      // Con la tecla contraria pulsada: si obedeciera antes de llegar, no acabaría ahí.
      while (c.estado.vuelo) c.mover('O', 1);

      expect([tipo, c.estado.carro.x, c.estado.carro.y]).toEqual([tipo, hasta.x, hasta.y]);
      expect(c.casilla).toEqual([Math.floor((hasta.x + 10) / 100), 0]);
      c.mover('O', 1);
      expect(c.estado.carro.x).toBeCloseTo(hasta.x - 188 / 60);
    }
  });

  test('en otro bloque: lo activa y lo descubre sin puerta, y abre la que hubiera', () => {
    const c = conductor([recta(0), rampa(1, 'E', { bloque: '2' }), recta(2, { bloque: '3' })]);
    c.hasta('E', (c) => c.estado.vuelo !== null);
    expect(c.estado.puerta).toEqual({ pista: 1, lado: 'O' });
    c.aterrizar();

    expect(c.estado).toMatchObject({ bloqueActivo: '3', fase: 'activo', puerta: null, descubiertos: ['1', '2', '3'] });
  });

  test('en el mismo bloque conserva la puerta', () => {
    const c = conductor([recta(0), rampa(1, 'E', { bloque: '2' }), recta(2, { bloque: '2' })]);
    c.hasta('E', (c) => c.estado.vuelo !== null).aterrizar();

    expect(c.estado.puerta).toEqual({ pista: 1, lado: 'O' });
  });

  /** Salto largo desde `desde` px dentro de una rampa E, hasta la pista `destino`. */
  const caerEn = (destino: PistaNivel, desde: number): Conductor => {
    const c = conductor([rampa(0, 'E'), abismo(1), destino, recta(3)]).hasta('E', (c) => c.estado.carro.x >= desde);
    c.usar();
    c.aterrizar();
    return c;
  };

  test('sobre un muro: se corre hacia el centro lo justo para quedar libre', () => {
    const c = caerEn(pista(2, 0, 'NS'), 65); // sin brazo E, el muro empieza en 70

    expect(c.local(2, 0)).toEqual({ x: 50, y: 40 });
    c.hasta('N', (c) => c.local(2, 0).y <= 0);
  });

  test('sin tocar el muro no se corre', () => {
    const c = caerEn(pista(2, 0, 'NS'), 40);

    expect(c.local(2, 0).x).toBeCloseTo(40);
  });

  test('una flecha también cuenta: no se aterriza más allá de ella', () => {
    const c = caerEn(pista(2, 0, 'NEO', { flechas: ['E'] }), 65);
    expect(c.local(2, 0).x).toBe(50);

    c.mover('E', 50);
    expect(c.local(2, 0).x).toBe(50);
  });

  test('un salto normal que no pasa del brazo de una flecha se queda en él', () => {
    // Entra al brazo O por fuera, da media vuelta y salta contra la puerta: no vuelve al centro.
    const c = conductor([recta(0), recta(1, { bloque: '2', flechas: ['O'] })]).hastaPista('E', 1, 0).mover('E', 4);
    c.usar('O');
    c.aterrizar();

    expect(c.local(1, 0).x).toBe(2);
    expect(c.estado.fase).toBe('entrando');
  });

  test('en un brazo abierto se queda donde cae', () => {
    expect(caerEn(recta(2), 65).local(2, 0).x).toBeGreaterThanOrEqual(65);
  });
});

describe('durante el vuelo', () => {
  test('se puede elegir otro item, pero no usarlo hasta aterrizar, y lo pulsado en el aire no queda pendiente', () => {
    const c = conductor([recta(0), recta(1)], { salto: 2, tnt: 1, escudo: 1 });
    c.usar('E');
    c.paso({ siguienteItem: true });
    expect(c.estado.seleccionado).toBe('escudo');
    const antes = c.eventos.length;
    c.paso({ elegir: 'tnt', usarItem: true });
    while (c.estado.vuelo) c.paso({ usarItem: true });
    expect(c.estado.seleccionado).toBe('tnt');
    c.paso();
    expect(c.eventos.slice(antes).map((e) => e.tipo)).toEqual(['aterrizaje']);
    expect(c.estado.jugador.bolsa).toMatchObject({ tnt: 1, escudo: 1 });
    c.paso({ usarItem: true });

    expect(c.estado.jugador.bolsa.tnt).toBe(0);
  });

  test('no se conduce ni se usa otro item, y el contador de pasos sigue', () => {
    const c = conductor([recta(0), recta(1)]);
    c.usar('E');
    for (let i = 0; i < 44; i++) c.paso({ dx: -1, dy: 1, mira: 'O', usarItem: true, siguienteItem: true });

    expect(c.estado.paso).toBe(45);
    expect(c.estado.carro).toMatchObject({ y: 40, mira: 'E' });
    expect(c.estado.carro.x).toBeCloseTo(40 + (70 * 44) / 45);
    expect(c.estado.seleccionado).toBe('salto');
    expect(saltos(c)).toBe(2);
  });

  test('pasar volando sobre la meta no completa el nivel', () => {
    const c = conductor([rampa(0, 'E'), recta(1, { item: 'pasarNivel' }), recta(2)]);
    c.usar('E');
    c.aterrizar();

    expect(c.estado.fin).toBeNull();
  });
});

test('conduciendo, el abismo y el agua matan al tocar su centro, no su borde', () => {
  for (const tipo of ['abismo', 'agua'] as const) {
    const c = conductor([recta(0), abismo(1, { tipo })]).hasta('E', (c) => muerto(c.estado));

    expect(c.tipos()).toEqual(['muerte']);
    expect(c.local(1, 0).x).toBeGreaterThan(10);
    expect(c.local(1, 0).x).toBeLessThanOrEqual(10 + V);
  }
});

test('el selector recorre los items en orden y vuelve a empezar', () => {
  const c = conductor([recta(0)], { salto: 1, escudo: 1, sierra: 1, tnt: 1, llaveN: 1 });
  const vistos = Array.from({ length: 7 }, () => {
    const { seleccionado } = c.estado;
    c.paso({ siguienteItem: true });
    return seleccionado;
  });

  expect(vistos).toEqual(['salto', 'escudo', 'sierra', 'tnt', 'llaveN', 'salto', 'escudo']);
});

// ---------------------------------------------------------------------------
// Casos de los niveles de v1
// ---------------------------------------------------------------------------

describe('rampas de los niveles de v1', () => {
  /** Usa un salto en el centro de la rampa `(x, y)`. */
  const saltarEn = (id: string, x: number, y: number): Conductor => {
    const c = new Conductor({ ...original(id), inicio: { x, y } }, jugadorInicial({ salto: 1 }));
    c.usar();
    c.aterrizar();
    return c;
  };

  test('n1: (7,31) cruza el abismo (7,30) con salto y mata sin él', () => {
    expect(saltarEn('n1', 7, 31).casilla).toEqual([7, 29]);

    const c = new Conductor({ ...original('n1'), inicio: { x: 7, y: 31 } });
    c.hasta('N', () => muerto(c.estado));
  });

  test('n1: (8,30) cruza el mismo abismo en horizontal', () => {
    expect(saltarEn('n1', 8, 30).casilla).toEqual([6, 30]);
  });

  test('n1: (6,19) con salto cae en (6,17), por encima del pasillo; sin él, en (6,18)', () => {
    const c = saltarEn('n1', 6, 19);
    expect(c.casilla).toEqual([6, 17]);
    expect(c.estado.descubiertos).toHaveLength(2); // el de la rampa y el de destino, no el que sobrevuela

    const sin = new Conductor({ ...original('n1'), inicio: { x: 6, y: 19 } });
    sin.hasta('N', () => sin.estado.vuelo !== null).aterrizar();
    expect(sin.casilla).toEqual([6, 18]);
  });

  test('prueba: (6,4) cruza el abismo (6,3) con salto y mata sin él', () => {
    expect(saltarEn('prueba', 6, 4).casilla).toEqual([6, 2]);

    const c = new Conductor({ ...original('prueba'), inicio: { x: 6, y: 4 } });
    c.hasta('N', () => muerto(c.estado));
  });

  test('prueba: (7,3) cae en (5,3), sin brazos E ni O, y el carro queda libre desde cualquier punto', () => {
    for (let x = 750; x >= 705; x -= 5) {
      const c = new Conductor({ ...original('prueba'), inicio: { x: 7, y: 3 } }, jugadorInicial({ salto: 1 }));
      c.hasta(x > 740 ? 'E' : 'O', () => Math.abs(c.estado.carro.x - x) <= V);
      c.usar();
      expect(c.estado.vuelo?.tipo).toBe('rampaConSalto');
      c.aterrizar();

      expect(c.casilla).toEqual([5, 3]);
      expect(c.local(5, 3).x).toBeGreaterThanOrEqual(30);
      expect(c.local(5, 3).x).toBeLessThanOrEqual(50);
      const { y } = c.estado.carro;
      c.mover('N', 5);
      expect(c.estado.carro.y).toBeCloseTo(y - 5 * V);
    }
  });
});
