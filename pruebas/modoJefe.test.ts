// Modo jefe (plan, T5.5 y 5.14): dormido hasta que se llega a su bloque, tres fases y armas que reaparecen.
import { describe, expect, test } from 'vitest';
import { analizar } from '../src/nucleo/analisis.ts';
import { leerNivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial, type Carga, type Disparo, type Evento, type Jugador } from '../src/nucleo/sim/estado.ts';
import { faseDe } from '../src/nucleo/sim/jefe.ts';
import { hayMecha } from '../src/nucleo/sim/proyectiles.ts';
import { pelear } from './botJefe.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';
import pruebaJefe from '../src/datos/niveles/prueba-jefe.json';

/** Un pasillo: dos pistas del bloque 1, la arena de (2,0) a (6,0), con el jefe en (6,0), y se puede volver por abajo. */
const PASILLO = (item?: PistaNivel['item'], flechas: PistaNivel['flechas'] = []): PistaNivel[] => [
  pista(0, 0, 'SE'), pista(1, 0, 'EO'),
  pista(2, 0, 'EO', { bloque: '2', flechas }), pista(3, 0, 'SEO', { bloque: '2', ...(item && { item }) }), pista(4, 0, 'EO', { bloque: '2' }),
  pista(5, 0, 'EO', { bloque: '2' }), pista(6, 0, 'O', { bloque: '2', item: 'jefe1' }),
  pista(3, 1, 'NO', { bloque: '3' }), pista(2, 1, 'EO', { bloque: '3' }), pista(1, 1, 'EO', { bloque: '3' }), pista(0, 1, 'NE', { bloque: '3' }),
];
const conductor = (pistas: PistaNivel[], bolsa: Partial<Jugador['bolsa']> = {}, resto: Partial<Jugador> = {}): Conductor => new Conductor(nivel(pistas), { ...jugadorInicial(bolsa), ...resto });
const jefe = (c: Conductor) => c.mundo.estado.jefes[0]!;
const de = <T extends Evento['tipo']>(c: Conductor, tipo: T) => c.eventos.filter((e): e is Extract<Evento, { tipo: T }> => e.tipo === tipo);
/** Sale de la arena por la bajada de (3, 0). */
const bajar = (c: Conductor): Conductor => c.hasta(c.local(3, 0).x < 40 ? 'E' : 'O', () => Math.abs(c.local(3, 0).x - 40) < 8).hastaPista('S', 3, 1);
/** Una explosión activa justo encima del jefe. */
const explotar = (c: Conductor): void => {
  const { paso } = c.estado;
  const carga: Carga = { tipo: 'tnt', x: jefe(c).x + 20, y: jefe(c).y + 20, radio: 22, puestoEn: paso, explotaEn: paso, acabaEn: paso + 20, haDaniado: true, jefesHeridos: [], apagadoEn: null, vivo: true };
  c.mundo.estado.proyectiles.push(carga);
};

describe('dormido', () => {
  test('no se mueve, no ataca, no se le puede herir ni dice nada, por mucho que se espere', () => {
    const c = conductor(PASILLO());
    const antes = JSON.stringify(jefe(c));
    c.hastaPista('E', 1, 0).mover('', 2000);
    explotar(c);
    c.mover('', 30);

    expect(JSON.stringify(jefe(c))).toBe(antes);
    expect(c.eventos).toEqual([]);
  });

  test('despierta al entrar en su bloque: 72 pasos de presentación en los que no hace nada ni se le hiere', () => {
    const c = conductor(PASILLO()).hastaPista('E', 2, 0);
    expect(de(c, 'jefeDespierta')).toMatchObject([{ casa: 6, primera: true }]);
    explotar(c);
    c.mover('', 71);
    expect(jefe(c)).toMatchObject({ modo: 'entrando', x: 630, vida: 4 });
    c.paso();

    expect(jefe(c).modo).toBe('despierto');
    expect(jefe(c).x).toBeLessThan(630);
    expect(jefe(c).laserEn).toBe(c.estado.paso + 192);
  });

  test('tras una flecha, no empieza hasta que el bloque se descubre', () => {
    const c = conductor(PASILLO(undefined, ['O'])).hastaPista('E', 2, 0);
    expect(c.estado.fase).toBe('entrando');
    expect(jefe(c).modo).toBe('dormido');
    c.hasta('E', () => c.estado.fase === 'activo');

    expect(jefe(c).modo).toBe('entrando');
  });
});

