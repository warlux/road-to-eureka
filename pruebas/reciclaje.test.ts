// Permiso de chatarrería (etapa 2, 3.8): volver a un nivel completado, que está tal como se dejó.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cocheDePrueba, permisosDePrueba } from '../src/juego/cochePrueba.ts';
import { menuReciclar } from '../src/juego/pantallas.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { ITEMS, seGana, SELECTOR, type ItemId } from '../src/nucleo/items.ts';
import { leerNivel, type Nivel } from '../src/nucleo/nivel.ts';
import { anotarHuella, anotarSecretos, comoSeDejo, completar, gastarPermiso, jugadorDe, partidaNueva, quedaAlgo, secretosDe, type Partida } from '../src/nucleo/partida.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import { jugadorInicial, type Antes, type EstadoSim, type Jugador } from '../src/nucleo/sim/estado.ts';
import { pelear } from './botJefe.ts';
import { Conductor, hacia, rutaTranquila, seguirRuta } from './conductor.ts';
import { eureka, nivel, pista } from './niveles.ts';

const NIVELES = readdirSync('src/datos/niveles').filter((f) => f.endsWith('.json')).map((f) => leerNivel(readFileSync(`src/datos/niveles/${f}`, 'utf8').replaceAll('\r\n', '\n')));
const nueva = partidaNueva('cruce');
/** Cómo está al volver un nivel que se ha dejado así. */
const tras = (n: Nivel, estado: EstadoSim): Antes => comoSeDejo(anotarHuella(nueva, n, estado), n);
/** Otra visita. */
const volver = (n: Nivel, antes: Antes, jugador: Jugador, semilla = 1): Conductor => new Conductor(n, jugador, semilla, antes);

describe('con dos visitas no se consigue nada dos veces', () => {
  /** Conduce al azar y devuelve las pistas en las que ha recogido o activado algo, menos las llaves. */
  const pasear = (c: Conductor, serie: { azar: number }, pasos: number): Set<number> => {
    const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
    const cogidas = new Set<number>();
    for (let n = 0, quedan = 0, lados = 'N'; n < pasos && !c.estado.fin; n++) {
      if (quedan-- <= 0) [lados, quedan] = [LADOS[entero(4)]! + (entero(3) ? '' : LADOS[entero(4)]!), 10 + entero(70)];
      for (const e of c.paso({ ...hacia(lados), usarItem: entero(20) === 0, elegir: entero(25) ? null : SELECTOR[entero(5)]! })) {
        if (e.tipo !== 'itemRecogido' || e.item === 'llaveN') continue;
        const i = c.laberinto.en(Math.floor(e.x / 100), Math.floor(e.y / 100))!;
        if (!c.estado.repuestos[i]) cogidas.add(i);
      }
    }
    return cogidas;
  };

  test.each(NIVELES.map((n) => [n.id, n] as const))('%s', (_, n) => {
    const serie = { azar: 2027 };
    const pisables = n.pistas.filter((p) => p.tipo !== 'abismo' && p.tipo !== 'agua');
    let [primera, segunda] = [0, 0];
    for (let v = 0; v < 12; v++) {
      const { x, y } = pisables[Math.floor(siguienteAzar(serie) * pisables.length)]!;
      const base = { ...n, inicio: { x, y } };
      const jugador = { ...jugadorInicial({ salto: 1, sierra: 1, tnt: 1, llaveN: 1 }), vidas: 9, energia: 9 };
      const c = new Conductor(base, jugador, v);
      const antes = pasear(c, serie, 2500);
      const dejado = tras(base, c.mundo.estado);
      // Lo que se rearma solo pudo volver a salir antes de terminar.
      for (const i of antes) if (!ITEMS[n.pistas[i]!.item!].permanente) expect(dejado.gastados[i], `${n.pistas[i]!.item} en la pista ${i}`).toBeDefined();
      const despues = pasear(volver(base, dejado, jugador, v + 50), serie, 2500);
      for (const i of despues) expect(dejado.gastados[i], `${n.pistas[i]!.item} en la pista ${i}, dos veces`).toBeUndefined();
      primera += antes.size;
      segunda += despues.size;
    }
    expect(primera).toBeGreaterThan(3);
    if (n.id !== 'prueba-jefe') expect(segunda).toBeGreaterThan(0); // y lo que se dejó sí está
  });

  test('ni repitiendo la misma partida: los items y el dinero son los del nivel', () => {
    const items: ItemId[] = ['moneda', 'salto', 'muro', 'diamante', 'bomba', 'tnt'];
    const n = nivel([pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })), pista(7, 0, 'EO', { item: 'llaveN' }), ...eureka(8, 0)]);
    const jugar = (c: Conductor): Conductor => {
      seguirRuta(c, analizar(n).ruta!);
      return c;
    };
    let p: Partida = nueva;
    const una = jugar(new Conductor(n, jugadorDe(p))).mundo.estado;
    p = completar(anotarHuella(p, n, una), n.id, una.jugador);
    expect(p).toMatchObject({ dinero: 110_000, bolsa: { salto: 1, tnt: 1 } });
    const otra = jugar(volver(n, comoSeDejo(p, n), jugadorDe(p))).mundo.estado;
    expect(otra.hallados).toEqual({ llaveN: 1 });
    const luego = completar(anotarHuella(p, n, otra), n.id, otra.jugador, { reciclado: true });
    expect(luego).toMatchObject({ dinero: 110_000, bolsa: { salto: 1, tnt: 1 }, completados: [n.id], huellas: p.huellas });
  });
});

