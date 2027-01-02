// Items, daño, muerte y reaparición (plan, 6.2 y 6.3).
import { describe, expect, test } from 'vitest';
import { pasos } from '../src/nucleo/constantes.ts';
import type { ItemContable, ItemId } from '../src/nucleo/items.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial, type Jugador } from '../src/nucleo/sim/estado.ts';
import { sierraActiva } from '../src/nucleo/sim/recoger.ts';
import { VEHICULO_V1 } from '../src/nucleo/vehiculos.ts';
import { Conductor } from './conductor.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const V = 188 / 60;

interface Cambios extends Partial<Omit<Jugador, 'bolsa'>> {
  bolsa?: Partial<Jugador['bolsa']>;
}

const conductor = (pistas: PistaNivel[], { bolsa, ...resto }: Cambios = {}, extra: Partial<Nivel> = {}): Conductor =>
  new Conductor(nivel(pistas, extra), { ...jugadorInicial(bolsa), ...resto });

/** Una recta con los items dados, uno por pista, a partir de (1,0). */
const recta = (...items: (ItemId | undefined)[]): PistaNivel[] => [
  pista(0, 0, 'E'),
  ...items.map((item, i) => pista(i + 1, 0, 'EO', item && { item })),
  pista(items.length + 1, 0, 'O'),
];

/** Recorre la recta entera. */
const cruzar = (c: Conductor): Conductor => c.hastaPista('E', c.nivel.pistas.length - 1, 0);

const jugadorTras = (item: ItemId, cambios: Cambios = {}) => cruzar(conductor(recta(item), cambios)).estado.jugador;

const veces = (c: Conductor, tipo: string): number => c.tipos().filter((t) => t === tipo).length;

// ---------------------------------------------------------------------------
// Una prueba por fila de la tabla 6.2. Los túneles y la meta están en puentes-tuneles.test.ts,
// y el abismo, además de aquí, en vuelo.test.ts.
// ---------------------------------------------------------------------------

