// Un nivel y su traspuesto, que cambia filas por columnas, se comportan igual (plan, T5.8). Lo que valga de oeste a este tiene que
// valer de norte a sur: caza casi cualquier regla que suponga un eje.
import { describe, expect, test } from 'vitest';
import { resumenHud } from '../src/juego/resumenHud.ts';
import { fundidosDe, salidasConNiebla } from '../src/juego/vision.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { describirPista } from '../src/nucleo/descripcion.ts';
import { seGana, SELECTOR, type ItemId } from '../src/nucleo/items.ts';
import { resumenMapa } from '../src/nucleo/mapa.ts';
import { ejeTunel, escribirNivel, indexar, interiorDe, leerNivel, trasLaMeta, tunelDe, type Nivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS, type Lado } from '../src/nucleo/pistas.ts';
import type { Entrada, EstadoSim, Evento, Jugador, SoloLectura } from '../src/nucleo/sim/estado.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { crearLaberinto } from '../src/nucleo/sim/laberinto.ts';
import { aVelocidad, Conductor, hacia, seguirRuta } from './conductor.ts';
import { conTuneles, eureka, nivel, original, pista, sinJefes, traspuesto, TRASPUESTO, tunel } from './niveles.ts';

const NIVELES = ['n0', 'n1', 'prueba'] as const;

/** Cambia `x` por `y` y cada lado por el suyo en cualquier dato del estado o de un evento. */
function trasponer(v: unknown, clave = ''): unknown {
  if (typeof v === 'string') return ['lado', 'mira', 'rebote', 'rampa', 'interior'].includes(clave) && v in TRASPUESTO ? TRASPUESTO[v as Lado] : clave === 'ejePuente' ? (v === 'H' ? 'V' : 'H') : v;
  if (Array.isArray(v)) {
    if (['topes', 'brazos'].includes(clave)) return LADOS.filter((l) => v.includes(TRASPUESTO[l]));
    return v.map((e) => trasponer(e));
  }
  if (typeof v !== 'object' || v === null) return v;
  const PAREJA: Record<string, string> = { x: 'y', y: 'x', w: 'h', h: 'w', vx: 'vy', vy: 'vx' };
  return Object.fromEntries(Object.entries(v).map(([k, e]) => [PAREJA[k] ?? k, trasponer(e, k)]));
}

const ITEMS_AL_AZAR: readonly ItemId[] = ['moneda', 'escudo', 'tnt', 'sierra', 'bomba', 'muro', 'muroGrande', 'clavos', 'peaje', 'robaObjetos', 'llaveN'];

function conItems(n: Nivel, serie: { azar: number }): Nivel {
  return {
    ...n,
    pistas: n.pistas.map((p): PistaNivel => {
      if (p.tipo !== 'pista' || siguienteAzar(serie) > 0.35) return p;
      const item = ITEMS_AL_AZAR[Math.floor(siguienteAzar(serie) * ITEMS_AL_AZAR.length)]!;
      return { ...p, item, itemSecreto: seGana(item) || undefined, secreto: siguienteAzar(serie) < 0.2 || undefined };
    }),
  };
}

/** Juega a la vez los dos, con las mismas teclas traspuestas, y comprueba en cada paso que van a la par. */
function aLaPar(n: Nivel, jugador: Jugador, serie: { azar: number }, pasos: number, cuenta: Record<string, number>): void {
  const [uno, otro] = [new Conductor(n, jugador, 5), new Conductor(traspuesto(n), jugador, 5)];
  const entero = (k: number): number => Math.floor(siguienteAzar(serie) * k);
  let [lado, quedan] = [LADOS[entero(4)]!, 0];
  for (let i = 0; i < pasos && !uno.estado.fin; i++) {
    if (quedan-- <= 0) [lado, quedan] = [LADOS[entero(4)]!, 5 + entero(45)];
    // Una sola dirección cada vez: en diagonal se mueve primero en X, a propósito, y girado se movería primero en Y.
    const teclas: Partial<Entrada> = { usarItem: entero(12) === 0, siguienteItem: entero(15) === 0, elegir: entero(20) === 0 ? SELECTOR[entero(5)]! : null };
    const nuevos = uno.paso({ ...hacia(lado), ...teclas });
    const suyos = otro.paso({ ...hacia(TRASPUESTO[lado]), ...teclas });
    // Al empezar y al reaparecer siempre se mira al norte, también girado, hasta la primera tecla.
    const alNorte = nuevos.some((e) => e.tipo === 'reaparicion') || uno.estado.reapareceEn !== null;
    const limpio = (e: SoloLectura<EstadoSim>): unknown => ({ ...e, carro: { ...e.carro, ...(alNorte && { mira: 'N' }) } });
    const [a, b] = [JSON.stringify(ordenado(trasponer(limpio(uno.estado)))), JSON.stringify(ordenado(limpio(otro.estado)))];
    if (a !== b.replaceAll('"mira":"N"', alNorte ? '"mira":"O"' : '"mira":"N"')) throw new Error(`Se separan en el paso ${uno.estado.paso} de ${n.id}:\n${a}\n${b}`);
    if (JSON.stringify(ordenado(trasponer(nuevos))) !== JSON.stringify(ordenado(suyos))) throw new Error(`Ocurren cosas distintas en el paso ${uno.estado.paso} de ${n.id}`);
    for (const e of nuevos) cuenta[clase(e, n)] = (cuenta[clase(e, n)] ?? 0) + 1;
  }
}
const clase = (e: Evento, n: Nivel): string => (e.tipo === 'tunelAbierto' ? `tunelAbierto:${ejeTunel(n.pistas[e.pista]!)}` : e.tipo);

