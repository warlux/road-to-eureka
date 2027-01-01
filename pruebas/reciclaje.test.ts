// Permiso de reciclaje (etapa 2, 3.8): volver a un nivel completado, donde solo queda lo que se dejó.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cocheDePrueba, permisosDePrueba } from '../src/juego/cochePrueba.ts';
import { menuReciclar } from '../src/juego/pantallas.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { ITEMS, seGana, SELECTOR, type ItemId } from '../src/nucleo/items.ts';
import { leerNivel, type Nivel } from '../src/nucleo/nivel.ts';
import { anotarGastado, anotarSecretos, completar, gastadosDe, gastarPermiso, jugadorDe, partidaNueva, quedaAlgo, secretosDe, type Partida } from '../src/nucleo/partida.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import { jugadorInicial, type EstadoSim, type Jugador } from '../src/nucleo/sim/estado.ts';
import { Conductor, hacia, seguirRuta } from './conductor.ts';
import { eureka, nivel, pista } from './niveles.ts';

const NIVELES = readdirSync('src/datos/niveles').filter((f) => f.endsWith('.json')).map((f) => leerNivel(readFileSync(`src/datos/niveles/${f}`, 'utf8').replaceAll('\r\n', '\n')));
const nueva = partidaNueva('cruce');
/** Lo que queda de un nivel que se ha dejado así. */
const tras = (n: Nivel, estado: EstadoSim): ReturnType<typeof gastadosDe> => gastadosDe(anotarGastado(nueva, n, estado), n);
/** Otra visita, con `gastados`. */
const volver = (n: Nivel, gastados: ReturnType<typeof gastadosDe>, jugador: Jugador, semilla = 1): Conductor => new Conductor(n, jugador, semilla, gastados);

describe('con dos visitas no se consigue nada dos veces', () => {
  /** Conduce al azar y devuelve las pistas de las que ha recogido algo que no vuelve. */
  const pasear = (c: Conductor, serie: { azar: number }, pasos: number): Set<number> => {
    const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
    const cogidas = new Set<number>();
    for (let n = 0, quedan = 0, lados = 'N'; n < pasos && !c.estado.fin; n++) {
      if (quedan-- <= 0) [lados, quedan] = [LADOS[entero(4)]! + (entero(3) ? '' : LADOS[entero(4)]!), 10 + entero(70)];
      for (const e of c.paso({ ...hacia(lados), usarItem: entero(20) === 0, elegir: entero(25) ? null : SELECTOR[entero(5)]! })) {
        if (e.tipo !== 'itemRecogido' || e.item === 'llaveN' || ITEMS[e.item].permanente) continue;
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
      const gastados = tras(base, c.mundo.estado);
      for (const i of antes) expect(gastados[i], `${n.pistas[i]!.item} en la pista ${i}`).toBeDefined();
      const despues = pasear(volver(base, gastados, jugador, v + 50), serie, 2500);
      for (const i of despues) expect(antes.has(i), `${n.pistas[i]!.item} en la pista ${i}, dos veces`).toBe(false);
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
    p = completar(anotarGastado(p, n, una), n.id, una.jugador);
    expect(p).toMatchObject({ dinero: 110_000, bolsa: { salto: 1, tnt: 1 } });
    const otra = jugar(volver(n, gastadosDe(p, n), jugadorDe(p))).mundo.estado;
    expect(otra.hallados).toEqual({ llaveN: 1 });
    const luego = completar(anotarGastado(p, n, otra), n.id, otra.jugador, true);
    expect(luego).toMatchObject({ dinero: 110_000, bolsa: { salto: 1, tnt: 1 }, completados: [n.id], gastado: p.gastado });
  });
});

describe('reciclados, todos se pueden completar', () => {
  /** Lo peor: se llevó o rompió todo. Con jefe, también a él. */
  const todo = (n: Nivel): ReturnType<typeof gastadosDe> => gastadosDe({ ...nueva, completados: [n.id], secretos: { [n.id]: n.pistas.map((p) => `item ${p.x},${p.y}`) } }, n);

  test.each(NIVELES.map((n) => [n.id, n] as const))('%s', (_, n) => {
    const { ruta } = analizar(n);
    const conSaltos = jugadorInicial({ salto: 5 });
    for (const gastados of [todo(n), tras(n, new Conductor(n).mundo.estado)]) {
      // Sin haber tocado nada, el jefe sigue ahí, y eso se juega aparte.
      if (Object.keys(gastados).length === 0 && n.pistas.some((p) => p.item === 'jefe1')) continue;
      const c = volver(n, gastados, conSaltos);
      seguirRuta(c, ruta!);
      expect(c.estado.fin).toBe('nivelCompleto');
    }
  });

  test('vencido el jefe, ya no está, y su llave espera en su sitio', () => {
    const n = NIVELES.find((x) => x.id === 'n0')!;
    const casa = n.pistas.findIndex((p) => p.item === 'jefe1');
    const vencido = new Conductor(n).mundo.estado;
    vencido.jefes = [];
    const c = volver(n, tras(n, vencido), jugadorInicial());
    expect(c.estado.jefes).toEqual([]);
    expect(c.estado.sueltos).toMatchObject([{ item: 'llaveN' }]);
    expect(c.laberinto.en(Math.floor(c.estado.sueltos[0]!.x / 100), Math.floor(c.estado.sueltos[0]!.y / 100))).toBe(casa);
    c.mover('', 600);
    expect(c.tipos()).not.toContain('jefeDespierta');
    // Si se completó sin vencerlo, sigue allí.
    expect(volver(n, tras(n, new Conductor(n).mundo.estado), jugadorInicial()).estado.jefes).toHaveLength(1);
  });
});

describe('qué vuelve y qué no', () => {
  const items: ItemId[] = ['moneda', 'muro', 'clavos', 'peaje', 'robaObjetos', 'llaveN', 'cartel', 'sierra'];
  const n = nivel([pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })), pista(9, 0, 'O')]);
  const todos = Object.fromEntries(n.pistas.flatMap((p, i) => (p.item ? [[i, 'usado' as const]] : [])));

  test('vuelven las llaves, los carteles y lo que se rearma solo; lo demás, no', () => {
    const estado = { ...new Conductor(n).mundo.estado, itemsGastados: { ...todos, 2: 'destruido' as const } };
    expect(anotarGastado(nueva, n, estado).gastado).toEqual({ [n.id]: { '1,0': 'usado', '2,0': 'destruido', '5,0': 'usado', '8,0': 'usado' } });
  });

  test('un arma que apareció en la pelea cuenta como gastada, aunque nadie la recogiera', () => {
    const estado = { ...new Conductor(n).mundo.estado, repuestos: { 8: 'tnt' as const } };
    expect(anotarGastado(nueva, n, estado).gastado[n.id]).toEqual({ '8,0': 'usado' });
  });

  test('si el nivel se edita, lo que se mueve de sitio es nuevo, y lo demás sigue igual', () => {
    const p = { ...nueva, completados: [n.id], gastado: { [n.id]: { '1,0': 'usado' as const, '8,0': 'usado' as const } } };
    const editado = { ...n, pistas: [pista(0, 1, 'N'), ...n.pistas.map((q) => (q.x === 8 ? { ...q, item: undefined } : q))] };
    expect(gastadosDe(p, editado)).toEqual({ 2: 'usado' });
  });

  test('completado antes de que se apuntara: se da todo por recogido, menos los secretos que faltan', () => {
    const conSecretos = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'moneda' }), pista(2, 0, 'EO', { item: 'tnt', itemSecreto: true }), pista(3, 0, 'EO', { item: 'salto', itemSecreto: true }), pista(4, 0, 'O', { item: 'muro' })]);
    const p = { ...nueva, completados: [conSecretos.id], secretos: { [conSecretos.id]: ['2,0'] } };
    expect(gastadosDe(p, conSecretos)).toEqual({ 1: 'usado', 2: 'usado', 4: 'usado' });
  });
});