describe('tabla de items', () => {
  const inicial = jugadorInicial();

  test.each([['moneda', 10_000], ['diamante', 100_000]] as const)('%s: +%i de dinero', (item, dinero) => {
    expect(jugadorTras(item, { dinero: 500 })).toEqual({ ...inicial, dinero: 500 + dinero });
  });

  test.each(['salto', 'escudo', 'sierra', 'tnt', 'llaveN'] as const)('%s: +1', (item) => {
    expect(jugadorTras(item)).toEqual({ ...inicial, bolsa: { ...inicial.bolsa, [item]: inicial.bolsa[item] + 1 } });
  });

  test('L1: llaveFantasma: +1, aunque no se tenga ninguna', () => {
    expect(jugadorTras('llaveFantasma').bolsa).toEqual({ ...inicial.bolsa, llaveFantasma: 1 });
  });

  test.each([['bomba', 2], ['muro', 2], ['muroGrande', 1]] as const)('%s: deja la energía en %i', (item, energia) => {
    expect(jugadorTras(item)).toEqual({ ...inicial, energia });
  });

  test('clavos: -1 llanta, mínimo 0', () => {
    expect(jugadorTras('clavos')).toEqual({ ...inicial, bolsa: { ...inicial.bolsa, llanta: 3 } });
    expect(jugadorTras('clavos', { bolsa: { llanta: 0 } }).bolsa.llanta).toBe(0);
  });

  test.each([[0, 0], [3000, 0], [20_000, 15_000]])('peaje con %i de dinero: deja %i y permite pasar', (antes, despues) => {
    expect(jugadorTras('peaje', { dinero: antes })).toEqual({ ...inicial, dinero: despues });
  });

  test('robaObjetos quita solo lo ganado en el nivel, contador por contador, menos la llave normal y las llantas', () => {
    const antes = { dinero: 700, bolsa: { salto: 2, escudo: 1, sierra: 3, tnt: 4, llaveN: 1, llaveFantasma: 2 } };
    const c = conductor(
      recta('moneda', 'salto', 'escudo', 'sierra', 'tnt', 'clavos', 'llanta', 'llaveN', 'llaveFantasma', 'robaObjetos'),
      antes,
    );

    // Sin la llave, el nivel podría quedarse sin salida. Las llantas van puestas en el carro.
    const bolsa = { ...inicial.bolsa, ...antes.bolsa, llaveN: 2, llanta: 4 };
    expect(cruzar(c).estado.jugador).toEqual({ ...inicial, dinero: 700, bolsa });
  });

  test('L2: robaObjetos sin haber ganado nada no regala ni quita', () => {
    expect(jugadorTras('robaObjetos', { dinero: 5 })).toEqual({ ...inicial, dinero: 5 });
  });

  test('robaObjetos no baja de 0 lo que ya se gastó, ni roba dos veces lo mismo', () => {
    const gastado = conductor(recta('moneda', 'peaje', 'salto', undefined, 'robaObjetos', 'moneda', 'robaObjetos'), { dinero: 100 });
    gastado.hastaPista('E', 4, 0);
    gastado.usarItem('salto', 'E');
    gastado.aterrizar();
    cruzar(gastado);

    // 100 + 10.000 - 5.000 - 10.000 = 0; y luego +10.000 - 10.000.
    expect(gastado.estado.jugador).toEqual(inicial);
  });

  test('el ladrón no se lleva el escudo encendido, que ya está gastado, y sigue protegiendo', () => {
    const c = conductor(recta('escudo', 'robaObjetos', 'muro')).hastaPista('E', 2, 0);
    c.usarItem('escudo');
    expect(c.estado.jugador.bolsa.escudo).toBe(0);
    cruzar(c);

    expect(c.tipos()).toContain('robado');
    expect(c.tipos()).toContain('escudoGastado');
    expect(c.estado.jugador).toMatchObject({ energia: 3, bolsa: { escudo: 0 } });
  });

  test('un abismo mata aunque haya un escudo encendido', () => {
    const pistas = [pista(0, 0, 'E'), pista(1, 0, 'NSEO', { tipo: 'abismo' })];
    const c = conductor(pistas, { bolsa: { escudo: 1 } });
    c.usarItem('escudo');
    c.hasta('E', () => muerto(c.estado));

    expect(c.estado.jugador).toMatchObject({ energia: 3, bolsa: { escudo: 0 } });
    expect(c.tipos()).toEqual(['escudo', 'itemUsado', 'muerte']);
  });

  test('jefe1 y las bocas de túnel no se recogen', () => {
    const c = cruzar(conductor(recta('jefe1', 'tunelSalida')));

    expect(c.tipos()).not.toContain('itemRecogido');
    expect(c.estado.itemsGastados).toEqual({});
  });
});

describe('recoger', () => {
  test('se recoge al tocar el centro de la pista, una sola vez', () => {
    const c = conductor(recta('moneda')).hasta('E', (c) => c.eventos.length > 0);
    expect(c.eventos).toEqual([{ tipo: 'itemRecogido', item: 'moneda', x: 150, y: 50 }]);
    expect(c.local(1, 0).x).toBeGreaterThan(10);
    expect(c.local(1, 0).x).toBeLessThanOrEqual(10 + V);

    for (const lado of ['E', 'O', 'E']) c.mover(lado, 60);
    expect(c.estado.jugador.dinero).toBe(10_000);
    expect(c.estado.itemsGastados).toEqual({ 1: 'usado' });
  });

  test('durante un vuelo no se recoge nada, y al aterrizar encima sí', () => {
    // Con la flecha no se puede volver: hacia atrás, el salto no se puede alargar para librar el muro (5.6).
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'muro', flechas: ['O'] }), pista(2, 0, 'O')], { bolsa: { salto: 2 } }).hasta('E', (c) => c.local(1, 0).x > 10 - V);
    expect(c.eventos).toEqual([]);
    c.usarItem('salto', 'E');
    while (c.estado.vuelo) {
      expect(c.estado.jugador.energia).toBe(3);
      c.paso();
    }
    c.mover('E', 10);
    expect(c.estado.jugador.energia).toBe(3); // lo ha pasado por encima

    c.usarItem('salto', 'O');
    c.aterrizar();
    c.mover('O', 1);
    expect(c.local(1, 0).x).toBeGreaterThanOrEqual(30);
    expect(c.estado.jugador.energia).toBe(2);
  });
});