describe('la arena', () => {
  test('al irse el carro vuelve a su casilla dormido, con la vida que le queda; al volver continúa sin la presentación entera', () => {
    const c = conductor(PASILLO(), {}, { energia: 1000 }).hastaPista('E', 3, 0);
    c.mover('', 90);
    jefe(c).vida = 3;
    bajar(c);
    expect(de(c, 'jefeDuerme')).toHaveLength(1);
    expect(jefe(c)).toMatchObject({ modo: 'dormido', x: 630, vida: 3 });
    c.mover('', 600);
    expect(jefe(c)).toMatchObject({ modo: 'dormido', x: 630, vida: 3 });
    c.hastaPista('OS', 0, 1).hastaPista('NO', 0, 0).hastaPista('EN', 2, 0);
    expect(de(c, 'jefeDespierta').map((e) => e.primera)).toEqual([true, false]);
    c.mover('', 30);

    expect(jefe(c)).toMatchObject({ modo: 'despierto', vida: 3 });
  });

  test('no sale de su bloque aunque el carro esté pegado al borde', () => {
    const c = conductor(PASILLO(), {}, { energia: 1e6 }).hastaPista('E', 2, 0);
    for (let n = 0; n < 1500; n++) {
      c.paso();
      expect(jefe(c).x).toBeGreaterThanOrEqual(230 - 1e-6);
    }
    expect(jefe(c)).toMatchObject({ pista: 2, destino: null }); // ha llegado hasta el borde
  });

  test('morir también lo duerme, y al reaparecer fuera sigue dormido', () => {
    const c = conductor(PASILLO(), { tnt: 1 }, { energia: 1 }).hastaPista('E', 3, 0);
    c.usarItem('tnt');
    c.hasta('', () => c.estado.reapareceEn !== null);
    c.hasta('', () => c.estado.reapareceEn === null);
    c.mover('', 200);

    expect(jefe(c)).toMatchObject({ modo: 'dormido', x: 630, presentado: true });
  });

  test('dos arenas: solo despierta el de la que se pisa', () => {
    const c = conductor([...PASILLO().slice(0, 7), pista(0, 1, 'NS', { bloque: '9' }), pista(0, 2, 'N', { bloque: '9', item: 'jefe1' })].map((p) => (p.x === 0 && p.y === 0 ? pista(0, 0, 'SE') : p)));
    const modos = () => c.estado.jefes.map((j) => j.modo);
    c.hastaPista('S', 0, 1);

    expect(modos()).toEqual(['dormido', 'entrando']);
  });
});

test('las tres fases cambian justo en el golpe que toca, y lo pendiente se adelanta', () => {
  const c = conductor(PASILLO(), {}, { energia: 1e6 }).hastaPista('E', 2, 0);
  c.mover('', 72);
  const herida = (): string[] => {
    jefe(c).invulnerableHasta = 0;
    const n = c.eventos.length;
    explotar(c);
    c.paso();
    return c.eventos.slice(n).flatMap((e) => (e.tipo === 'jefeHerido' ? `vida ${e.vida}` : e.tipo === 'jefeFase' ? `fase ${e.fase}` : []));
  };
  expect([4, 3, 2, 1].map((vida) => faseDe({ vida }))).toEqual([0, 0, 1, 2]);
  expect(herida()).toEqual(['vida 3']);
  Object.assign(jefe(c), { laserEn: 1e9, bolaFuegoEn: 1e9, morteroEn: 1e9 });
  expect(herida()).toEqual(['vida 2', 'fase 1']);
  const { paso } = c.estado;
  expect(jefe(c).laserEn).toBe(paso + 120);
  expect(jefe(c).bolaFuegoEn).toBeLessThanOrEqual(paso + 336);
  expect(jefe(c).morteroEn).toBeLessThanOrEqual(paso + 192);

  expect(herida()).toEqual(['vida 1', 'fase 2']);
  expect(jefe(c).laserEn).toBe(paso + 1 + 66);
});

