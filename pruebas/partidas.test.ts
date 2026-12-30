// Partidas enteras en los niveles de v1: un bot que llega a la meta y partidas al azar que vigilan
// en cada paso lo que nunca debe ocurrir.
import { describe, expect, test } from 'vitest';
import { analizar, type PasoRuta } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { intersecta, type Caja } from '../src/nucleo/geometria.ts';
import type { Nivel } from '../src/nucleo/nivel.ts';
import { solidosFijos } from '../src/nucleo/pistas.ts';
import type { Entrada } from '../src/nucleo/sim/estado.ts';
import { aVelocidad, Conductor, murosMoviles, seguirRuta } from './conductor.ts';
import { original } from './niveles.ts';

const VELOCIDADES = [188, 600, 1500];

describe('el bot llega a la meta', () => {
  for (const id of ['n0', 'n1', 'prueba']) {
    test.each(VELOCIDADES)(`${id} por la ruta más corta a %i px/s`, (velocidad) => {
      const nivel = original(id);
      const c = new Conductor(nivel, aVelocidad(velocidad, { salto: 5 }));

      seguirRuta(c, analizar(nivel).ruta!);

      expect(c.estado.fin).toBe('nivelCompleto');
    });
  }

  /** Ruta que no necesita volar. */
  const sinRampas = (nivel: Nivel): readonly PasoRuta[] =>
    analizar({ ...nivel, pistas: nivel.pistas.filter((p) => p.tipo !== 'rampa') }).ruta!;

  for (const id of ['n0', 'n1']) {
    test.each(VELOCIDADES)(`${id} sin usar rampas a %i px/s`, (velocidad) => {
      const nivel = original(id);
      const c = new Conductor(nivel, aVelocidad(velocidad));

      seguirRuta(c, sinRampas(nivel));

      expect(c.estado.fin).toBe('nivelCompleto');
    });
  }
});

// ---------------------------------------------------------------------------
// Partidas al azar
// ---------------------------------------------------------------------------

/** Franja de 2 px de cada lado, escrita aparte de `pistas.ts` para no comprobarla consigo misma. */
const FRANJA = {
  N: { x: 30, y: 0, w: 40, h: 2 },
  S: { x: 30, y: 98, w: 40, h: 2 },
  E: { x: 98, y: 30, w: 2, h: 40 },
  O: { x: 0, y: 30, w: 2, h: 40 },
};

/** Lanza un error si el estado incumple algo que debe cumplirse siempre. */
function vigilar(c: Conductor): void {
  const { nivel, estado } = c;
  const { carro, puerta, vuelo } = estado;
  const fallo = (motivo: string): never => {
    throw new Error(`${motivo} en el paso ${estado.paso} de ${nivel.id}: ${JSON.stringify(estado)}`);
  };
  if (![carro.x, carro.y].every(Number.isFinite)) fallo('Posición no válida');
  if (Object.values(estado.jugador.bolsa).some((n) => n < 0)) fallo('Bolsa en negativo');
  if (vuelo) {
    const entre = (v: number, a: number, b: number): boolean => v >= Math.min(a, b) && v <= Math.max(a, b);
    const { desde, hasta } = vuelo;
    if (!entre(carro.x, desde.x, hasta.x) || !entre(carro.y, desde.y, hasta.y)) fallo('Fuera de la línea de vuelo');
    if (estado.paso >= vuelo.inicio + vuelo.duracion) fallo('Vuelo que no termina');
    return;
  }
  if (estado.fin === 'muerte') return; // puede haber caído fuera de las pistas

  // Pistas que toca el carro: 1, 2 si está cruzando, y ninguna casilla vacía.
  const vistas = new Set<number>();
  for (const x of [carro.x, carro.x + 20]) {
    for (const y of [carro.y, carro.y + 20]) {
      const tx = Math.floor(x / 100);
      const ty = Math.floor(y / 100);
      const casilla: Caja = { x: tx * 100, y: ty * 100, w: 100, h: 100 };
      if (!intersecta(casilla, carro)) continue; // solo toca el borde
      const i = c.laberinto.en(tx, ty);
      if (i === undefined) return fallo('Fuera de las pistas');
      vistas.add(i);
    }
  }
  for (const i of vistas) {
    const p = nivel.pistas[i]!;
    const solidos: Caja[] = solidosFijos(p);
    if (puerta?.pista === i) solidos.push(FRANJA[puerta.lado]);
    for (const s of solidos) {
      if (intersecta({ ...s, x: s.x + p.x * 100, y: s.y + p.y * 100 }, carro)) fallo('Dentro de un sólido');
    }
  }

  // La puerta que se ve es la única sólida que no viene de la forma de la pista.
  for (const i of new Set([...vistas, ...(puerta ? [puerta.pista] : [])])) {
    const p = nivel.pistas[i]!;
    const solidas = murosMoviles(c, i).filter((m) => !m.solo);
    const visibles = puerta?.pista === i ? [FRANJA[puerta.lado]] : [];
    if (solidas.length !== visibles.length) fallo('La puerta visible no coincide con la sólida');
    visibles.forEach((v, n) => {
      const s = solidas[n]!;
      if (s.x !== p.x * 100 + v.x || s.y !== p.y * 100 + v.y || s.w !== v.w || s.h !== v.h) fallo('Puerta desplazada');
    });
  }
  if (estado.fase === 'activo' && !estado.descubiertos.includes(estado.bloqueActivo)) fallo('Bloque activo sin descubrir');
}