describe('maletero', () => {
  const con = (maletero: number, bolsa: Cambios['bolsa'] = {}): Cambios => ({ bolsa, vehiculo: { ...VEHICULO_V1, maletero } });
  const QUE_OCUPA = ['salto', 'escudo', 'sierra', 'tnt'] as const;

  test.each(QUE_OCUPA)('%s: caben 3 en el coche inicial, y el cuarto se queda en la pista', (item) => {
    const c = cruzar(conductor(recta(item, item, item, item)));
    expect(c.estado.jugador.bolsa[item]).toBe(3);
    expect(c.estado.itemsGastados).toEqual({ 1: 'usado', 2: 'usado', 3: 'usado' });
    expect(c.estado.hallados).toEqual({ [item]: 3 });
    expect(c.eventos.filter((e) => e.tipo === 'noCabe')).toEqual([{ tipo: 'noCabe', item, lleva: 3 }]);
  });

  test('cada cosa tiene su sitio: estar lleno de una no quita el de las demás', () => {
    const c = cruzar(conductor(recta(...QUE_OCUPA, 'salto'), con(1)));
    expect(c.estado.jugador.bolsa).toMatchObject({ salto: 1, escudo: 1, sierra: 1, tnt: 1 });
    expect(veces(c, 'noCabe')).toBe(1);
  });

  test('las llaves no ocupan', () => {
    const c = cruzar(conductor(recta('llaveN', 'llaveN', 'llaveFantasma', 'llaveFantasma'), con(1)));
    expect(c.estado.jugador.bolsa).toMatchObject({ llaveN: 2, llaveFantasma: 2 });
  });

  test('se vuelve por lo que se dejó en cuanto hay sitio', () => {
    const c = conductor(recta('sierra', 'sierra'), con(1)).hastaPista('E', 3, 0);
    expect(c.estado.itemsGastados).toEqual({ 1: 'usado' });
    c.usarItem('sierra', 'E');
    c.hastaPista('O', 1, 0);
    expect(c.estado.jugador.bolsa.sierra).toBe(1);
    expect(c.estado.itemsGastados[2]).toBe('usado');
  });

  test('quedarse encima no lo repite, y hacer sitio ahí mismo lo recoge', () => {
    const c = conductor(recta('tnt'), con(1, { tnt: 1 }));
    c.hasta('E', () => c.local(1, 0).x >= 40).mover('', 60);
    expect(veces(c, 'noCabe')).toBe(1);
    c.usarItem('tnt');
    c.paso();
    expect(c.estado.jugador.bolsa.tnt).toBe(1);
    expect(c.estado.itemsGastados[1]).toBe('usado');
  });

  test('quien entra con más de lo que cabe no pierde nada: solo no coge más', () => {
    const c = cruzar(conductor(recta('escudo'), con(3, { escudo: 5 })));
    expect(c.estado.jugador.bolsa.escudo).toBe(5);
    expect(c.estado.itemsGastados).toEqual({});
  });

  test('un secreto se encuentra aunque no quepa', () => {
    const c = cruzar(conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'tnt', itemSecreto: true }), pista(2, 0, 'O')], con(3, { tnt: 3 })));
    expect(c.estado.itemsSecretos).toEqual([1]);
    expect(c.estado.itemsGastados).toEqual({});
  });
});

