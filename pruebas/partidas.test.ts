// Partidas enteras en los niveles de v1: un bot que llega a la meta y partidas al azar que vigilan
// en cada paso lo que nunca debe ocurrir.
import { describe, expect, test } from 'vitest';
import { analizar, type PasoRuta } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { cocheDe, vehiculoCon } from '../src/nucleo/coches.ts';
import { contiene, intersecta, type Caja } from '../src/nucleo/geometria.ts';
import { ITEMS, seGana, SELECTOR, type ItemId } from '../src/nucleo/items.ts';
import { limites, resumenMapa, ventanaMapa, type Limites } from '../src/nucleo/mapa.ts';
import { ejeTunel, type Nivel, type PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS, OPUESTO, solidosFijos, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { ESCUDO_ESPERA_MS, ESCUDO_MS, MUERTE_MS, MUERTE_SALTABLE_MS, pasos as enPasos, PISTA, REBOTE_PX } from '../src/nucleo/constantes.ts';
import { aturdido, rebotando } from '../src/nucleo/sim/choque.ts';
import { estaLleno, sierraActiva } from '../src/nucleo/sim/recoger.ts';
import { muerto, pasosMuerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial, type Entrada, type Evento, type Origen } from '../src/nucleo/sim/estado.ts';
import { VEHICULO_V1, type Vehiculo } from '../src/nucleo/vehiculos.ts';
import { aVelocidad, Conductor, murosMoviles, seguirRuta } from './conductor.ts';
import { conTuneles, nivel, original, pista, sinJefes, traspuesto } from './niveles.ts';

const VELOCIDADES = [188, 600, 1500];

/** Llaves de partida: la de n0 la suelta el jefe, que aquí no está; con él se gana en jefe.test.ts. Las demás se recogen por el camino. */
const DE_REGALO: Record<string, number> = { n0: 1, n1: 0, prueba: 0 };

describe('el bot llega a la meta', () => {
  for (const id of ['n0', 'n1', 'prueba']) {
    test.each(VELOCIDADES)(`${id} por la ruta más corta a %i px/s`, (velocidad) => {
      const nivel = original(id);
      const c = new Conductor(sinJefes(nivel), aVelocidad(velocidad, { salto: 5, llaveN: DE_REGALO[id] }));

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
      const c = new Conductor(sinJefes(nivel), aVelocidad(velocidad, { llaveN: DE_REGALO[id] }));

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
  if (rebotando(estado)) return;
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
  const choca = (tipo: 'golpe' | 'escudoGastado'): boolean => nuevos.some((e) => e.tipo === tipo && !DE_PROYECTIL.has(e.origen));
  if (choca('golpe') && !muerto(estado) && !aturdido({ ...estado, paso: paso + 1 })) fallo('Golpe sin aturdimiento');
  if (choca('escudoGastado') && !choca('golpe') && aturdidoHasta > paso) fallo('Aturdido con el escudo');
  if (aturdidoHasta > paso && aturdidoHasta !== antes?.hasta) {
    const de = nuevos.flatMap((e) => (e.tipo === 'golpe' ? e.origen : e.tipo === 'itemRecogido' ? 'item' : []));
    const dura = aturdidoHasta - paso - 1;
    const esperado = de.includes('jefe') ? 12 : de.some((o) => o !== 'tnt' && DE_PROYECTIL.has(o as Origen)) ? 6 : 21;
    if (dura !== esperado && dura !== 21) fallo(`Aturdido ${dura} pasos en lugar de ${esperado}`);
    // Un disparo puede alargar un poco un aturdimiento que se estaba acabando; un segundo choque, no.
    const seguido = antes !== undefined && paso < antes.hasta;
    if (seguido && dura !== 6) fallo('Dos choques seguidos');
    CHOQUES.set(c, seguido ? { ...antes, hasta: aturdidoHasta } : { x: carro.x, y: carro.y, actual, hasta: aturdidoHasta });
    return;
  }
  if (!aturdido(estado) || !antes) return void CHOQUES.delete(c);
  // Aturdido, su sierra aún puede cortar a un jefe, y eso lo empuja de nuevo.
  if (nuevos.some((e) => (e.tipo === 'jefeHerido' || e.tipo === 'jefeDerrotado') && e.con === 'sierra')) return void CHOQUES.set(c, { ...antes, x: carro.x, y: carro.y });
  if (estado.vuelo || nuevos.some((e) => ['despegue', 'itemRecogido', 'bloqueDescubierto'].includes(e.tipo) || (e.tipo === 'golpe' && !DE_PROYECTIL.has(e.origen)))) fallo('Actúa aturdido');
  const p = nivel.pistas[actual]!;
  // Con un jefe puede chocar a medio cruzar: entonces no se aleja más de su pista.
  const [x0, y0] = [Math.min(p.x * 100, antes.x), Math.min(p.y * 100, antes.y)];
  const [x1, y1] = [Math.max(p.x * 100 + 100, antes.x + 20), Math.max(p.y * 100 + 100, antes.y + 20)];
  if (actual !== antes.actual || !contiene({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, carro)) fallo('El rebote lo saca de su pista');
  const [dx, dy] = [carro.x - antes.x, carro.y - antes.y];
  if (Math.abs(dx) + Math.abs(dy) > REBOTE_PX + 1e-6) fallo('Rebote demasiado largo');
  if (!dx && !dy) return; // un disparo no hace rebotar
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
  if (termina !== toca || suyos.length > (toca ? 2 : 0)) fallo(`La muerte va por el paso ${lleva}, con ${suyos.map((e) => e.tipo)}`);
  if (termina) MUERTES.delete(c);
}
const MUERTES = new WeakMap<Conductor, number>();

/** Dañan sin aturdir. */
const DE_PROYECTIL: ReadonlySet<Origen> = new Set<Origen>(['tnt', 'mortero', 'laser', 'bolaFuego']);
/** Lo que sigue ocurriendo con el jugador muerto. */
const DEL_COMBATE: ReadonlySet<Evento['tipo']> = new Set<Evento['tipo']>(['explosion', 'jefeHerido', 'jefeDerrotado', 'jefeFase', 'jefeDespierta', 'jefeDuerme', 'compuertaCerrada', 'compuertasAbiertas', 'proyectilesApagados']);

/** Ninguno vive más de lo suyo ni daña dos veces. Lo que ha dañado cada uno se apunta aparte de su `haDaniado`. */
function vigilarProyectiles(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { estado, nivel } = c;
  if (estado.fin) return; // en el último paso ya no hay combate
  const antes = VISTOS.get(c) ?? new Map<object, { desde: number; haDaniado: boolean; apagado: boolean }>();
  const ahora: typeof antes = new Map();
  let daniados = 0;
  for (const p of estado.proyectiles) {
    const { desde, haDaniado, apagado } = antes.get(p) ?? { desde: estado.paso, haDaniado: false, apagado: false };
    if (haDaniado && !p.haDaniado) fallo('Un proyectil puede volver a dañar');
    if (apagado && (p.apagadoEn === null || (p.haDaniado && !haDaniado))) fallo('Un proyectil apagado vuelve a la vida');
    if (p.haDaniado && !haDaniado) daniados++;
    ahora.set(p, { desde, haDaniado: p.haDaniado, apagado: p.apagadoEn !== null });
    if (!p.vivo) fallo('Proyectil muerto sin quitar');
    const edad = estado.paso - desde;
    // Un disparo cruza la rejilla entera a 282 px/s; una carga dura lo suyo.
    const maxima = 'acabaEn' in p ? p.acabaEn - p.puestoEn : Math.ceil(((Math.max(nivel.ancho, nivel.alto) * 100 + 200) / 282) * 60);
    if (p.apagadoEn === null ? edad >= maxima : estado.paso - p.apagadoEn >= 42) fallo('Proyectil más allá de su tiempo');
  }
  for (const p of antes.keys()) if (!ahora.has(p) && 'haDaniado' in p && p.haDaniado && !antes.get(p)!.haDaniado) daniados++; // dañó y se fue a la vez
  const golpes = nuevos.filter((e) => (e.tipo === 'golpe' || e.tipo === 'escudoGastado' || e.tipo === 'resistido') && DE_PROYECTIL.has(e.origen)).length;
  if (golpes !== daniados) fallo('Golpes que no corresponden a un proyectil nuevo');
  if (estado.proyectiles.length > 60) fallo('Demasiados proyectiles');
  VISTOS.set(c, ahora);
}
const VISTOS = new WeakMap<Conductor, Map<object, { desde: number; haDaniado: boolean; apagado: boolean }>>();

/** En modo jefe no se está más de 5 s sin ninguna arma a mano, salvo que el único sitio donde aparecería sea el del carro. */
function vigilarArmas(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { nivel, estado } = c;
  const { bolsa } = estado.jugador;
  const arena = nivel.pistas.flatMap((p, i) => (p.bloque === estado.bloqueActivo && (p.item === 'tnt' || p.item === 'sierra') ? [i] : []));
  const enModo = !muerto(estado) && !estado.fin && estado.jefes.some((j) => j.modo !== 'dormido');
  const hay = bolsa.tnt + bolsa.sierra > 0 || sierraActiva(estado) || estado.proyectiles.some((p) => p.tipo === 'tnt') || arena.some((i) => !estado.itemsGastados[i]);
  const sin = enModo && arena.length && !hay ? (SIN_ARMAS.get(c) ?? 0) + 1 : 0;
  SIN_ARMAS.set(c, sin);
  if (sin > 0 !== (estado.rearme !== null)) fallo('La cuenta no corresponde');
  const unico = arena.length === 1 || arena.every((i) => i === estado.actual || Math.abs(nivel.pistas[i]!.x * 100 + 40 - estado.carro.x) + Math.abs(nivel.pistas[i]!.y * 100 + 40 - estado.carro.y) < 110);
  if (sin > 301 && !unico) fallo('Demasiado tiempo sin armas');
  for (const e of nuevos) {
    if (e.tipo !== 'armaAparece') continue;
    if (!arena.includes(e.pista) || e.pista === estado.actual || estado.repuestos[e.pista] !== e.arma) fallo('Arma donde no toca');
  }
}
const SIN_ARMAS = new WeakMap<Conductor, number>();

/** Cómo estaba el escudo en el paso anterior. */
const ESCUDOS = new WeakMap<object, { readonly activo: boolean; readonly hasta: number; readonly listoEn: number }>();

/** Cada escudo encendido se ha gastado al encenderlo, dura lo suyo como mucho, y entre perder uno y encender otro pasa la espera entera. */
function vigilarEscudo({ estado }: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { paso, escudoActivo: activo, escudoHasta: hasta, escudoListoEn: listoEn } = estado;
  const antes = ESCUDOS.get(estado) ?? { activo: false, hasta: 0, listoEn: 0 };
  const enciende = nuevos.some((e) => e.tipo === 'escudo' && e.encendido);
  const pierde = nuevos.some((e) => e.tipo === 'escudoGastado' || (e.tipo === 'escudo' && !e.encendido));
  if (enciende !== nuevos.some((e) => e.tipo === 'itemUsado' && e.item === 'escudo')) fallo('Escudo encendido sin gastarlo');
  if (enciende && (antes.activo || paso < antes.listoEn)) fallo('Escudo encendido antes de tiempo');
  if (activo !== (enciende || antes.activo) && !pierde) fallo('Escudo que cambia solo');
  if (pierde && (activo || listoEn !== paso + enPasos(ESCUDO_ESPERA_MS))) fallo('Escudo perdido sin espera');
  if (activo && (paso >= hasta || hasta > paso + enPasos(ESCUDO_MS) || (!enciende && hasta !== antes.hasta))) fallo('Escudo con otro tiempo');
  ESCUDOS.set(estado, { activo, hasta, listoEn });
}

/** Lo elegido en el paso anterior, y cuántos había de cada cosa. */
const ELEGIAN = new WeakMap<object, { readonly elegido: string | null; readonly cuantos: Readonly<Record<string, number>> }>();

/**
 * Nunca hay elegido algo que no se tiene. Con algo en la bolsa, solo no hay nada elegido si en este mismo paso se ha acabado algo, o si antes
 * tampoco lo había (5.13).
 */
function vigilarEleccion({ estado }: Conductor, fallo: (motivo: string) => never): void {
  const { bolsa } = estado.jugador;
  const cuantos = { salto: bolsa.salto, escudo: bolsa.escudo, sierra: bolsa.sierra, tnt: bolsa.tnt, llaveN: bolsa.llaveN + bolsa.llaveFantasma };
  const elegido = estado.seleccionado as keyof typeof cuantos | null;
  const hayAlgo = (c: Readonly<Record<string, number>>): boolean => Object.values(c).some((n) => n > 0);
  const antes = ELEGIAN.get(estado);
  // En un mismo paso se puede pasar a otro con Q y gastarlo: cuenta cualquiera que se haya acabado.
  const seAcabo = antes !== undefined && (antes.elegido ? Object.entries(cuantos).some(([item, n]) => !n && antes.cuantos[item]! > 0) : hayAlgo(antes.cuantos));
  if (elegido ? !cuantos[elegido] : hayAlgo(cuantos) && !seAcabo) fallo(`Elegido ${elegido}`);
  ELEGIAN.set(estado, { elegido, cuantos });
}

/** Cada sierra gastada hace como mucho un daño: a un jefe, a un obstáculo o a un puente. */
function vigilarSierra(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  let quedan = SIERRAS.get(c) ?? 0;
  for (const e of nuevos) {
    if (e.tipo === 'itemUsado' && e.item === 'sierra') quedan = 1;
    const corta = e.tipo === 'itemDestruido' || e.tipo === 'puenteRoto' || ((e.tipo === 'jefeHerido' || e.tipo === 'jefeDerrotado') && e.con === 'sierra');
    if (corta && --quedan < 0) fallo('La sierra daña dos veces');
    if (corta && sierraActiva(c.estado)) fallo('La sierra sigue tras dañar');
  }
  SIERRAS.set(c, quedan);
}
const SIERRAS = new WeakMap<Conductor, number>();

/** Tras un golpe de jefe, con escudo o sin él, no llega otro en 1000 ms más lo que dure el aturdimiento. */
function vigilarInvencible(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { paso } = c.estado;
  for (const e of nuevos) {
    if ((e.tipo !== 'golpe' && e.tipo !== 'escudoGastado') || !DE_JEFE.has(e.origen)) continue;
    if (paso < (INVENCIBLE.get(c) ?? 0)) fallo(`${e.origen} golpea a un invencible`);
    INVENCIBLE.set(c, paso + 60 + (e.origen === 'jefe' ? 12 : 6) + 1);
  }
  if (nuevos.some((e) => e.tipo === 'muerte')) INVENCIBLE.delete(c);
}
const DE_JEFE: ReadonlySet<Origen> = new Set<Origen>(['jefe', 'laser', 'bolaFuego', 'mortero']);
const INVENCIBLE = new WeakMap<Conductor, number>();

/** Cerradas solo en modo jefe y solo las de su arena; nunca con el carro encima, ni un paso más tarde de lo que toca. */
function vigilarCompuertas(c: Conductor, fallo: (motivo: string) => never): void {
  const { nivel, estado } = c;
  if (muerto(estado) || estado.fin) return;
  const enModo = estado.jefes.some((j) => j.modo !== 'dormido');
  const GRUESO = 6;
  const cajas = nivel.pistas.flatMap((p, pista) =>
    (p.compuertas ?? []).map((lado) => {
      const [x, y] = [p.x * 100, p.y * 100];
      const caja = { N: { x: x + 30, y, w: 40, h: GRUESO }, S: { x: x + 30, y: y + 100 - GRUESO, w: 40, h: GRUESO }, E: { x: x + 100 - GRUESO, y: y + 30, w: GRUESO, h: 40 }, O: { x, y: y + 30, w: GRUESO, h: 40 } }[lado];
      return { caja, suya: p.bloque === estado.bloqueActivo, cerrada: estado.compuertas.some((k) => k.pista === pista && k.lado === lado) };
    }),
  );
  for (const { caja, suya, cerrada } of cajas) {
    const encima = intersecta(caja, estado.carro);
    if (cerrada && encima) fallo('Carro atrapado en una compuerta');
    if (cerrada && !(enModo && suya)) fallo('Compuerta cerrada sin modo jefe');
    if (!cerrada && enModo && suya && !encima && !estado.vuelo) fallo('Compuerta sin cerrar');
  }
}

interface JefeVisto {
  readonly x: number;
  readonly y: number;
  readonly vida: number;
  /** Paso de su última herida y de su último choque. */
  readonly herido: number;
  /** Pasos hasta su próximo láser y su próximo mortero. */
  readonly falta: readonly [number, number];
}
const JEFES = new WeakMap<Conductor, Map<number, JefeVisto>>();
const CONTACTOS = new WeakMap<Conductor, number[]>();

/** Van por el centro del pasillo, a su paso, pierden vida de 1 en 1 y con su espera, y con el jugador muerto no hacen nada. */
function vigilarJefes(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { nivel, laberinto, estado } = c;
  const antes = JEFES.get(c);
  const reaparece = nuevos.some((e) => e.tipo === 'reaparicion');
  /** En el paso en que muere, los jefes ya se habían movido. */
  const yaMuerto = muerto(estado) && !nuevos.some((e) => e.tipo === 'muerte');
  const ahora = new Map<number, JefeVisto>();
  for (const { casa, x, y, vida, modo, laserEn, morteroEn } of estado.jefes) {
    const [px, py] = [Math.floor((x + 20) / 100), Math.floor((y + 20) / 100)];
    const p = nivel.pistas[laberinto.en(px, py) ?? -1];
    if (!p || p.tipo === 'abismo' || p.tipo === 'agua') return fallo('Jefe fuera de las pistas');
    const [dx, dy] = [x - px * 100 - 30, y - py * 100 - 30];
    if (p.bloque !== nivel.pistas[casa]!.bloque) fallo('Jefe fuera de su bloque');
    const enArena = estado.fase === 'activo' && estado.bloqueActivo === p.bloque;
    if (!muerto(estado) && !estado.fin && (modo === 'dormido') === enArena) fallo(`Jefe ${modo}`);
    if (Math.min(Math.abs(dx), Math.abs(dy)) > 1e-6) fallo('Jefe fuera del centro del pasillo');
    const brazo = Math.abs(dx) > 1e-6 ? (dx > 0 ? 'E' : 'O') : Math.abs(dy) > 1e-6 ? (dy > 0 ? 'S' : 'N') : null;
    if (brazo && !p.brazos.includes(brazo)) fallo('Jefe dentro de un muro');
    const previo = antes?.get(casa);
    if (antes && !previo) return fallo('Jefe que vuelve de la nada');
    // Al reaparecer empieza de cero, también su invulnerabilidad.
    let herido = reaparece ? -Infinity : (previo?.herido ?? -Infinity);
    if (previo) {
      const salto = Math.abs(x - previo.x) + Math.abs(y - previo.y);
      const seFue = nuevos.some((e) => e.tipo === 'jefeDuerme' && e.casa === casa);
      if (seFue) herido = -Infinity;
      if (!reaparece && !seFue && salto > (yaMuerto || modo !== 'despierto' ? 0 : 94 / 60 + 1e-6)) fallo('Jefe a otra velocidad');
      // La sierra corta antes de que se muevan, y la TNT después: hay 30 pasos quietos en los dos casos.
      const pausado = estado.paso > herido && estado.paso <= herido + 30 && !reaparece && !seFue;
      if (pausado && (salto > 0 || (!muerto(estado) && laserEn - estado.paso !== previo.falta[0]) || (!muerto(estado) && morteroEn - estado.paso !== previo.falta[1]))) fallo('Jefe aturdido que actúa');
      if (modo !== 'despierto' && vida !== previo.vida) fallo('Herido sin estar despierto');
      const casilla = nivel.pistas[casa]!;
      const vuelve = reaparece || nuevos.some((e) => e.tipo === 'jefeDuerme' && e.casa === casa);
      if (vuelve && Math.abs(x - casilla.x * 100 - 30) + Math.abs(y - casilla.y * 100 - 30) > 94 / 60 + 1e-6) fallo('Jefe que no vuelve a su casilla');
      if (vida !== previo.vida) {
        if (vida !== previo.vida - 1 || estado.paso - herido < 186) fallo('Jefe herido de más');
        herido = estado.paso;
      }
      if ((vida !== previo.vida) !== nuevos.some((e) => e.tipo === 'jefeHerido' && e.casa === casa)) fallo('Herida sin su evento');
    }
    ahora.set(casa, { x, y, vida, herido, falta: [laserEn - estado.paso, morteroEn - estado.paso] });
  }
  for (const [casa, previo] of antes ?? []) {
    if (ahora.has(casa)) continue;
    if (previo.vida !== 1 || !nuevos.some((e) => e.tipo === 'jefeDerrotado' && e.casa === casa)) fallo('Jefe que desaparece');
  }
  JEFES.set(c, ahora);
  const nadie = !estado.jefes.some((j) => j.modo === 'despierto');
  if ((yaMuerto || nadie) && nuevos.some((e) => e.tipo === 'disparo' || e.tipo === 'morteroAviso')) fallo('Atacan a un muerto');
  const suyas = c.eventos.filter((e) => e.tipo === 'jefeDerrotado').length;
  if (estado.sueltos.length > suyas) fallo('Llaves de más');
  // Con n jefes, a lo sumo n choques cada 120 pasos, salvo que al reaparecer empiecen de cero.
  const choques = (reaparece ? [] : (CONTACTOS.get(c) ?? [])).filter((n) => estado.paso - n < 120);
  for (const e of nuevos) if ((e.tipo === 'golpe' || e.tipo === 'escudoGastado') && e.origen === 'jefe') choques.push(estado.paso);
  if (choques.length > nivel.pistas.filter((p) => p.item === 'jefe1').length) fallo('Choques encadenados con un jefe');
  CONTACTOS.set(c, choques);
}

/** Cada secreto se encuentra una vez, donde toca, y no se pierde. */
function vigilarSecretos(c: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { nivel, estado } = c;
  const antes = HALLADOS.get(c) ?? { pista: [], item: [] };
  const recien = nuevos.flatMap((e) => (e.tipo === 'secretoEncontrado' ? [e] : []));
  const ahora = { pista: estado.secretos, item: estado.itemsSecretos };
  for (const de of ['pista', 'item'] as const) {
    if (JSON.stringify(ahora[de]) !== JSON.stringify([...antes[de], ...recien.filter((e) => e.de === de).map((e) => e.pista)])) fallo('Secretos que cambian sin encontrarlos');
    if (new Set(ahora[de]).size !== ahora[de].length) fallo('Secreto repetido');
  }
  if (recien.length) HALLADOS.set(c, { pista: [...ahora.pista], item: [...ahora.item] });
  const p = nivel.pistas[estado.actual]!;
  for (const { de, pista: i } of recien) {
    if (i !== estado.actual || !(de === 'pista' ? p.secreto : p.itemSecreto)) fallo('Secreto fuera de su sitio');
  }
  const recoge = nuevos.some((e) => e.tipo === 'itemRecogido' && e.x === (p.x + 0.5) * PISTA && e.y === (p.y + 0.5) * PISTA);
  // Si no le cabe, lo que es un secreto se encuentra sin recogerlo.
  const deja = p.item !== undefined && estaLleno(estado.jugador, p.item);
  if (recien.some((e) => e.de === 'item') && !recoge && !deja) fallo('Secreto a destiempo');
  const { bolsa, vehiculo } = estado.jugador;
  if (bolsa.llanta > vehiculo.llantas) fallo('Más llantas de las que caben');
  // Se puede entrar con más de lo que cabe, pero no recogerlo.
  if (nuevos.some((e) => e.tipo === 'itemRecogido' && ['salto', 'escudo', 'sierra', 'tnt'].includes(e.item) && bolsa[e.item as 'salto'] > vehiculo.maletero)) fallo('Recoge lo que no cabe');
  if (p.itemSecreto && recoge && !estado.itemsSecretos.includes(estado.actual)) fallo('Objeto secreto sin encontrar');
  // En la pista de inicio se está sin haber entrado.
  const [x, y] = [nivel.inicio!.x, nivel.inicio!.y];
  if (p.secreto && (p.x !== x || p.y !== y) && !estado.secretos.includes(estado.actual)) fallo('Secreto sin encontrar');
}
const HALLADOS = new WeakMap<Conductor, { readonly pista: readonly number[]; readonly item: readonly number[] }>();

/** Dónde estaba el carro al chocar, mientras dura el aturdimiento. */
const CHOQUES = new WeakMap<Conductor, { x: number; y: number; actual: number; hasta: number }>();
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
  vigilarJefes(c, nuevos, fallo);
  vigilarEleccion(c, fallo);
  vigilarArmas(c, nuevos, fallo);
  vigilarInvencible(c, nuevos, fallo);
  vigilarCompuertas(c, fallo);
  vigilarSierra(c, nuevos, fallo);
  vigilarVuelo(c, nuevos, fallo);
  if (![carro.x, carro.y].every(Number.isFinite)) fallo('Posición no válida');
  const { jugador, ganado } = estado;
  const contadores = [...Object.values(jugador.bolsa), ...Object.values(ganado), jugador.dinero, jugador.vidas, jugador.energia];
  if (contadores.some((n) => !(n >= 0))) fallo('Contador en negativo');
  if (jugador.energia > jugador.vehiculo.energiaMax) fallo('Energía por encima del máximo');
  if (!(jugador.coraza >= 0 && jugador.coraza <= jugador.vehiculo.corazaMax)) fallo('Coraza que no cabe');
  if (nuevos.some((e) => e.tipo === 'resistido' && !jugador.vehiculo.resistencias.length)) fallo('Resiste sin resistencias');
  if (jugador.energia === 0 && !muerto(estado)) fallo('Vivo sin energía');
  vigilarEscudo(c, nuevos, fallo);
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
    // Las compuertas las mira `vigilarCompuertas`.
    const solidas = murosMoviles(c, i).filter((m) => !m.solo && Math.min(m.w, m.h) !== 6);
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

/** Ni el carro ni un jefe están nunca dentro de un túnel sin abrir. Vale si han empezado fuera de todos. */
function vigilarTuneles({ nivel, laberinto, estado }: Conductor, fallo: (motivo: string) => never): void {
  const quienes = [...(estado.vuelo || muerto(estado) ? [] : [estado.carro]), ...estado.jefes];
  nivel.pistas.forEach((p, i) => {
    if (laberinto.tuneles[i] !== i || estado.tunelesAbiertos.includes(i)) return;
    const [largo, x, y] = [160, p.x * 100, p.y * 100];
    // Al jefe lo frena el centro de la boca, y es más grande: asoma un poco bajo el techo.
    const [margen, dentro] = [21, ejeTunel(p) === 'V' ? { x, y: y + 70, w: 100, h: largo } : { x: x + 70, y, w: largo, h: 100 }];
    const hondo = ejeTunel(p) === 'V' ? { ...dentro, y: dentro.y + margen, h: largo - 2 * margen } : { ...dentro, x: dentro.x + margen, w: largo - 2 * margen };
    if (quienes.some((q) => intersecta(q === estado.carro ? dentro : hondo, q))) fallo('Dentro de un túnel cerrado');
  });
}

/** Un salto está en el aire 750 ms o más, avance o no, y mientras tanto nada lo toca. */
function vigilarVuelo({ estado }: Conductor, nuevos: readonly Evento[], fallo: (motivo: string) => never): void {
  const { vuelo } = estado;
  if (nuevos.some((e) => e.tipo === 'usoVacio' && e.item === 'salto')) fallo('Salto que no sale');
  if (!vuelo) return;
  if (vuelo.tipo === 'salto' && vuelo.duracion < 45) fallo('Salto demasiado corto');
  if (nuevos.some((e) => ['golpe', 'escudoGastado', 'itemRecogido', 'muerte'].includes(e.tipo)) && !nuevos.some((e) => e.tipo === 'despegue')) fallo('Algo lo toca en vuelo');
}
/** Acaba de despegar sin sitio delante. */
const enElSitio = ({ estado: { vuelo } }: Conductor, nuevos: readonly Evento[]): boolean =>
  vuelo?.tipo === 'salto' && nuevos.some((e) => e.tipo === 'despegue') && vuelo.desde.x === vuelo.hasta.x && vuelo.desde.y === vuelo.hasta.y;

interface Azar {
  azar: number;
}

/** Entradas al azar: mantiene cada dirección un rato para llegar lejos. A veces empuja hasta topar y salta ahí. */
function* pulsaciones(serie: Azar): Generator<Partial<Entrada>, never> {
  const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
  for (;;) {
    const dx = (entero(3) - 1) as Entrada['dx'];
    const dy = (entero(3) - 1) as Entrada['dy'];
    const mira = dx ? (dx > 0 ? 'E' : 'O') : dy ? (dy > 0 ? 'S' : 'N') : null;
    if (entero(12) === 0) {
      for (let n = 0; n < 35; n++) yield { dx, dy, mira, elegir: 'salto' };
      yield { dx, dy, mira, usarItem: true };
    }
    for (let n = 5 + entero(40); n > 0; n--) {
      yield { dx, dy, mira, usarItem: entero(12) === 0, siguienteItem: entero(12) === 0, elegir: entero(20) === 0 ? SELECTOR[entero(5)]! : null };
    }
  }
}

const REPARTIBLES: readonly ItemId[] = [
  'moneda', 'escudo', 'tnt', 'sierra', 'llanta', 'reparacion', 'bomba', 'muro', 'muroGrande', 'clavos', 'peaje', 'robaObjetos', 'bomba', 'muroGrande',
];

/**
 * El mismo nivel con otro item en casi la mitad de sus pistas: en los de v1 apenas hay con qué hacerse daño. Y una de
 * cada cinco es un secreto, tenga lo que tenga, y uno de cada cinco items que se ganan, otro.
 */
function conMasItems(nivel: Nivel, serie: Azar): Nivel {
  const pistas = nivel.pistas.map((p) => {
    const marca = siguienteAzar(serie) < 0.2 && { secreto: true as const };
    if (p.tipo !== 'pista' || siguienteAzar(serie) > 0.4) return { ...p, ...marca };
    const item = REPARTIBLES[Math.floor(siguienteAzar(serie) * REPARTIBLES.length)]!;
    return { ...p, ...marca, item, itemSecreto: (seGana(item) && siguienteAzar(serie) < 0.2) || undefined };
  });
  return { ...nivel, pistas };
}

/** Lanza un error si en la partida se recogió dos veces un item que no es permanente. */
function sinRepetir({ nivel, eventos }: Conductor): void {
  const recogidos = eventos.flatMap((e) => (e.tipo === 'itemRecogido' && !ITEMS[e.item].permanente ? `${e.item} en ${e.x}, ${e.y}` : []));
  const repetido = recogidos.find((r, i) => recogidos.indexOf(r) !== i);
  if (repetido) throw new Error(`Recogido dos veces en ${nivel.id}: ${repetido}`);
}

/** Lo encontrado es lo bueno que hay gastado en el nivel, más lo que soltaron los jefes y las armas repuestas: ni robos ni muertes lo cambian. */
function vigilarHallados({ nivel, estado, eventos }: Conductor): void {
  const buenos = new Set<ItemId>(['moneda', 'diamante', 'salto', 'escudo', 'sierra', 'tnt', 'llanta', 'llaveN', 'llaveFantasma']);
  const cuenta = (items: readonly (ItemId | undefined)[]): Record<string, number> => {
    const n: Record<string, number> = {};
    for (const i of items) if (i && buenos.has(i)) n[i] = (n[i] ?? 0) + 1;
    return n;
  };
  const recogidos = eventos.flatMap((e) => (e.tipo === 'itemRecogido' ? [e.item] : []));
  expect(estado.hallados).toEqual(cuenta(recogidos));
  if (eventos.some((e) => e.tipo === 'jefeDerrotado' || e.tipo === 'armaAparece')) return;
  expect(estado.hallados).toEqual(cuenta(Object.keys(estado.itemsGastados).map((i) => nivel.pistas[Number(i)]!.item)));
}

/**
 * Juega `pasos` pasos en partidas de hasta 500. Una de cada dos lleva más items, y empieza con pocas vidas y 1 de energía. La primera sale del inicio del nivel y las demás,
 * de una pista cualquiera, para que no todas recorran los mismos bloques. De esas, la mitad empieza
 * en una rampa, un puente o un túnel, que es donde hay más reglas. `coche`: el inicial a esa velocidad
 * y sin límite en el maletero, que es como se juega mientras no salga la etapa 2, u otro.
 */
function jugarAlAzar(id: string, pasos: number, coche: number | Vehiculo, semilla: number, revisar = vigilar, base = original(id)) {
  const vehiculo = typeof coche === 'number' ? { ...VEHICULO_V1, velocidad: coche, maletero: 99 } : coche;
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
    const jugador = jugadorInicial({ salto: 20, sierra: 20, escudo: 2, tnt: 3, llaveN: 5 }, vehiculo);
    if (peligrosa) Object.assign(jugador, { vidas: finales.length % 3, energia: 1 });
    const c = new Conductor(peligrosa ? conMasItems(nivel, serie) : nivel, jugador, semilla);
    for (let n = 0; n < 500 && dados < pasos && !c.estado.fin; n++, dados++) {
      const entrada = teclas.next().value;
      const lleva = pasosMuerto(c.estado);
      const nuevos = c.paso(entrada);
      if (enElSitio(c, nuevos)) cuenta.saltoEnElSitio = (cuenta.saltoEnElSitio ?? 0) + 1;
      if (lleva !== null && !muerto(c.estado) && lleva + 1 < enPasos(MUERTE_MS)) cuenta.muerteSaltada = (cuenta.muerteSaltada ?? 0) + 1;
      visitadas.add(c.estado.actual);
      revisar(c, entrada, nuevos);
    }
    sinRepetir(c);
    vigilarHallados(c);
    for (const e of c.eventos) cuenta[e.tipo] = (cuenta[e.tipo] ?? 0) + 1;
    finales.push(JSON.stringify(c.estado));
    const lista = finales.length % 2 ? especiales : pisables;
    const { x, y } = lista[Math.floor(siguienteAzar(serie) * lista.length)]!;
    nivel = { ...base, inicio: { x, y } };
  }
  return { visitadas: visitadas.size / base.pistas.length, cuenta, finales };
}

const ARMAS = ['tnt', 'sierra', 'tnt', 'sierra', 'tnt', 'sierra', 'tnt', 'sierra'] as const;

/** Laberinto de 5×4 con dos jefes, casi todo conectado, con alguna flecha, algún abismo y varios bloques. */
function conDosJefes(serie: Azar): Nivel {
  const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
  const [ancho, alto] = [5, 4];
  const brazos = Array.from({ length: ancho * alto }, () => new Set<Lado>());
  const flechas = brazos.map(() => new Set<Lado>());
  const vecino = (i: number, lado: Lado): number | null => {
    const [x, y] = [(i % ancho) + VECINO[lado][0], Math.floor(i / ancho) + VECINO[lado][1]];
    return x < 0 || y < 0 || x >= ancho || y >= alto ? null : y * ancho + x;
  };
  const unir = (i: number, lado: Lado, j: number): void => {
    brazos[i]!.add(lado);
    brazos[j]!.add(OPUESTO[lado]);
  };
  // Un árbol que las une todas y algunos pasos más, para que haya vueltas.
  const unidas = new Set([0]);
  while (unidas.size < brazos.length) {
    const i = [...unidas][entero(unidas.size)]!;
    const lado = LADOS[entero(4)]!;
    const j = vecino(i, lado);
    if (j !== null && !unidas.has(j)) {
      unir(i, lado, j);
      unidas.add(j);
    }
  }
  for (let n = 0; n < 8; n++) {
    const [i, lado] = [entero(brazos.length), LADOS[entero(4)]!];
    const j = vecino(i, lado);
    if (j === null || brazos[i]!.has(lado)) continue;
    unir(i, lado, j);
    if (entero(3) === 0) flechas[i]!.add(lado);
  }
  const [inicio, uno, dos] = [entero(5), 5 + entero(7), 12 + entero(8)];
  const abismo = entero(brazos.length);
  const pistas = brazos.map((lados, i): PistaNivel => {
    const item = i === uno || i === dos ? 'jefe1' : i !== inicio && entero(3) === 0 ? [...REPARTIBLES, ...ARMAS][entero(REPARTIBLES.length + ARMAS.length)] : undefined;
    const hueco = i === abismo && ![inicio, uno, dos].includes(i);
    /** La mitad de las salidas de su bloque llevan compuerta. */
    const compuertas = LADOS.filter((l) => {
      const j = lados.has(l) ? vecino(i, l) : null;
      return j !== null && Math.floor((j % ancho) / 2) !== Math.floor((i % ancho) / 2) && entero(2) === 0;
    });
    const extra = { ...(compuertas.length && { compuertas }), bloque: String(Math.floor((i % ancho) / 2)), flechas: LADOS.filter((l) => flechas[i]!.has(l)), ...(item && !hueco && { item }) };
    return pista(i % ancho, Math.floor(i / ancho), [...lados].join(''), hueco ? { ...extra, tipo: 'abismo', flechas: [] } : extra);
  });
  return nivel(pistas, { id: 'dosJefes', ancho, alto, inicio: { x: inicio, y: 0 } });
}

/** Como `jugarAlAzar`, en un nivel distinto cada vez. */
function pelearAlAzar(partidas: number, pasos: number, semilla: number, revisar = vigilar) {
  const serie: Azar = { azar: semilla };
  const teclas = pulsaciones(serie);
  const cuenta: Record<string, number> = {};
  const finales: string[] = [];
  let maximo = 0;
  for (let i = 0; i < partidas; i++) {
    // Con la bolsa llena se le hiere mucho; vacía, hay que esperar a que aparezcan armas.
    const jugador = { ...jugadorInicial(i % 2 ? { salto: 50 } : { tnt: 200, escudo: 20, salto: 50, sierra: 60 }), vidas: 100 };
    const c = new Conductor(conDosJefes(serie), jugador, semilla + i);
    for (let n = 0; n < pasos && !c.estado.fin; n++) {
      const entrada = teclas.next().value;
      const nuevos = c.paso(entrada);
      revisar(c, entrada, nuevos);
      if (enElSitio(c, nuevos)) cuenta.saltoEnElSitio = (cuenta.saltoEnElSitio ?? 0) + 1;
      maximo = Math.max(maximo, c.estado.proyectiles.length);
      for (const e of nuevos) {
        const clave = 'con' in e ? `${e.tipo}:${e.con}` : 'origen' in e ? `${e.tipo}:${e.origen}` : e.tipo;
        cuenta[clave] = (cuenta[clave] ?? 0) + 1;
      }
    }
    finales.push(JSON.stringify(c.estado));
  }
  return { cuenta, finales, maximo };
}

describe('peleas al azar', () => {
  test('dos jefes en laberintos pequeños: 60.000 pasos sin incumplir nada', () => {
    const { cuenta } = pelearAlAzar(12, 5000, 21);

    // Todo lo que puede pasar en una pelea ha pasado.
    expect(Object.keys(cuenta)).toEqual(
      expect.arrayContaining([
        'disparo', 'morteroAviso', 'explosion', 'jefeHerido:tnt', 'jefeHerido:sierra', 'jefeDerrotado:tnt', 'sierraChispas',
        'jefeDespierta', 'jefeDuerme', 'jefeFase', 'rearme', 'armaAparece', 'compuertaCerrada', 'compuertasAbiertas', 'muerte', 'reaparicion', 'itemRecogido', 'saltoEnElSitio',
        ...['tnt', 'mortero', 'laser', 'bolaFuego', 'jefe'].map((o) => `golpe:${o}`), 'escudoGastado:jefe',
      ]),
    );
  });

  test('las mismas entradas y la misma semilla dan la misma pelea', () => {
    const nada = (): void => {};
    const una = pelearAlAzar(6, 1500, 4, nada);

    expect(pelearAlAzar(6, 1500, 4, nada)).toEqual(una);
    expect(pelearAlAzar(6, 1500, 5, nada).finales).not.toEqual(una.finales);
  });
});

describe('partidas al azar', () => {
  // Sucesos que deben darse en cada nivel para que la prueba valga de algo. n0 tiene un solo bloque y
  // ningún puente; n1, un único puente entre 203 pistas, que se rompe en puentes-tuneles.test.ts.
  const EN_TODOS = [
    'despegue', 'aterrizaje', 'tunelAbierto', 'nivelCompleto',
    'itemRecogido', 'itemDestruido', 'golpe', 'escudo', 'escudoGastado', 'muerte', 'reaparicion', 'gameOver', 'secretoEncontrado', 'muerteSaltada',
    'explosion', 'saltoEnElSitio',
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

  test.each(['n1', 'prueba'])('%s traspuesto: 30.000 pasos sin incumplir nada', (id) => {
    const { cuenta } = jugarAlAzar(id, 30_000, 188, 13, vigilar, traspuesto(original(id)));
    expect(Object.keys(cuenta)).toEqual(expect.arrayContaining(['tunelAbierto', 'nivelCompleto', 'puertaCerrada']));
  });

  test.each(['todoterreno', 'llamas'])('n0 con el coche «%s» mejorado: 30.000 pasos sin incumplir nada', (id) => {
    const coche = cocheDe(id)!;
    const { cuenta } = jugarAlAzar('n0', 30_000, vehiculoCon(coche, coche.admite), 7);
    expect(Object.keys(cuenta)).toEqual(expect.arrayContaining(['golpe', 'itemDestruido', 'nivelCompleto']));
  });

  test('túneles en los dos ejes, en niveles distintos: 60.000 pasos sin incumplir nada', () => {
    const serie: Azar = { azar: 2026 };
    const teclas = pulsaciones(serie);
    const cuenta: Record<string, number> = {};
    for (let i = 0; i < 80; i++) {
      const c = new Conductor(conTuneles(serie, i % 4 === 0), { ...jugadorInicial({ llaveN: i % 5, salto: 9, sierra: 3 }), dinero: 20_000 }, i);
      for (let n = 0; n < 750 && !c.estado.fin; n++) {
        const entrada = { ...teclas.next().value, ...(i % 2 && { elegir: 'llaveN' as const }) };
        const nuevos = c.paso(entrada);
        vigilar(c, entrada, nuevos);
        vigilarTuneles(c, (motivo) => {
          throw new Error(`${motivo} en el paso ${n} del nivel ${i}: ${JSON.stringify(c.estado.carro)}`);
        });
        for (const e of nuevos) {
          const clave = e.tipo === 'tunelAbierto' ? `tunelAbierto:${ejeTunel(c.nivel.pistas[e.pista]!)}` : e.tipo;
          cuenta[clave] = (cuenta[clave] ?? 0) + 1;
        }
      }
    }
    for (const suceso of ['tunelAbierto:H', 'tunelAbierto:V', 'nivelCompleto', 'llaveSinUso']) expect(cuenta[suceso], suceso).toBeGreaterThan(3);
  });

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