describe('la partida', () => {
  const n = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'moneda' }), pista(2, 0, 'EO', { item: 'llaveN', secreto: true }), ...eureka(3, 0)]);

  test('solo merece la pena volver si queda algo: dinero, items o secretos', () => {
    const estado = new Conductor(n).mundo.estado;
    const dejada = completar(anotarGastado(nueva, n, estado), n.id, estado.jugador);
    expect(quedaAlgo(dejada, n)).toBe(true);
    const sinMoneda = { ...dejada, gastado: { [n.id]: { '1,0': 'usado' as const } } };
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
    expect(completar(p, n.id, alSalir, true)).toMatchObject({ dinero: 11_000, vidas: 2, completados: [n.id] });
  });

  test('la pregunta dice cuántos quedarán, y lo primero que sale elegido es no gastarlo', () => {
    const de = (permisos: number) => menuReciclar(permisos, { usar: () => {}, volver: () => {} });
    expect(de(3).lineas!.at(-1)).toBe('Te quedarán 2.');
    expect(de(2).lineas!.at(-1)).toBe('Te quedará 1.');
    expect(de(1).lineas!.at(-1)).toBe('Es el último.');
    expect(de(1).opciones.map((o) => o.texto)).toEqual(['Ahora no', 'Usar el permiso']);
  });

  test('para probar, se piden en la dirección', () => {
    expect(['', '?dev', '?dev&permisos=0', '?dev&permisos=x', '?dev&permisos=3', '?dev&permisos=99'].map(permisosDePrueba)).toEqual([0, 0, 0, 0, 3, 9]);
    expect(cocheDePrueba('?dev&permisos=3')).toBeNull();
  });
});

test('todo lo bueno de los niveles del juego se apunta: nada se puede recoger sin que conste', () => {
  for (const n of NIVELES) {
    const usado = Object.fromEntries(n.pistas.map((_, i) => [i, 'usado' as const]));
    const gastados = tras(n, { ...new Conductor(n).mundo.estado, itemsGastados: usado });
    for (const [i, p] of n.pistas.entries()) if (p.item && seGana(p.item) && p.item !== 'llaveN') expect(gastados[i]).toBe('usado');
  }
});