describe('reparación', () => {
  const con = (energia: number): Conductor => new Conductor(nivel(recta('reparacion')), { ...jugadorInicial(), energia });

  test.each([[1, 3, 2], [2, 3, 1]])('con %i de energía queda en %i: se usa al tocarla, y no va a la bolsa', (energia, queda, cantidad) => {
    const c = cruzar(con(energia));
    expect(c.estado.jugador).toEqual({ ...jugadorInicial(), energia: queda });
    expect(c.estado.itemsGastados[1]).toBe('usado');
    expect(c.eventos).toContainEqual(expect.objectContaining({ tipo: 'itemRecogido', item: 'reparacion', cantidad }));
    expect(c.estado.hallados).toEqual({});
  });

  test('con el carro entero se queda en la pista, y sirve al volver con un golpe', () => {
    const c = conductor(recta('reparacion', 'bomba'));
    c.hasta('E', () => c.tipos().includes('golpe'));
    expect(c.estado.jugador.energia).toBe(2);
    expect(veces(c, 'noCabe')).toBe(1);
    c.hastaPista('O', 0, 0);
    expect(c.estado.jugador.energia).toBe(3);
    expect(c.estado.itemsGastados[1]).toBe('usado');
  });

  test('un coche con más energía recupera lo mismo', () => {
    const c = cruzar(new Conductor(nivel(recta('reparacion')), { ...jugadorInicial({}, { ...VEHICULO_V1, energiaMax: 5 }), energia: 1 }));
    expect(c.estado.jugador.energia).toBe(3);
  });
});

describe('llantas', () => {
  const velocidad = (c: Conductor): number => {
    const { x } = c.estado.carro;
    c.paso({ dx: -1 });
    return ((x - c.estado.carro.x) * 60) / 188;
  };

  test('cada una que falta quita un 10 %, y sin ninguna queda el 60 %', () => {
    for (const [llanta, parte] of [[4, 1], [3, 0.9], [2, 0.8], [1, 0.7], [0, 0.6]] as const) {
      expect(velocidad(conductor([pista(0, 0, 'EO')], { bolsa: { llanta } })), `${llanta} llantas`).toBeCloseTo(parte);
    }
  });

  test('no se pueden llevar más que las del vehículo: con todas puestas, la de la pista se queda ahí, y sirve si luego se pincha', () => {
    expect(jugadorInicial({ llanta: 9 }).bolsa.llanta).toBe(4);
    expect(jugadorInicial({}, { ...VEHICULO_V1, llantas: 6 }).bolsa.llanta).toBe(6);
    const c = conductor(recta('llanta', 'clavos'));
    c.hastaPista('E', 2, 0);
    expect(c.estado.jugador.bolsa.llanta).toBe(4);
    expect(c.estado.itemsGastados).toEqual({});
    expect(c.estado.hallados).toEqual({});
    expect(veces(c, 'noCabe')).toBe(1);
    c.hasta('E', () => c.tipos().includes('pinchazo'));
    expect(c.estado.jugador.bolsa.llanta).toBe(3);
    c.hastaPista('O', 0, 0);
    expect(c.estado.jugador.bolsa.llanta).toBe(4);
    expect(c.estado.itemsGastados[1]).toBe('usado');
    expect(c.estado.hallados).toEqual({ llanta: 1 });
    expect(veces(c, 'noCabe')).toBe(1);
  });

  test('si la llanta es un secreto, pasar por ella lo encuentra aunque no quepa', () => {
    const c = cruzar(conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'llanta', itemSecreto: true }), pista(2, 0, 'O')]));
    expect(c.estado.itemsSecretos).toEqual([1]);
    expect(c.estado.itemsGastados).toEqual({});
  });

  test('pinchar frena desde ese momento, y otra nueva lo arregla', () => {
    const pinchazos = (c: Conductor) => c.eventos.filter((e) => e.tipo === 'pinchazo');
    const c = cruzar(conductor(recta('clavos', 'clavos', 'llanta')));
    expect(pinchazos(c)).toEqual([{ tipo: 'pinchazo', perdidas: 1 }, { tipo: 'pinchazo', perdidas: 1 }]);
    expect(c.estado.jugador.bolsa.llanta).toBe(3);
    expect(velocidad(c)).toBeCloseTo(0.9);

    const sinNinguna = cruzar(conductor(recta('clavos'), { bolsa: { llanta: 0 } }));
    expect(pinchazos(sinNinguna)).toEqual([{ tipo: 'pinchazo', perdidas: 0 }]);
    expect(velocidad(sinNinguna)).toBeCloseTo(0.6);
  });

  test('el salto llega igual de lejos con las llantas pinchadas', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'O')], { bolsa: { salto: 1, llanta: 0 } });
    const { x } = c.estado.carro;
    c.usar('E');
    expect(c.aterrizar()).toBe(45);
    expect(c.estado.carro.x).toBe(x + 70);
  });
});