/** Con las claves siempre en el mismo orden. */
const ordenado = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(ordenado) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, e]) => [k, ordenado(e)])) : v;

const bolsa = (): Jugador => ({ ...aVelocidad(188, { salto: 30, sierra: 20, escudo: 3, tnt: 3, llaveN: 6 }), dinero: 40_000, energia: 3 });

describe('van a la par en cada paso', () => {
  test.each(NIVELES)('%s y su traspuesto, con más items', (id) => {
    const serie = { azar: 31 };
    const base = sinJefes(original(id));
    const pisables = base.pistas.filter((p) => p.tipo !== 'abismo' && p.tipo !== 'agua');
    const cuenta: Record<string, number> = {};
    for (let i = 0; i < 24; i++) {
      const { x, y } = pisables[Math.floor(siguienteAzar(serie) * pisables.length)]!;
      aLaPar({ ...conItems(base, serie), inicio: { x, y } }, bolsa(), serie, 500, cuenta);
    }
    expect(Object.keys(cuenta)).toEqual(expect.arrayContaining(['itemRecogido', 'golpe', 'despegue', 'aterrizaje', 'explosion', 'itemDestruido']));
  });

  test('niveles al azar con túneles en los dos ejes', () => {
    const serie = { azar: 77 };
    const cuenta: Record<string, number> = {};
    for (let i = 0; i < 60; i++) aLaPar(conTuneles(serie), bolsa(), serie, 700, cuenta);

    for (const suceso of ['tunelAbierto:H', 'tunelAbierto:V', 'nivelCompleto', 'llaveSinUso', 'puertaCerrada']) expect(cuenta[suceso], suceso).toBeGreaterThan(3);
  });
});

describe('se entienden igual', () => {
  const casos = (): Nivel[] => {
    const serie = { azar: 9 };
    return [...NIVELES.map(original), ...Array.from({ length: 60 }, () => conTuneles(serie))];
  };
  const claves = (pistas: Iterable<{ x: number; y: number }>): string[] => [...pistas].map(({ x, y }) => `${x},${y}`).sort();
  const alReves = (pistas: Iterable<{ x: number; y: number }>): string[] => claves([...pistas].map(({ x, y }) => ({ x: y, y: x })));

  test('trasponer dos veces deja el nivel como estaba', () => {
    for (const n of casos()) expect(traspuesto(traspuesto(n))).toEqual(n);
  });

  test('cada boca da al mismo túnel, y lo que hay tras la meta es lo mismo', () => {
    for (const n of casos()) {
      const t = traspuesto(n);
      const [a, b] = [indexar(n.pistas), indexar(t.pistas)];
      n.pistas.forEach((p, i) => {
        expect(tunelDe(t.pistas, b, t.pistas[i]!)).toBe(tunelDe(n.pistas, a, p));
        if (p.tipo === 'tunel' && p.item) expect(interiorDe(t.pistas[i]!)).toBe(TRASPUESTO[interiorDe(p)]);
      });
      const inicio = a(n.inicio!.x, n.inicio!.y)!;
      expect([...trasLaMeta(t.pistas, b, inicio)].sort()).toEqual([...trasLaMeta(n.pistas, a, inicio)].sort());
    }
  });

  test('el validador dice lo mismo, en las mismas casillas, y su ruta es igual de larga y se puede jugar', () => {
    let conRuta = 0;
    for (const n of casos()) {
      const [a, b] = [analizar(n), analizar(traspuesto(n))];
      expect(b.avisos.map((v) => [v.codigo, v.mensaje, claves(v.casillas)])).toEqual(a.avisos.map((v) => [v.codigo, v.mensaje, alReves(v.casillas)]));
      expect(alReves(b.alcanzables)).toEqual(claves(a.alcanzables));
      expect(b.ruta?.length).toBe(a.ruta?.length);
      if (!b.ruta || n.id !== 'conTuneles') continue;
      conRuta++;
      const c = new Conductor(traspuesto(sinItems(n)), { ...jugadorInicial({ llaveN: 9 }), energia: 3 });
      seguirRuta(c, b.ruta);
      expect(c.estado.fin).toBe('nivelCompleto');
    }
    expect(conRuta).toBeGreaterThan(10);
  });
  /** Solo quedan los túneles: una bomba en la ruta no la cierra, pero mata al bot. */
  const sinItems = (n: Nivel): Nivel => ({ ...n, pistas: n.pistas.map((p) => (p.tipo === 'tunel' ? p : { ...p, item: undefined })) });

  test('el mapa y la niebla enseñan lo mismo con todo descubierto y con casi nada', () => {
    for (const n of casos().slice(0, 25)) {
      const t = traspuesto(n);
      const [a, b] = [new Conductor(n), new Conductor(t)];
      for (const descubiertos of [a.estado.descubiertos, [...new Set(n.pistas.map((p) => p.bloque))]]) {
        const abiertos = n.pistas.flatMap((p, i) => (p.item === 'tunelMeta' ? [i] : []));
        const [ea, eb] = [a, b].map((c) => ({ ...c.estado, descubiertos, tunelesAbiertos: abiertos }));
        const orden = (v: unknown): string[] => (v as unknown[]).map((e) => JSON.stringify(ordenado(e))).sort();
        const [ma, mb] = [resumenMapa(a.laberinto, ea!), resumenMapa(b.laberinto, eb!)];
        for (const que of ['casillas', 'salidas', 'bocas', 'compuertas'] as const) expect(orden(mb[que]), que).toEqual(orden(trasponer(ma[que])));
        expect(salidasConNiebla(b.laberinto, eb!)).toHaveLength(salidasConNiebla(a.laberinto, ea!).length);
        n.pistas.forEach((_, i) => expect(fundidosDe(b.laberinto, eb!, i, 10)).toHaveLength(fundidosDe(a.laberinto, ea!, i, 10).length));
        expect(resumenHud(eb!)).toEqual(resumenHud(ea!));
      }
    }
  });
});