describe('todos se pueden completar al volver, llevando un salto donde haga falta', () => {
  /** Lo peor: se llevó o rompió todo, también los puentes, y venció a los jefes. */
  const arrasado = (n: Nivel): Antes => ({
    ...comoSeDejo({ ...nueva, completados: [n.id], secretos: { [n.id]: n.pistas.map((p) => `item ${p.x},${p.y}`) } }, n),
    descubiertos: [...new Set(n.pistas.map((p) => p.bloque))],
    puentesRotos: n.pistas.flatMap((p, i) => (p.tablero ? [i] : [])),
  });

  test.each(NIVELES.map((n) => [n.id, n] as const))('%s', (_, n) => {
    const conJefe = n.pistas.some((p) => p.item === 'jefe1');
    // Sin haber tocado nada, el jefe sigue ahí, y eso se juega aparte.
    for (const antes of [arrasado(n), ...(conJefe ? [] : [tras(n, new Conductor(n).mundo.estado)])]) {
      const c = volver(n, antes, jugadorInicial({ salto: 9 }));
      seguirRuta(c, rutaTranquila(n));
      expect(c.estado.fin).toBe('nivelCompleto');
    }
  });
});

describe('está como se dejó', () => {
  const items: ItemId[] = ['moneda', 'muro', 'clavos', 'peaje', 'robaObjetos', 'llaveN', 'cartel', 'sierra'];
  const n = nivel([pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })), pista(9, 0, 'EO', { bloque: '2', tipo: 'puente', tablero: 'H' }), pista(10, 0, 'O', { bloque: '2', tipo: 'abismo' })]);
  const todos = Object.fromEntries(n.pistas.flatMap((p, i) => (p.item ? [[i, 'usado' as const]] : [])));
  const huella = (cambios: Partial<EstadoSim>) => anotarHuella(nueva, n, { ...new Conductor(n).mundo.estado, ...cambios }).huellas[n.id]!;

  test('lo recogido, lo activado y lo roto siguen así; las llaves y los carteles, no', () => {
    expect(huella({ itemsGastados: { ...todos, 2: 'destruido' } }).gastado).toEqual({ '1,0': 'usado', '2,0': 'destruido', '3,0': 'usado', '4,0': 'usado', '5,0': 'usado', '8,0': 'usado' });
  });

  test('un arma que apareció en la pelea cuenta como gastada, aunque nadie la recogiera', () => {
    expect(huella({ repuestos: { 8: 'tnt' } }).gastado).toEqual({ '8,0': 'usado' });
  });

  test('las zonas descubiertas, los puentes rotos y los abismos vistos, también; el carro sale del inicio y los túneles están cerrados', () => {
    const antes = tras(n, { ...new Conductor(n).mundo.estado, descubiertos: ['0', '2'], puentesRotos: [9], huecosVistos: [10], tunelesAbiertos: [1] });
    const { estado } = volver(n, antes, jugadorInicial());
    expect(estado).toMatchObject({ descubiertos: [n.pistas[0]!.bloque, ...['0', '2'].filter((z) => z !== n.pistas[0]!.bloque && n.pistas.some((p) => p.bloque === z))], puentesRotos: [9], huecosVistos: [10], tunelesAbiertos: [], actual: 0 });
  });

  test('unas púas ya pisadas no vuelven a salir, ni al ir a otra zona y volver; las que no, sí', () => {
    // Un anillo: por arriba están las púas, y se vuelve por abajo, que es otra zona.
    const dos = nivel([
      pista(0, 0, 'ES'), pista(1, 0, 'EO', { item: 'clavos' }), pista(2, 0, 'EO', { item: 'clavos' }), pista(3, 0, 'OS'),
      ...[0, 1, 2, 3].map((x) => pista(x, 1, x === 0 ? 'NE' : x === 3 ? 'NO' : 'EO', { bloque: '2' })),
    ]);
    const c = volver(dos, tras(dos, { ...new Conductor(dos).mundo.estado, itemsGastados: { 1: 'usado' } }), jugadorInicial());
    const pinchazos = () => c.tipos().filter((t) => t === 'pinchazo').length;
    const vuelta = () => c.hastaPista('E', 3, 0).hastaPista('SE', 3, 1).hastaPista('OS', 0, 1).hastaPista('NO', 0, 0);
    vuelta();
    expect(pinchazos()).toBe(1);
    c.hastaPista('EN', 3, 0);
    expect(pinchazos()).toBe(2); // la segunda se ha rearmado, como siempre
    expect(c.estado.itemsGastados[1]).toBe('usado');
  });

  test('si el nivel se edita, lo que cambia de sitio es nuevo, y lo demás sigue igual', () => {
    const p = { ...nueva, completados: [n.id], huellas: { [n.id]: { ...huella({ itemsGastados: { 1: 'usado', 8: 'usado' } }), puentes: ['9,0', '40,40'], zonas: ['2', 'otra'] } } };
    const editado = { ...n, pistas: [pista(0, 1, 'N'), ...n.pistas.map((q) => (q.x === 8 ? { ...q, item: undefined } : q))] };
    expect(comoSeDejo(p, editado)).toMatchObject({ gastados: { 2: 'usado' }, puentesRotos: [10], descubiertos: ['2'] });
  });

  test('completado antes de que se apuntara: se da todo por recogido, menos los secretos que faltan', () => {
    const conSecretos = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'moneda' }), pista(2, 0, 'EO', { item: 'tnt', itemSecreto: true }), pista(3, 0, 'EO', { item: 'salto', itemSecreto: true }), pista(4, 0, 'O', { item: 'muro' })]);
    const p = { ...nueva, completados: [conSecretos.id], secretos: { [conSecretos.id]: ['2,0'] } };
    expect(comoSeDejo(p, conSecretos)).toEqual({ gastados: { 1: 'usado', 2: 'usado', 4: 'usado' }, descubiertos: [], puentesRotos: [], huecosVistos: [], vencidos: [] });
  });
});