describe('items permanentes', () => {
  /** Los clavos y el peaje son del bloque 2; se sale al 3 y se vuelve. */
  const IDA = [
    pista(0, 0, 'E'),
    pista(1, 0, 'EO', { bloque: '2', item: 'clavos' }),
    pista(2, 0, 'EO', { bloque: '2', item: 'peaje' }),
    pista(3, 0, 'EO', { bloque: '2', item: 'moneda' }),
    pista(4, 0, 'SO', { bloque: '3' }),
    pista(4, 1, 'NO', { bloque: '3' }),
    pista(3, 1, 'EO', { bloque: '3' }),
    pista(2, 1, 'EO', { bloque: '3' }),
    pista(1, 1, 'EO', { bloque: '3' }),
    pista(0, 1, 'NE', { bloque: '3' }),
  ];
  const ANILLO = IDA.map((p) => (p.x === 0 && p.y === 0 ? pista(0, 0, 'SE') : p));

  test('dentro de la misma visita no se repiten', () => {
    const c = conductor(IDA, { dinero: 20_000 }).hastaPista('E', 3, 0);
    c.hastaPista('O', 1, 0).mover('O', 40).hastaPista('E', 3, 0);

    expect(c.estado.jugador).toMatchObject({ dinero: 15_000, bolsa: { llanta: 3 } });
  });

  test('se rearman al volver a activar su bloque; los demás, no', () => {
    const c = conductor(ANILLO, { dinero: 20_000 });
    const vuelta = () =>
      c.hastaPista('E', 4, 0).hastaPista('SE', 4, 1).hastaPista('OS', 0, 1).hastaPista('NO', 0, 0).hastaPista('EN', 1, 0);
    vuelta();
    expect(c.estado.itemsGastados).toEqual({ 3: 'usado' });
    vuelta();

    expect(c.estado.jugador).toMatchObject({ dinero: 20_000 - 2 * 5000 + 10_000, bolsa: { llanta: 2 } });
  });

  test('entrando por una flecha también actúan una sola vez', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2', flechas: ['O'], item: 'clavos' }), pista(2, 0, 'O', { bloque: '2' })]);
    cruzar(c);

    expect(veces(c, 'itemRecogido')).toBe(1);
    expect(c.estado.jugador.bolsa.llanta).toBe(3);
  });
});

describe('escudo', () => {
  test('se gasta al encenderlo, y con él encendido ni se apaga ni se gasta otro', () => {
    const c = conductor(recta(), { bolsa: { escudo: 2 } });
    c.usarItem('escudo');
    expect(c.estado).toMatchObject({ escudoActivo: true, jugador: { bolsa: { escudo: 1 } } });
    expect(c.usar()).toEqual([{ tipo: 'escudoBloqueado', por: 'encendido' }]);
    expect(c.estado).toMatchObject({ escudoActivo: true, jugador: { bolsa: { escudo: 1 } } });
  });

  test('si nada lo golpea dura 20 segundos justos; vencido es como gastado: 3 segundos hasta poder encender otro', () => {
    const c = conductor(recta(), { bolsa: { escudo: 2 } });
    c.usarItem('escudo');
    c.mover('', pasos(20_000) - 1);
    expect(c.estado.escudoActivo).toBe(true);
    expect(c.paso()).toEqual([{ tipo: 'escudo', encendido: false }]);
    expect(c.estado).toMatchObject({ escudoActivo: false, jugador: { energia: 3, bolsa: { escudo: 1 } } });
    for (let n = 1; n < pasos(3000); n++) expect(c.usar(), `${n}`).toEqual([{ tipo: 'escudoBloqueado', por: 'espera' }]);
    expect(c.usar()).toEqual([{ tipo: 'escudo', encendido: true }, { tipo: 'itemUsado', item: 'escudo' }]);
    expect(c.estado).toMatchObject({ escudoActivo: true, jugador: { bolsa: { escudo: 0 } } });
  });

  test('gastado por un golpe también hay que esperar, y mientras tanto no protege', () => {
    const c = conductor(recta('muro', 'muro'), { bolsa: { escudo: 2 } });
    c.usarItem('escudo');
    c.hasta('E', () => c.tipos().includes('escudoGastado'));
    expect(c.estado.escudoListoEn).toBe(c.estado.paso + pasos(3000));
    expect(c.usar()).toContainEqual({ tipo: 'escudoBloqueado', por: 'espera' });
    cruzar(c);
    expect(c.estado.jugador).toMatchObject({ energia: 2, bolsa: { escudo: 1 } });
  });

  test('sin escudos no se enciende', () => {
    const c = conductor(recta());
    c.usarItem('escudo');

    expect(c.estado.escudoActivo).toBe(false);
  });

  test('absorbe un golpe entero, se gasta uno y se apaga', () => {
    const c = conductor(recta('muroGrande', 'muro'), { bolsa: { escudo: 2 } });
    c.usarItem('escudo');
    c.hastaPista('E', 2, 0);
    expect(c.estado.jugador).toMatchObject({ energia: 3, bolsa: { escudo: 1 } });
    expect(c.estado.escudoActivo).toBe(false);
    cruzar(c);

    expect(c.estado.jugador).toMatchObject({ energia: 2, bolsa: { escudo: 1 } });
    expect(c.tipos()).toEqual(['escudo', 'itemUsado', 'itemRecogido', 'escudoGastado', 'itemRecogido', 'golpe']);
  });
});