interface Azar {
  azar: number;
}

/** Entradas al azar: mantiene cada dirección un rato para llegar lejos. */
function* pulsaciones(serie: Azar): Generator<Partial<Entrada>, never> {
  const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
  for (;;) {
    const dx = (entero(3) - 1) as Entrada['dx'];
    const dy = (entero(3) - 1) as Entrada['dy'];
    const mira = dx ? (dx > 0 ? 'E' : 'O') : dy ? (dy > 0 ? 'S' : 'N') : null;
    for (let n = 5 + entero(40); n > 0; n--) {
      yield { dx, dy, mira, usarItem: entero(40) === 0, siguienteItem: entero(60) === 0 };
    }
  }
}

/**
 * Juega `pasos` pasos en partidas de hasta 500. La primera sale del inicio del nivel y las demás,
 * de una pista cualquiera, para que no todas recorran los mismos bloques.
 */
function jugarAlAzar(id: string, pasos: number, velocidad: number, semilla: number, revisar = vigilar) {
  const base = original(id);
  const serie: Azar = { azar: semilla };
  const pisables = base.pistas.filter((p) => p.tipo !== 'abismo' && p.tipo !== 'agua');
  const teclas = pulsaciones(serie);
  const visitadas = new Set<number>();
  const cuenta: Record<string, number> = {};
  const finales: string[] = [];
  let nivel = base;
  for (let dados = 0; dados < pasos; ) {
    const c = new Conductor(nivel, aVelocidad(velocidad, { salto: 20 }), semilla);
    for (let n = 0; n < 500 && dados < pasos && !c.estado.fin; n++, dados++) {
      c.paso(teclas.next().value);
      visitadas.add(c.estado.actual);
      revisar(c);
    }
    for (const e of c.eventos) cuenta[e.tipo] = (cuenta[e.tipo] ?? 0) + 1;
    finales.push(JSON.stringify(c.estado));
    const { x, y } = pisables[Math.floor(siguienteAzar(serie) * pisables.length)]!;
    nivel = { ...base, inicio: { x, y } };
  }
  return { visitadas: visitadas.size / base.pistas.length, cuenta, finales };
}

describe('partidas al azar', () => {
  for (const id of ['n0', 'n1', 'prueba']) {
    test(`${id}: 60.000 pasos sin incumplir nada`, () => {
      const { visitadas, cuenta } = jugarAlAzar(id, 60_000, 188, 7);

      // Que de verdad recorra el nivel y vuele.
      expect(visitadas).toBeGreaterThan(0.8);
      for (const tipo of ['despegue', 'aterrizaje']) expect(cuenta[tipo], tipo).toBeGreaterThan(100);
    });

    test.each([600, 1500])(`${id}: 20.000 pasos a %i px/s`, (velocidad) => {
      jugarAlAzar(id, 20_000, velocidad, 11);
    });
  }

  test('las mismas entradas y la misma semilla dan el mismo estado', () => {
    for (const id of ['n0', 'n1', 'prueba']) {
      const nada = (): void => {};
      const una = jugarAlAzar(id, 10_000, 188, 3, nada);

      expect(jugarAlAzar(id, 10_000, 188, 3, nada)).toEqual(una);
      expect(jugarAlAzar(id, 10_000, 188, 4, nada).finales).not.toEqual(una.finales);
    }
  });

  test('el estado sobrevive a JSON sin perder nada', () => {
    jugarAlAzar('n1', 3000, 188, 5, ({ estado }) => {
      if (estado.paso % 50 === 0) expect(JSON.parse(JSON.stringify(estado))).toEqual(estado);
    });
  });
});
