// Partidas enteras en los niveles de v1: un bot que llega a la meta y partidas al azar que vigilan
// en cada paso lo que nunca debe ocurrir.
import { describe, expect, test } from 'vitest';
import { analizar, type PasoRuta } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { contiene, intersecta, type Caja } from '../src/nucleo/geometria.ts';
import { ITEMS, type ItemId } from '../src/nucleo/items.ts';
import { limites, resumenMapa, ventanaMapa, type Limites } from '../src/nucleo/mapa.ts';
import type { Nivel } from '../src/nucleo/nivel.ts';
import { solidosFijos, VECINO } from '../src/nucleo/pistas.ts';
import { ATURDIDO_MS, MUERTE_MS, MUERTE_SALTABLE_MS, pasos as enPasos, REBOTE_PX } from '../src/nucleo/constantes.ts';
import { aturdido } from '../src/nucleo/sim/choque.ts';
import { muerto, pasosMuerto } from '../src/nucleo/sim/danio.ts';
import type { Entrada, Evento, Origen } from '../src/nucleo/sim/estado.ts';
import { aVelocidad, Conductor, murosMoviles, seguirRuta } from './conductor.ts';
import { original } from './niveles.ts';

const VELOCIDADES = [188, 600, 1500];

/** Llaves de partida: la de n0 la suelta el jefe, que llega en la fase 5. Las demás se recogen por el camino. */
const DE_REGALO: Record<string, number> = { n0: 1, n1: 0, prueba: 0 };