describe('jefes', () => {
  const n = NIVELES.find((x) => x.id === 'n0')!;
  const casa = n.pistas.findIndex((p) => p.item === 'jefe1');

  test('al caer queda apuntado dónde; al volver ya no está, y su llave espera ahí mismo', () => {
    const c = new Conductor(n, jugadorInicial(), 7919);
    pelear(c, { soloPelea: true });
    const { vencidos, sueltos } = c.estado;
    expect(vencidos).toMatchObject([{ casa }]);
    expect(sueltos).toEqual([{ item: 'llaveN', x: vencidos[0]!.x, y: vencidos[0]!.y, w: 40, h: 40 }]);

    const otra = volver(n, tras(n, c.mundo.estado), jugadorInicial());
    expect(otra.estado).toMatchObject({ jefes: [], vencidos, sueltos });
    otra.mover('', 600);
    expect(otra.tipos()).not.toContain('jefeDespierta');
  });

  test('si se completó sin vencerlo, sigue allí', () => {
    expect(volver(n, tras(n, new Conductor(n).mundo.estado), jugadorInicial()).estado).toMatchObject({ vencidos: [], sueltos: [], jefes: [{ casa }] });
  });

  test('si donde cayó ya no hay pista, su llave está donde él dormía', () => {
    const { x, y } = n.pistas[casa]!;
    const de = (px: number) => comoSeDejo({ ...nueva, huellas: { n0: { gastado: {}, zonas: [], puentes: [], huecos: [], vencidos: [{ casa: `${x},${y}`, x: px, y: y * 100 + 30, mira: 'E' }] } } }, n).vencidos;
    expect(de(x * 100 + 20)).toEqual([{ casa, x: x * 100 + 20, y: y * 100 + 30, mira: 'E' }]);
    expect(de(-5000)).toEqual([{ casa, x: x * 100 + 30, y: y * 100 + 30, mira: 'N' }]);
  });
});