describe('al caer el último jefe', () => {
  /** Encima del carro, de todo: un aviso y un fuego de mortero, una TNT encendida, un láser y una bola. */
  const llenar = (c: Conductor): void => {
    const { estado } = c.mundo;
    const { paso, carro } = estado;
    const carga = (tipo: Carga['tipo'], explotaEn: number): Carga => ({ tipo, x: carro.x + 10, y: carro.y + 10, radio: 22, puestoEn: paso - 60, explotaEn, acabaEn: explotaEn + 60, haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true });
    const disparo = (tipo: Disparo['tipo']): Disparo => ({ tipo, x: carro.x - 20, y: carro.y, w: 20, h: 20, previa: { x: carro.x - 20, y: carro.y }, vx: 4.7, vy: 0, haDaniado: false, apagadoEn: null, vivo: true });
    estado.proyectiles.push(carga('mortero', paso + 5), carga('mortero', paso - 1), carga('tnt', paso + 9), disparo('laser'), disparo('bolaFuego'));
  };
  const enPelea = (pistas = PASILLO()): Conductor => {
    const c = conductor(pistas, {}, { energia: 9 }).hastaPista('E', 3, 0);
    c.hasta('', () => c.mundo.estado.jefes.every((j) => j.modo === 'despierto'));
    c.mundo.estado.proyectiles = [];
    for (const j of c.mundo.estado.jefes) Object.assign(j, { vida: 1, laserEn: 1e9, bolaFuegoEn: 1e9, morteroEn: 1e9 });
    return c;
  };

  test('lo que quede suyo en el aire o ardiendo ya no estalla ni daña, y se deshace en 700 ms; la TNT del jugador sigue su curso', () => {
    const c = enPelea();
    explotar(c);
    llenar(c);
    const antes = c.eventos.length;
    c.paso();
    expect(c.eventos.slice(antes).map((e) => e.tipo)).toEqual(['jefeDerrotado', 'proyectilesApagados']);
    expect(c.estado.proyectiles).toHaveLength(6);
    for (const p of c.estado.proyectiles) expect(p.apagadoEn).toBe(p.tipo === 'tnt' ? null : c.estado.paso);
    expect(hayMecha(c.estado)).toBe(true);
    const suyos = (): number => c.estado.proyectiles.filter((p) => p.tipo !== 'tnt').length;
    c.mover('', 41);
    expect(suyos()).toBe(4);
    c.paso();
    expect(suyos()).toBe(0);
    c.mover('', 60);

    // La que encendió el jugador estalla y le quita lo suyo: es cosa de él.
    expect(c.estado.proyectiles).toEqual([]);
    expect(c.eventos.slice(antes + 2).map((e) => (e.tipo === 'explosion' ? e.arma : e.tipo === 'golpe' ? `golpe ${e.origen}` : e.tipo))).toEqual(['tnt', 'golpe tnt']);
    expect(c.estado.jugador.energia).toBe(8);
  });

  test('mientras quede otro jefe despierto, todo sigue igual', () => {
    const c = enPelea(PASILLO().map((p) => (p.x === 5 && p.y === 0 ? { ...p, item: 'jefe1' as const } : p)));
    expect(c.estado.jefes).toHaveLength(2);
    const [uno] = c.mundo.estado.jefes;
    c.mundo.estado.jefes[1]!.invulnerableHasta = 1e9;
    uno!.invulnerableHasta = 0;
    explotar(c);
    llenar(c);
    c.paso();

    expect(c.estado.jefes).toHaveLength(1);
    expect(de(c, 'proyectilesApagados')).toEqual([]);
    expect(c.estado.jugador.energia).toBe(8);
  });
});