describe('muerte y reaparición (6.3)', () => {
  const MORTAL = recta('moneda', 'muroGrande', 'muro', 'salto');
  /** Espera a que termine la pausa. Devuelve los pasos que ha durado. */
  const esperar = (c: Conductor): number => {
    let n = 0;
    for (; muerto(c.estado) && !c.estado.fin; n++) c.paso({ dx: 1, mira: 'E', usarItem: true });
    return n;
  };
  const morir = (c: Conductor): Conductor => c.hasta('E', () => muerto(c.estado));

  test('sin energía: pausa, una vida menos, y vuelta al inicio con energía y llantas completas', () => {
    const c = morir(conductor(MORTAL, { bolsa: { llanta: 1, sierra: 1 } }));
    expect(c.estado.jugador).toMatchObject({ energia: 0, vidas: 3 });
    const { x, y } = c.estado.carro;
    c.paso({ dx: 1 });
    expect(c.estado.carro).toMatchObject({ x, y });
    expect(1 + esperar(c)).toBe(60);

    expect(c.estado.jugador).toMatchObject({ energia: 3, vidas: 2, dinero: 10_000, bolsa: { llanta: 4, sierra: 1 } });
    expect(c.estado.carro).toMatchObject({ x: 40, y: 40, previa: { x: 40, y: 40 } });
    expect(c.estado).toMatchObject({ actual: 0, fase: 'activo', puerta: null, vuelo: null, fin: null });
    expect(c.tipos().slice(-3)).toEqual(['golpe', 'muerte', 'reaparicion']);
  });

  test('los items recogidos no vuelven', () => {
    const c = morir(conductor(MORTAL));
    esperar(c);
    cruzar(c);

    expect(c.estado.jugador).toMatchObject({ energia: 3, vidas: 2, dinero: 10_000, bolsa: { salto: 1 } });
  });

  test('conserva los bloques descubiertos, los túneles abiertos y los puentes rotos, y activa el inicio sin puerta', () => {
    const pistas = [
      pista(0, 0, 'EO', { item: 'clavos' }),
      pista(1, 0, 'NSEO', { tipo: 'puente', tablero: 'H', bloque: '2' }),
      pista(1, 1, 'NE', { bloque: '2' }),
      ...eureka(2, 1, { bloque: '3' }).map((p) => (p.item === 'pasarNivel' ? { ...p, tipo: 'abismo' as const, item: undefined } : p)),
    ];
    const c = conductor(pistas, { bolsa: { sierra: 1, llaveN: 1 } }).hastaPista('E', 1, 0);
    c.usarItem('sierra');
    c.hasta('E', () => c.estado.puentesRotos.length > 0).hastaPista('S', 1, 1).hastaPista('ES', 2, 1);
    c.hasta('E', () => c.local(2, 1).x >= 30);
    c.usarItem('llaveN');
    expect(c.estado.puerta).not.toBeNull();
    expect(c.estado.itemsGastados).toEqual({ 0: 'usado' });
    morir(c);
    esperar(c);

    expect(c.estado).toMatchObject({ bloqueActivo: '1', puerta: null, ejePuente: null, puentesRotos: [1], tunelesAbiertos: [3] });
    expect(c.estado.descubiertos).toEqual(['1', '2', '3']);
    expect(c.estado.itemsGastados).toEqual({}); // los clavos del inicio se rearman
  });

  test('con 3 vidas se juega 4 veces; después, GAME OVER', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'NSEO', { tipo: 'agua' })]);
    for (const vidas of [2, 1, 0]) {
      morir(c);
      esperar(c);
      expect(c.estado.jugador.vidas).toBe(vidas);
    }
    morir(c);
    expect(c.estado.fin).toBeNull(); // también aquí hay pausa
    esperar(c);

    expect(c.estado).toMatchObject({ fin: 'gameOver', jugador: { vidas: 0 } });
    expect(veces(c, 'gameOver')).toBe(1);
    const { paso } = c.estado;
    expect(c.mover('E', 5).estado.paso).toBe(paso);
  });

  test('morir apaga la sierra; el escudo encendido sigue, con su tiempo corriendo', () => {
    const c = conductor(recta('muro', 'abismo'), { bolsa: { sierra: 1, escudo: 1 } });
    // `abismo` como item no existe en los niveles, pero la tabla le da el mismo efecto.
    c.hasta('E', (c) => c.estado.jugador.energia === 2).mover('E', 25);
    c.usarItem('escudo');
    c.usarItem('sierra');
    morir(c);
    expect(sierraActiva(c.estado)).toBe(false);
    esperar(c);

    expect(c.estado.escudoActivo).toBe(true);
  });

  test('al morir se vuelve con las cuatro llantas, y robaObjetos no quita ninguna, tampoco la que arregla un pinchazo', () => {
    const c = conductor(recta('clavos', 'muroGrande', 'muro', 'robaObjetos'));
    morir(c);
    expect(c.estado.jugador.bolsa.llanta).toBe(3);
    esperar(c);
    expect(c.estado.jugador.bolsa.llanta).toBe(4);
    cruzar(c);
    expect(c.estado.jugador.bolsa.llanta).toBe(3); // solo la de las púas, que han vuelto a salir

    const arreglado = cruzar(conductor(recta('clavos', 'llanta', 'moneda', 'robaObjetos')));
    expect(arreglado.estado.jugador).toMatchObject({ dinero: 0, bolsa: { llanta: 4 } });
    expect(arreglado.eventos.find((e) => e.tipo === 'robado')).toEqual({ tipo: 'robado', dinero: 10_000, items: {} });
  });

  test('el abismo en el que cae queda visto, aunque su bloque siga sin descubrir', () => {
    const c = new Conductor({ ...original('n1'), inicio: { x: 7, y: 31 } });
    c.hasta('N', () => muerto(c.estado));
    const abismo = c.laberinto.en(7, 30)!;

    expect(c.estado.huecosVistos).toEqual([abismo]);
    expect(c.estado.descubiertos).not.toContain(c.nivel.pistas[abismo]!.bloque);
    esperar(c);
    expect(c.estado.huecosVistos).toEqual([abismo]);
  });

  test('caer fuera de las pistas mata igual', () => {
    const c = conductor([pista(0, 0, 'EO', { tipo: 'rampa', rampa: 'E' })]);
    morir(c);
    esperar(c);

    expect(c.estado).toMatchObject({ actual: 0, fin: null, jugador: { vidas: 2 }, huecosVistos: [] });
  });
});