describe('la partida', () => {
  const n = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'moneda' }), pista(2, 0, 'EO', { item: 'llaveN', secreto: true }), ...eureka(3, 0)]);

  test('solo merece la pena volver si queda algo: dinero, items o secretos', () => {
    const estado = new Conductor(n).mundo.estado;
    const dejada = completar(anotarHuella(nueva, n, estado), n.id, estado.jugador);
    expect(quedaAlgo(dejada, n)).toBe(true);
    const sinMoneda = { ...dejada, huellas: { [n.id]: { ...dejada.huellas[n.id]!, gastado: { '1,0': 'usado' as const } } } };
    expect(quedaAlgo(sinMoneda, n)).toBe(true); // falta el secreto
    const conSecreto = anotarSecretos(sinMoneda, n, { secretos: [2], itemsSecretos: [] });
    expect(secretosDe(conSecreto, n)).toEqual({ encontrados: 1, total: 1 });
    expect(quedaAlgo(conSecreto, n)).toBe(false);
  });

  test('un permiso se gasta al entrar, y solo él', () => {
    const p = { ...nueva, permisos: 2, dinero: 500 };
    expect(gastarPermiso(p)).toEqual({ ...p, permisos: 1 });
  });

  test('completarlo otra vez cuenta lo que se lleva y la coraza que queda; sin permiso, repetir no cambia nada', () => {
    const p = { ...nueva, completados: [n.id], dinero: 1000 };
    const alSalir = { ...jugadorDe(p), dinero: 11_000, vidas: 2 };
    expect(completar(p, n.id, alSalir)).toBe(p);
    expect(completar(p, n.id, alSalir, { reciclado: true })).toMatchObject({ dinero: 11_000, vidas: 2, completados: [n.id] });
  });

  test('la pregunta dice cuántos quedarán, y lo primero que sale elegido es no gastarlo', () => {
    const de = (permisos: number) => menuReciclar(permisos, { usar: () => {}, volver: () => {} });
    expect(de(3).lineas!.at(-1)).toBe('Te quedarán 2.');
    expect(de(2).lineas!.at(-1)).toBe('Te quedará 1.');
    expect(de(1).lineas!.at(-1)).toBe('Es el último.');
    expect(de(1).opciones.map((o) => o.texto)).toEqual(['Ahora no', 'Usarlo']);
    expect(de(1).titulo).toBe('Permiso de chatarrería');
  });

  test('para probar, se piden en la dirección', () => {
    expect(['', '?dev', '?dev&permisos=0', '?dev&permisos=x', '?dev&permisos=3', '?dev&permisos=99'].map(permisosDePrueba)).toEqual([0, 0, 0, 0, 3, 9]);
    expect(cocheDePrueba('?dev&permisos=3')).toBeNull();
  });
});

test('todo lo bueno de los niveles del juego se apunta: nada se puede recoger sin que conste', () => {
  for (const n of NIVELES) {
    const usado = Object.fromEntries(n.pistas.map((_, i) => [i, 'usado' as const]));
    const { gastados } = tras(n, { ...new Conductor(n).mundo.estado, itemsGastados: usado });
    for (const [i, p] of n.pistas.entries()) if (p.item && seGana(p.item) && p.item !== 'llaveN') expect(gastados[i]).toBe('usado');
  }
});