describe('el bot llega a la meta', () => {
  for (const id of ['n0', 'n1', 'prueba']) {
    test.each(VELOCIDADES)(`${id} por la ruta más corta a %i px/s`, (velocidad) => {
      const nivel = original(id);
      const c = new Conductor(nivel, aVelocidad(velocidad, { salto: 5, llaveN: DE_REGALO[id] }));

      seguirRuta(c, analizar(nivel).ruta!);

      expect(c.estado.fin).toBe('nivelCompleto');
      expect(c.estado.jugador.bolsa.llaveN).toBe(0);
    });
  }

  /** Ruta que no necesita volar. */
  const sinRampas = (nivel: Nivel): readonly PasoRuta[] =>
    analizar({ ...nivel, pistas: nivel.pistas.filter((p) => p.tipo !== 'rampa') }).ruta!;

  for (const id of ['n0', 'n1']) {
    test.each(VELOCIDADES)(`${id} sin usar rampas a %i px/s`, (velocidad) => {
      const nivel = original(id);
      const c = new Conductor(nivel, aVelocidad(velocidad, { llaveN: DE_REGALO[id] }));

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

const BRAZOS = {
  N: { x: 30, y: 0, w: 40, h: 30 },
  S: { x: 30, y: 70, w: 40, h: 30 },
  E: { x: 70, y: 30, w: 30, h: 40 },
  O: { x: 0, y: 30, w: 30, h: 40 },
};

/** El carro, siempre dentro de la ventana del minimapa; y en el resumen, nada de un bloque sin descubrir. */
function vigilarMapa({ nivel, laberinto, estado }: Conductor, fallo: (motivo: string) => never): void {
  let lim = LIMITES.get(nivel.pistas);
  if (!lim) LIMITES.set(nivel.pistas, (lim = limites(nivel.pistas)));
  const [x, y] = [estado.carro.x / 100, estado.carro.y / 100];
  const v = ventanaMapa(lim, x + 0.1, y + 0.1);
  const holgura = 1e-9;
  if (x < v.x - holgura || y < v.y - holgura || x + 0.2 > v.x + v.lado + holgura || y + 0.2 > v.y + v.lado + holgura) {
    fallo('Carro fuera del minimapa');
  }
  const { casillas, salidas, bocas, puerta } = resumenMapa(laberinto, estado);
  for (const p of [...casillas, ...salidas, ...bocas, ...(puerta ? [puerta] : [])]) {
    if (!estado.descubiertos.includes(nivel.pistas[laberinto.en(p.x, p.y)!]!.bloque)) fallo('El minimapa delata un bloque');
  }
}
/** Hay tope justo en los lados hacia los que se empuja sin moverse. */
function vigilarTopes(
  { estado }: Conductor,
  { dx = 0, dy = 0 }: Partial<Entrada>,
  nuevos: readonly Evento[],
  fallo: (motivo: string) => never,
): void {
  const { carro, topes, vuelo, fin } = estado;
  if (vuelo || muerto(estado) || fin || aturdido(estado)) {
    if (topes.length) fallo('Tope sin estar conduciendo');
    return;
  }
  // Ahí no lo mueve la entrada.
  if (nuevos.some((e) => ['aterrizaje', 'reaparicion', 'caidaPuente'].includes(e.tipo))) return;
  const quieto = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3;
  const esperados = [
    ...(dx && quieto(carro.x, carro.previa.x) ? [dx > 0 ? 'E' : 'O'] : []),
    ...(dy && quieto(carro.y, carro.previa.y) ? [dy > 0 ? 'S' : 'N'] : []),
  ];
  if (JSON.stringify(topes) !== JSON.stringify(esperados)) fallo(`Topes ${topes} en lugar de ${esperados}`);
}
/** Aturdido, el carro solo retrocede lo justo dentro de su pista, y ni choca otra vez ni despega. */
function vigilarChoque(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { estado, nivel } = c;
  const { carro, actual, aturdidoHasta, paso, rebote } = estado;
  const antes = CHOQUES.get(c);
  if (nuevos.some((e) => e.tipo === 'golpe' && !DE_PROYECTIL.has(e.origen)) && !muerto(estado) && !aturdido({ ...estado, paso: paso + 1 })) fallo('Golpe sin aturdimiento');
  if (nuevos.some((e) => e.tipo === 'escudoGastado') && aturdidoHasta > paso) fallo('Aturdido con el escudo');
  if (aturdidoHasta === paso + enPasos(ATURDIDO_MS) + 1) {
    CHOQUES.set(c, { x: carro.x, y: carro.y, actual });
    if (antes && aturdido(estado)) fallo('Dos choques seguidos');
    return;
  }
  if (!aturdido(estado) || !antes) return void CHOQUES.delete(c);
  if (estado.vuelo || nuevos.some((e) => ['despegue', 'itemRecogido', 'bloqueDescubierto'].includes(e.tipo) || (e.tipo === 'golpe' && !DE_PROYECTIL.has(e.origen)))) fallo('Actúa aturdido');
  const p = nivel.pistas[actual]!;
  if (actual !== antes.actual || !contiene({ x: p.x * 100, y: p.y * 100, w: 100, h: 100 }, carro)) fallo('El rebote lo saca de su pista');
  const [dx, dy] = [carro.x - antes.x, carro.y - antes.y];
  if (Math.abs(dx) + Math.abs(dy) > REBOTE_PX + 1e-6) fallo('Rebote demasiado largo');
  const [vx, vy] = VECINO[rebote!];
  if (dx * vx < 0 || dy * vy < 0 || (vx ? dy : dx) !== 0) fallo('Rebote hacia otro lado');
}
/** La muerte dura lo suyo, y solo se acorta usando item pasado el primer segundo. Mientras tanto no ocurre nada más. */
function vigilarMuerte(c: Conductor, { usarItem = false }: Partial<Entrada>, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { estado } = c;
  const desde = MUERTES.get(c);
  if (nuevos.some((e) => e.tipo === 'muerte')) {
    if (desde !== undefined || pasosMuerto(estado) !== 0) fallo('Muere dos veces');
    return void MUERTES.set(c, estado.paso);
  }
  if (desde === undefined) return muerto(estado) ? fallo('Muerto sin haber muerto') : undefined;
  const lleva = estado.paso - desde;
  const toca = lleva === enPasos(MUERTE_MS) || (usarItem && lleva >= enPasos(MUERTE_SALTABLE_MS));
  const termina = nuevos.some((e) => e.tipo === 'reaparicion' || e.tipo === 'gameOver');
  const suyos = nuevos.filter((e) => !DEL_COMBATE.has(e.tipo));
  if (termina !== toca || suyos.length > (toca ? 2 : 0)) fallo(`La muerte va por el paso ${lleva}`);
  if (termina) MUERTES.delete(c);
}
const MUERTES = new WeakMap<Conductor, number>();

/** Dañan sin aturdir. */
const DE_PROYECTIL: ReadonlySet<Origen> = new Set<Origen>(['tnt', 'mortero', 'laser', 'bolaFuego']);
/** Lo que sigue ocurriendo con el jugador muerto. */
const DEL_COMBATE: ReadonlySet<Evento['tipo']> = new Set<Evento['tipo']>(['explosion']);

/** Ninguno vive más de lo suyo ni daña dos veces. Lo que ha dañado cada uno se apunta aparte de su `haDaniado`. */
function vigilarProyectiles(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { estado, nivel } = c;
  const antes = VISTOS.get(c) ?? new Map<object, { desde: number; haDaniado: boolean }>();
  const ahora: typeof antes = new Map();
  let daniados = 0;
  for (const p of estado.proyectiles) {
    const { desde, haDaniado } = antes.get(p) ?? { desde: estado.paso, haDaniado: false };
    if (haDaniado && !p.haDaniado) fallo('Un proyectil puede volver a dañar');
    if (p.haDaniado && !haDaniado) daniados++;
    ahora.set(p, { desde, haDaniado: p.haDaniado });
    if (!p.vivo) fallo('Proyectil muerto sin quitar');
    const edad = estado.paso - desde;
    // Un disparo cruza la rejilla entera a 282 px/s; una carga dura lo suyo.
    const maxima = 'acabaEn' in p ? p.acabaEn - p.puestoEn : Math.ceil(((Math.max(nivel.ancho, nivel.alto) * 100 + 200) / 282) * 60);
    if (edad >= maxima) fallo('Proyectil más allá de su tiempo');
  }
  for (const p of antes.keys()) if (!ahora.has(p) && 'haDaniado' in p && p.haDaniado && !antes.get(p)!.haDaniado) daniados++; // dañó y se fue a la vez
  const golpes = nuevos.filter((e) => (e.tipo === 'golpe' || e.tipo === 'escudoGastado') && DE_PROYECTIL.has(e.origen)).length;
  if (golpes !== daniados) fallo('Golpes que no corresponden a un proyectil nuevo');
  if (estado.proyectiles.length > 60) fallo('Demasiados proyectiles');
  VISTOS.set(c, ahora);
}
const VISTOS = new WeakMap<Conductor, Map<object, { desde: number; haDaniado: boolean }>>();

/** Cada secreto se encuentra una vez, donde toca, y no se pierde. */
function vigilarSecretos(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { nivel, estado } = c;
  const antes = HALLADOS.get(c) ?? [];
  const recien = nuevos.flatMap((e) => (e.tipo === 'secretoEncontrado' ? e.pista : []));
  if (JSON.stringify(estado.secretos) !== JSON.stringify([...antes, ...recien])) fallo('Secretos que cambian sin encontrarlos');
  if (new Set(estado.secretos).size !== estado.secretos.length) fallo('Secreto repetido');
  if (recien.length) HALLADOS.set(c, [...estado.secretos]);
  const p = nivel.pistas[estado.actual]!;
  const seGana = p.item !== undefined && ['dinero', 'sumarItem'].includes(ITEMS[p.item].efecto.tipo);
  for (const i of recien) {
    if (i !== estado.actual || !p.secreto) fallo('Secreto fuera de su sitio');
    if (seGana && !nuevos.some((e) => e.tipo === 'itemRecogido')) fallo('Secreto a destiempo');
  }
  // En la pista de inicio se está sin haber entrado.
  const [x, y] = [nivel.inicio!.x, nivel.inicio!.y];
  if (p.secreto && !seGana && (p.x !== x || p.y !== y) && !estado.secretos.includes(estado.actual)) fallo('Secreto sin encontrar');
}
const HALLADOS = new WeakMap<Conductor, number[]>();

/** Dónde estaba el carro al chocar, mientras dura el aturdimiento. */
const CHOQUES = new WeakMap<Conductor, { x: number; y: number; actual: number }>();
const LIMITES = new WeakMap<Nivel['pistas'], Limites>();

/** Lanza un error si el estado incumple algo que debe cumplirse siempre. */
function vigilar(c: Conductor, entrada: Partial<Entrada>, nuevos: readonly Evento[]): void {
  const { nivel, estado } = c;
  const { carro, puerta, vuelo } = estado;
  const fallo = (motivo: string): never => {
    throw new Error(`${motivo} en el paso ${estado.paso} de ${nivel.id}: ${JSON.stringify(estado)}`);
  };
  vigilarMapa(c, fallo);
  vigilarTopes(c, entrada, nuevos, fallo);
  vigilarChoque(c, nuevos, fallo);
  vigilarMuerte(c, entrada, nuevos, fallo);
  vigilarSecretos(c, nuevos, fallo);
  vigilarProyectiles(c, nuevos, fallo);
  if (![carro.x, carro.y].every(Number.isFinite)) fallo('Posición no válida');
  const { jugador, ganado, escudoActivo } = estado;
  const contadores = [...Object.values(jugador.bolsa), ...Object.values(ganado), jugador.dinero, jugador.vidas, jugador.energia];
  if (contadores.some((n) => !(n >= 0))) fallo('Contador en negativo');
  if (jugador.energia > jugador.vehiculo.energiaMax) fallo('Energía por encima del máximo');
  if (jugador.energia === 0 && !muerto(estado)) fallo('Vivo sin energía');
  if (escudoActivo && jugador.bolsa.escudo === 0) fallo('Escudo encendido sin tener ninguno');
  if (vuelo) {
    const entre = (v: number, a: number, b: number): boolean => v >= Math.min(a, b) && v <= Math.max(a, b);
    const { desde, hasta } = vuelo;
    if (!entre(carro.x, desde.x, hasta.x) || !entre(carro.y, desde.y, hasta.y)) fallo('Fuera de la línea de vuelo');
    if (estado.paso >= vuelo.inicio + vuelo.duracion) fallo('Vuelo que no termina');
    return;
  }
  if (muerto(estado)) return; // puede haber caído fuera de las pistas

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
  // En un puente nunca se está en un brazo del eje que no es el suyo.
  const { ejePuente } = estado;
  const puente = nivel.pistas[estado.actual]!;
  if (ejePuente) {
    if (puente.tipo !== 'puente') fallo('Eje de puente fuera de un puente');
    const ajenos: Caja[] = ejePuente === 'H' ? [BRAZOS.N, BRAZOS.S] : [BRAZOS.E, BRAZOS.O];
    if (ajenos.some((b) => intersecta({ ...b, x: b.x + puente.x * 100, y: b.y + puente.y * 100 }, carro))) {
      fallo('Fuera de su eje en un puente');
    }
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
      yield { dx, dy, mira, usarItem: entero(12) === 0, siguienteItem: entero(12) === 0 };
    }
  }
}

const REPARTIBLES: readonly ItemId[] = [
  'moneda', 'escudo', 'llanta', 'bomba', 'muro', 'muroGrande', 'clavos', 'peaje', 'robaObjetos', 'bomba', 'muroGrande',
];

/**
 * El mismo nivel con otro item en casi la mitad de sus pistas: en los de v1 apenas hay con qué hacerse daño. Y una de
 * cada cinco es un secreto, tenga lo que tenga.
 */
function conMasItems(nivel: Nivel, serie: Azar): Nivel {
  const pistas = nivel.pistas.map((p) => {
    const marca = siguienteAzar(serie) < 0.2 && { secreto: true as const };
    if (p.tipo !== 'pista' || siguienteAzar(serie) > 0.4) return { ...p, ...marca };
    return { ...p, ...marca, item: REPARTIBLES[Math.floor(siguienteAzar(serie) * REPARTIBLES.length)]! };
  });
  return { ...nivel, pistas };
}

/** Lanza un error si en la partida se recogió dos veces un item que no es permanente. */
function sinRepetir({ nivel, eventos }: Conductor): void {
  const recogidos = eventos.flatMap((e) => (e.tipo === 'itemRecogido' && !ITEMS[e.item].permanente ? `${e.item} en ${e.x}, ${e.y}` : []));
  const repetido = recogidos.find((r, i) => recogidos.indexOf(r) !== i);
  if (repetido) throw new Error(`Recogido dos veces en ${nivel.id}: ${repetido}`);
}

/**
 * Juega `pasos` pasos en partidas de hasta 500. Una de cada dos lleva más items, y empieza con pocas vidas y 1 de energía. La primera sale del inicio del nivel y las demás,
 * de una pista cualquiera, para que no todas recorran los mismos bloques. De esas, la mitad empieza
 * en una rampa, un puente o un túnel, que es donde hay más reglas.
 */
function jugarAlAzar(id: string, pasos: number, velocidad: number, semilla: number, revisar = vigilar) {
  const base = original(id);
  const serie: Azar = { azar: semilla };
  const pisables = base.pistas.filter((p) => p.tipo !== 'abismo' && p.tipo !== 'agua');
  const especiales = pisables.filter((p) => p.tipo !== 'pista');
  const teclas = pulsaciones(serie);
  const visitadas = new Set<number>();
  const cuenta: Record<string, number> = {};
  const finales: string[] = [];
  let nivel = base;
  for (let dados = 0; dados < pasos; ) {
    // De dos en dos, para que las haya de las que empiezan en cualquier pista y en las especiales.
    const peligrosa = finales.length % 4 > 1;
    const jugador = aVelocidad(velocidad, { salto: 20, sierra: 20, escudo: 2, tnt: 3, llaveN: 5 });
    if (peligrosa) Object.assign(jugador, { vidas: finales.length % 3, energia: 1 });
    const c = new Conductor(peligrosa ? conMasItems(nivel, serie) : nivel, jugador, semilla);
    for (let n = 0; n < 500 && dados < pasos && !c.estado.fin; n++, dados++) {
      const entrada = teclas.next().value;
      const lleva = pasosMuerto(c.estado);
      const nuevos = c.paso(entrada);
      if (lleva !== null && !muerto(c.estado) && lleva + 1 < enPasos(MUERTE_MS)) cuenta.muerteSaltada = (cuenta.muerteSaltada ?? 0) + 1;
      visitadas.add(c.estado.actual);
      revisar(c, entrada, nuevos);
    }
    sinRepetir(c);
    for (const e of c.eventos) cuenta[e.tipo] = (cuenta[e.tipo] ?? 0) + 1;
    finales.push(JSON.stringify(c.estado));
    const lista = finales.length % 2 ? especiales : pisables;
    const { x, y } = lista[Math.floor(siguienteAzar(serie) * lista.length)]!;
    nivel = { ...base, inicio: { x, y } };
  }
  return { visitadas: visitadas.size / base.pistas.length, cuenta, finales };
}

describe('partidas al azar', () => {
  // Sucesos que deben darse en cada nivel para que la prueba valga de algo. n0 tiene un solo bloque y
  // ningún puente; n1, un único puente entre 203 pistas, que se rompe en puentes-tuneles.test.ts.
  const EN_TODOS = [
    'despegue', 'aterrizaje', 'tunelAbierto', 'nivelCompleto',
    'itemRecogido', 'itemDestruido', 'golpe', 'escudo', 'escudoGastado', 'muerte', 'reaparicion', 'gameOver', 'secretoEncontrado', 'muerteSaltada',
    'explosion',
  ];
  const CON_BLOQUES = [...EN_TODOS, 'puertaCerrada', 'bloqueDescubierto'];
  for (const [id, sucesos] of [['n0', EN_TODOS], ['n1', CON_BLOQUES], ['prueba', [...CON_BLOQUES, 'puenteRoto', 'caidaPuente']]] as const) {
    test(`${id}: 90.000 pasos sin incumplir nada`, () => {
      const { visitadas, cuenta } = jugarAlAzar(id, 90_000, 188, 7);

      expect(visitadas).toBeGreaterThan(0.8);
      expect(Object.keys(cuenta)).toEqual(expect.arrayContaining([...sucesos]));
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