test('cada contador se corresponde con su item', () => {
  const contables: ItemContable[] = ['salto', 'escudo', 'sierra', 'tnt', 'llanta', 'llaveN', 'llaveFantasma'];
  const c = cruzar(conductor(recta('clavos', ...contables, 'moneda')));

  expect(c.estado.ganado).toEqual({ dinero: 10_000, salto: 1, escudo: 1, sierra: 1, tnt: 1, llanta: 1, llaveN: 1, llaveFantasma: 1 });
});

describe('sierra contra obstáculos (T4.2)', () => {
  const ROMPIBLES: readonly ItemId[] = ['bomba', 'muro', 'muroGrande', 'clavos', 'peaje'];
  /** Enciende la sierra justo antes de entrar en (1,0), la pista del item, y la cruza. */
  const cortar = (item: ItemId, velocidad = 188): Conductor => {
    const c = conductor(recta(item), {
      dinero: 20_000,
      bolsa: { sierra: 2 },
      vehiculo: { ...jugadorInicial().vehiculo, velocidad },
    });
    c.usarItem('sierra', 'E');
    return cruzar(c);
  };

  test.each(ROMPIBLES)('destruye %s sin que llegue a actuar, y se apaga', (item) => {
    for (const velocidad of [60, 188, 600, 1500]) {
      const c = cortar(item, velocidad);

      expect(c.estado.jugador).toMatchObject({ energia: 3, dinero: 20_000, bolsa: { llanta: 4, sierra: 1 } });
      expect(c.eventos).toEqual([
        { tipo: 'itemUsado', item: 'sierra' },
        { tipo: 'itemDestruido', item, x: 150, y: 50 },
      ]);
      expect(c.estado.itemsGastados).toEqual({ 1: 'destruido' });
      expect(sierraActiva(c.estado)).toBe(false);
    }
  });

  test.each(['moneda', 'diamante', 'salto', 'llaveN', 'robaObjetos', 'escudo'] as const)('%s se recoge, no se destruye', (item) => {
    const c = cortar(item);

    expect(c.tipos()).toEqual(['itemUsado', 'itemRecogido', ...(item === 'robaObjetos' ? ['robado'] : [])]);
    expect(sierraActiva(c.estado)).toBe(true);
  });

  test('una sierra rompe un solo obstáculo; el siguiente golpea', () => {
    const c = conductor(recta('muro', 'muro'), { bolsa: { sierra: 1 } });
    c.usarItem('sierra', 'E');
    cruzar(c);

    expect(c.estado.jugador.energia).toBe(2);
  });

  test('con la sierra ya apagada, el muro golpea', () => {
    const c = conductor(recta('muro'), { bolsa: { sierra: 1 } });
    c.usarItem('sierra', 'E');
    for (let n = 0; n < 90; n++) c.paso();
    cruzar(c);

    expect(c.estado.jugador.energia).toBe(2);
  });

  test('corta mirando en cualquier dirección, también en diagonal', () => {
    for (const [lados, x, y] of [['N', 1, 0], ['S', 1, 2], ['E', 2, 1], ['O', 0, 1]] as const) {
      for (const de of ['', lados === 'N' || lados === 'S' ? 'E' : 'S']) {
        const pistas = [pista(1, 1, lados), pista(x, y, 'NSEO', { item: 'muroGrande' })];
        const c = conductor(pistas, { bolsa: { sierra: 1 } }, { inicio: { x: 1, y: 1 } });
        c.usarItem('sierra', lados);
        c.mover(lados + de, 60);

        expect(c.estado.itemsGastados, lados + de).toEqual({ 1: 'destruido' });
        expect(c.estado.jugador.energia).toBe(3);
      }
    }
  });

  test('lo permanente que destruyó vuelve al activarse otra vez su bloque', () => {
    const c = conductor([
      pista(0, 0, 'E'),
      pista(1, 0, 'EO', { bloque: '2', item: 'clavos' }),
      pista(2, 0, 'EO', { bloque: '3', item: 'muroGrande' }),
      pista(3, 0, 'EO', { bloque: '3', item: 'muro' }),
    ], { bolsa: { sierra: 1 } });
    c.usarItem('sierra', 'E');
    c.hastaPista('E', 2, 0);
    expect(c.estado.itemsGastados).toEqual({ 1: 'destruido' });
    c.hasta('E', () => muerto(c.estado)).mover('', 60);
    c.hastaPista('E', 1, 0);
    expect(c.estado.itemsGastados[1]).toBeUndefined();
    c.hastaPista('E', 2, 0);

    expect(c.estado.jugador.bolsa.llanta).toBe(3);
  });
});