describe('formato', () => {
  test('un túnel vertical se guarda y se lee igual, y solo lo distinguen sus brazos', () => {
    const n = traspuesto(nivel([pista(0, 0, 'E'), ...eureka(1, 0)]));
    const texto = escribirNivel(n);
    expect(texto).toContain('{ "x": 0, "y": 1, "bloque": "1", "tipo": "tunel", "brazos": "NS", "item": "tunelMeta" }');
    expect(escribirNivel(leerNivel(texto))).toBe(texto);
  });

  test('los niveles de siempre se escriben con los mismos bytes', () => {
    for (const id of NIVELES) {
      const texto = escribirNivel(original(id));
      expect(escribirNivel(leerNivel(texto))).toBe(texto);
      for (const p of original(id).pistas) if (p.tipo === 'tunel') expect(ejeTunel(p)).toBe('H');
    }
  });

  test('en palabras: solo se dice si es vertical', () => {
    expect(describirPista(tunel(3, 4))).toBe('D5 · zona 1 · túnel');
    expect(describirPista(pista(3, 4, 'NS', { tipo: 'tunel' }))).toBe('D5 · zona 1 · túnel vertical');
  });
});

describe('piezas sueltas, cortadas o mezcladas', () => {
  const V = (x: number, y: number, item?: ItemId): PistaNivel => pista(x, y, 'NS', { tipo: 'tunel', ...(item && { item }) });

  test('una boca vertical y otra horizontal no son del mismo túnel', () => {
    for (const pistas of [
      [tunel(1, 1, 'tunel'), tunel(2, 1), V(3, 1, 'tunelSalida')],
      [V(1, 1, 'tunel'), V(1, 2), tunel(1, 3, 'tunelSalida')],
    ]) {
      expect(pistas.map((p) => tunelDe(pistas, indexar(pistas), p))).toEqual([0, undefined, undefined]);
      expect(analizar(nivel(pistas, { inicio: { x: 1, y: 1 } })).avisos.map((a) => a.codigo)).toContain('tunelIncompleto');
    }
  });

  test('con cualquier mezcla de piezas nada lanza una excepción: ni leerlo, ni analizarlo, ni jugarlo', () => {
    const serie = { azar: 5 };
    const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
    const PIEZAS: readonly (ItemId | undefined)[] = ['tunel', 'tunelMeta', 'tunelSalida', 'pasarNivel', undefined];
    const BRAZOS = ['EO', 'NS', 'NS', 'EO', 'N', 'E', '', 'NSEO', 'SE'];
    for (let i = 0; i < 150; i++) {
      const pistas = Array.from({ length: 25 }, (_, k) =>
        pista(k % 5, Math.floor(k / 5), BRAZOS[entero(BRAZOS.length)]!, { tipo: entero(5) ? 'tunel' : 'pista', bloque: String(entero(2)), ...(PIEZAS[entero(5)] && { item: PIEZAS[entero(5)] }) }),
      ).filter(() => entero(6) > 0);
      if (!pistas.length) continue;
      const n = nivel(pistas, { ancho: 5, alto: 5, inicio: { x: pistas[0]!.x, y: pistas[0]!.y } });
      expect(leerNivel(escribirNivel(n)).pistas).toHaveLength(pistas.length);
      analizar(n, { limiteEstados: 3000 });
      const c = new Conductor(n, jugadorInicial({ llaveN: 9, salto: 9 }));
      for (let p = 0; p < 200 && !c.estado.fin; p++) c.paso({ ...hacia(LADOS[entero(4)]!), usarItem: entero(5) === 0, elegir: entero(2) ? 'llaveN' : 'salto' });
      resumenMapa(crearLaberinto(n), c.estado);
    }
  });
});