describe('nunca sin armas', () => {
  /** En la arena, con la única TNT ya cogida y gastada. */
  const sinArmas = (pistas = PASILLO('tnt')): Conductor => {
    const c = conductor(pistas, {}, { energia: 1e6 }).hastaPista('E', 3, 0);
    c.hasta('E', () => c.estado.jugador.bolsa.tnt === 1);
    c.usarItem('tnt');
    return c;
  };

  test('la cuenta empieza cuando se apaga la última, dura 300 pasos, y el arma aparece donde hubo una', () => {
    const c = sinArmas().hastaPista('E', 4, 0);
    c.hasta('', () => c.estado.proyectiles.some((p) => p.tipo === 'tnt'));
    expect(c.estado.rearme).toBeNull();
    c.hasta('', () => !c.estado.proyectiles.some((p) => p.tipo === 'tnt'));
    const { paso } = c.estado;
    const { arma } = c.estado.rearme!;
    expect(c.estado.rearme).toEqual({ arma, desde: paso, apareceEn: paso + 300 });
    c.mover('', 299);
    expect(de(c, 'armaAparece')).toEqual([]);
    c.paso();
    expect(de(c, 'armaAparece')).toEqual([{ tipo: 'armaAparece', arma, pista: 3, x: 350, y: 50 }]);
    expect(c.estado.rearme).toBeNull();
    c.hastaPista('O', 3, 0).hasta('O', () => c.estado.jugador.bolsa[arma] === 1);

    expect(de(c, 'itemRecogido').at(-1)).toMatchObject({ item: arma });
  });

  test('salen las dos, según la semilla', () => {
    const armas = new Set(Array.from({ length: 12 }, (_, semilla) => {
      const c = new Conductor(nivel(PASILLO('tnt')), { ...jugadorInicial(), energia: 1e6 }, semilla);
      c.hastaPista('E', 3, 0).hasta('E', () => c.estado.jugador.bolsa.tnt === 1);
      c.usarItem('tnt');
      return c.hasta('', () => c.estado.rearme !== null).estado.rearme!.arma;
    }));

    expect(armas).toEqual(new Set(['tnt', 'sierra']));
  });

  test('nunca bajo el carro: si no hay otro sitio, espera a que se aparte', () => {
    const c = sinArmas();
    Object.assign(jefe(c), { modo: 'despierto', contactoDesde: 1e9 });
    c.mover('', 800);
    expect(c.casilla).toEqual([3, 0]);
    expect(de(c, 'armaAparece')).toEqual([]);
    c.hastaPista('E', 4, 0);

    expect(de(c, 'armaAparece')).toHaveLength(1);
  });

  test('se cancela al salir de la arena, y empieza de nuevo al volver', () => {
    const c = sinArmas();
    c.hasta('', () => c.estado.rearme !== null).mover('', 200);
    bajar(c);
    expect(c.estado.rearme).toBeNull();
    c.mover('', 400);
    expect(de(c, 'armaAparece')).toEqual([]);
    c.hastaPista('OS', 0, 1).hastaPista('NO', 0, 0).hastaPista('EN', 2, 0);

    expect(c.estado.rearme!.apareceEn).toBe(c.estado.paso + 300);
  });

  test('con un arma en la bolsa, por coger o encendida, no hay cuenta; ni si la arena nunca tuvo', () => {
    const quieto = (item: PistaNivel['item'], bolsa: Partial<Jugador['bolsa']>) => conductor(PASILLO(item), bolsa, { energia: 1e6 }).hastaPista('E', 2, 0).mover('', 400);
    for (const c of [quieto('tnt', {}), quieto('sierra', {}), quieto(undefined, { sierra: 1 }), quieto(undefined, {})]) expect(de(c, 'rearme')).toEqual([]);
  });

  test('el analizador avisa, como leve, si la arena no tiene ninguna', () => {
    const avisos = (item?: PistaNivel['item']) => analizar(nivel(PASILLO(item))).avisos.filter((a) => a.codigo === 'jefeSinArmas');

    expect(avisos('sierra')).toEqual([]);
    expect(avisos()).toMatchObject([{ importancia: 'leve', casillas: [{ x: 6, y: 0 }] }]);
  });
});

describe('prueba-jefe', () => {
  const PRUEBA = leerNivel(pruebaJefe);

  test('es de desarrollo y tiene solución', () => {
    const { ruta, avisos } = analizar(PRUEBA);
    expect(PRUEBA.desarrollo).toBe(true);
    expect(ruta).toBeDefined();
    expect(avisos).toEqual([]);
  });

  test('el bot llega a la arena, derrota al jefe y sale por EUREKA', () => {
    const c = new Conductor(PRUEBA, jugadorInicial(), 7919);

    expect(pelear(c).gana).toBe(true);
    expect(de(c, 'jefeFase').map((e) => e.fase)).toEqual([1, 2]);
  });
});
