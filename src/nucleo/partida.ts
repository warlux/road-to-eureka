// Lo que se conserva de un nivel a otro (plan, 6.6; plan de la etapa 2, 3): progreso, bolsa, vidas, coches y sitio en el mapa. Son datos planos.
// Cada función devuelve una partida nueva; quien la guarda decide cuándo (`src/juego/guardado.ts`).
import { COCHE_INICIAL, cocheDe, SIN_MEJORAS, vehiculoCon, type Mejoras } from './coches.ts';
import { VIDAS_INICIALES } from './constantes.ts';
import { EN_MALETERO, esDanino, ITEMS, seGana, type ItemContable, type ItemId } from './items.ts';
import type { Nivel } from './nivel.ts';
import { jugadorInicial, type EstadoSim, type Gastado, type Jugador, type SoloLectura } from './sim/estado.ts';
import type { Vehiculo } from './vehiculos.ts';

/** Un coche que se tiene. */
export interface CochePropio {
  /** Las piezas que le quedan. No vuelven solas: hay que repararlo. */
  readonly coraza: number;
  readonly mejoras: Mejoras;
}

/** Cuántos hay de cada cosa. Lo que no está es que no hay. */
export type Cuantos = Readonly<Partial<Record<ItemContable, number>>>;

export interface Partida {
  /** Nodo del mapa en el que está. */
  readonly nodo: string;
  readonly vidas: number;
  readonly dinero: number;
  readonly bolsa: Readonly<Record<ItemContable, number>>;
  /** Niveles completados, en orden. */
  readonly completados: readonly string[];
  /**
   * Secretos encontrados en cada nivel, por su clase y su casilla (`"pista 6,17"`, `"item 9,24"`): así siguen valiendo si se edita
   * el nivel. Las partidas de antes solo dicen la casilla (`"9,24"`), porque no podía tener más que uno.
   */
  readonly secretos: Readonly<Record<string, readonly string[]>>;
  /** El coche que se lleva: uno de `coches`. */
  readonly coche: string;
  /** Los que se tienen, por su `id` en el catálogo. El inicial está siempre. */
  readonly coches: Readonly<Record<string, CochePropio>>;
  /** Piezas únicas encontradas, cada una por el `id` del coche que la pide (etapa 2, 3.6). */
  readonly piezas: readonly string[];
  /** Lo que se dejó en el taller porque no cabía en el coche (etapa 2, 3.2). */
  readonly taller: Cuantos;
  /** Lo que le queda a cada tienda, por su nodo del mapa. La que no está tiene lo del principio (etapa 2, 3.5). */
  readonly existencias: Readonly<Record<string, Cuantos>>;
  /** Permisos de reciclaje (etapa 2, 3.8). */
  readonly permisos: number;
  /** Lo que ya no está en cada nivel completado, por su casilla (`"9,24"`): así sigue valiendo si se edita el nivel. */
  readonly gastado: Readonly<Record<string, Readonly<Record<string, Gastado>>>>;
}

/** Un coche recién comprado, con toda su coraza. */
export const cocheNuevo = (id: string): CochePropio => ({ coraza: cocheDe(id)!.deFabrica.corazaMax, mejoras: SIN_MEJORAS });

/** Lo de la partida que llega con la etapa 2. */
export type Garaje = Pick<Partida, 'coche' | 'coches' | 'piezas' | 'taller' | 'existencias' | 'permisos' | 'gastado'>;
const INICIAL = COCHE_INICIAL.deFabrica.id;
/** El de quien empieza, y el de las partidas de antes de que hubiera coches. */
export const garajeInicial = (): Garaje =>
  ({ coche: INICIAL, coches: { [INICIAL]: cocheNuevo(INICIAL) }, piezas: [], taller: {}, existencias: {}, permisos: 0, gastado: {} });

export function partidaNueva(inicio: string): Partida {
  const { vidas, dinero, bolsa } = jugadorInicial();
  return { nodo: inicio, vidas, dinero, bolsa, completados: [], secretos: {}, ...garajeInicial() };
}

/** Tiene algo que se perdería al empezar otra. Haberse movido por el mapa no cuenta. */
export const haAvanzado = ({ vidas, dinero, bolsa, completados, secretos }: Partida): boolean =>
  completados.length > 0 || dinero > 0 || vidas !== VIDAS_INICIALES || Object.keys(secretos).length > 0 || Object.entries(bolsa).some(([item, n]) => item !== 'llanta' && n > 0);

/** El coche que se lleva, con sus mejoras. */
export const vehiculoDe = ({ coche, coches }: Pick<Partida, 'coche' | 'coches'>): Vehiculo => vehiculoCon(cocheDe(coche)!, coches[coche]!.mejoras);

/**
 * Como se entra a un nivel: con lo que se tiene, la energía llena, todas las llantas, ni una más, y la coraza que quede. Sin llaves negras:
 * cada una se queda en su nivel (etapa 2, E24).
 */
export function jugadorDe(partida: Partida): Jugador {
  const { vidas, dinero, bolsa, coche, coches } = partida;
  const vehiculo = vehiculoDe(partida);
  return { vehiculo, energia: vehiculo.energiaMax, coraza: Math.min(coches[coche]!.coraza, vehiculo.corazaMax), vidas, dinero, bolsa: { ...bolsa, llanta: vehiculo.llantas, llaveN: 0 } };
}

/** Cambia a otro de los que se tienen. Lo que no le quepa se queda en el taller, y lo que hubiera allí y sí le quepa se lo lleva. */
export function usarCoche(partida: Partida, coche: string): Partida {
  if (coche === partida.coche || !Object.hasOwn(partida.coches, coche)) return partida;
  return acomodar({ ...partida, coche });
}

/** Llena el maletero con lo que hay en él y en el taller, y deja allí lo demás. */
function acomodar(partida: Partida): Partida {
  const { maletero } = vehiculoDe(partida);
  const bolsa = { ...partida.bolsa };
  const taller = { ...partida.taller };
  for (const item of EN_MALETERO) {
    const hay = bolsa[item] + (taller[item] ?? 0);
    bolsa[item] = Math.min(hay, maletero);
    if (hay > maletero) taller[item] = hay - maletero;
    else delete taller[item];
  }
  return { ...partida, bolsa, taller };
}

export const estaCompletado = ({ completados }: Partida, nivel: string): boolean => completados.includes(nivel);

/**
 * Completa un nivel. La primera vez se conserva lo que se lleva; repetirlo no cambia nada, ni a mejor ni a peor: si no,
 * los items de un nivel repetible no se acabarían nunca. `reciclado`: ha vuelto con un permiso, y solo había lo que dejó.
 */
export function completar(partida: Partida, nivel: string, { vidas, dinero, bolsa, coraza }: SoloLectura<Jugador>, reciclado = false): Partida {
  const ya = estaCompletado(partida, nivel);
  if (ya && !reciclado) return partida;
  const { coche, coches } = partida;
  return { ...partida, vidas, dinero, bolsa: { ...bolsa }, completados: ya ? partida.completados : [...partida.completados, nivel], coches: { ...coches, [coche]: { ...coches[coche]!, coraza } } };
}

/** Completa un nivel de práctica: solo se apunta que se ha hecho. */
export const practicar = (partida: Partida, nivel: string): Partida => (estaCompletado(partida, nivel) ? partida : { ...partida, completados: [...partida.completados, nivel] });

/**
 * Reinicia el nivel o sale de él a medias: una vida menos de las que le quedaban dentro, y lo demás, como al entrar. Con la última no se puede:
 * es un GAME OVER (etapa 2, 3.7).
 */
export const abandonar = (partida: Partida, vidas: number): Partida => ({ ...partida, vidas: vidas - 1 });

/** Parte del dinero que se lleva la grúa. */
const PARTE_GRUA = 0.2;
/** Lo que cobra por sacar el coche tras un GAME OVER. Lo recogido en el intento ya se ha perdido: cuenta el dinero con el que se entró. */
export const costoGrua = ({ dinero }: Partida): number => Math.floor(dinero * PARTE_GRUA);
/** Deja el carro en `casa`, donde empieza una partida, con tres vidas. Lo completado y lo que se tiene, sigue. */
export const llamarGrua = (partida: Partida, casa: string): Partida => ({ ...partida, nodo: casa, dinero: partida.dinero - costoGrua(partida), vidas: VIDAS_INICIALES });

/** Antes de la etapa 2, tras un GAME OVER se vuelve a empezar con las vidas del principio, o con las que tuviera al entrar si eran más. */
export const trasGameOver = (partida: Partida): Partida => ({ ...partida, vidas: Math.max(partida.vidas, VIDAS_INICIALES) });

/** Las formas en que una partida puede decir que ha encontrado cada secreto de un nivel: la de ahora y, si es el que había antes, la de entonces. */
const secretosPosibles = ({ pistas }: Pick<Nivel, 'pistas'>): string[][] =>
  pistas.flatMap(({ x, y, secreto, itemSecreto }) => [
    ...(itemSecreto ? [[`item ${x},${y}`, `${x},${y}`]] : []),
    // Con un item secreto al lado, el que había antes era el suyo.
    ...(secreto ? [[`pista ${x},${y}`, ...(itemSecreto ? [] : [`${x},${y}`])]] : []),
  ]);

/** Apunta los secretos que se llevan encontrados. Se conservan aunque el nivel no se termine. */
export function anotarSecretos(partida: Partida, nivel: Nivel, { secretos, itemsSecretos }: Pick<SoloLectura<EstadoSim>, 'secretos' | 'itemsSecretos'>): Partida {
  const antes = partida.secretos[nivel.id] ?? [];
  const casilla = (i: number): string => `${nivel.pistas[i]!.x},${nivel.pistas[i]!.y}`;
  const hallados = new Set([...secretos.map((i) => `pista ${casilla(i)}`), ...itemsSecretos.map((i) => `item ${casilla(i)}`)]);
  const nuevos = secretosPosibles(nivel).filter(([clave, ...otras]) => hallados.has(clave!) && ![clave!, ...otras].some((c) => antes.includes(c))).map(([clave]) => clave!);
  return nuevos.length ? { ...partida, secretos: { ...partida.secretos, [nivel.id]: [...antes, ...nuevos] } } : partida;
}

/**
 * Secretos de un nivel, para el mapa y para el final. `total` es `null` si no se ha completado: hasta entonces no se dice
 * cuántos hay (5.11).
 */
export function secretosDe(partida: Partida, nivel: Nivel): { encontrados: number; total: number | null } {
  const hay = secretosPosibles(nivel);
  const encontrados = hay.filter((claves) => claves.some((c) => partida.secretos[nivel.id]?.includes(c))).length;
  return { encontrados, total: estaCompletado(partida, nivel.id) ? hay.length : null };
}

// ---------------------------------------------------------------------------
// Permiso de reciclaje (etapa 2, 3.8): volver a un nivel completado, donde solo queda lo que se dejó.
// ---------------------------------------------------------------------------

/** Lo que no vuelve si ya se recogió o se rompió. Las llaves negras sí, con sus túneles cerrados, y lo permanente se rearma solo. */
const noVuelve = (item: ItemId | undefined): item is ItemId => item !== undefined && item !== 'llaveN' && !ITEMS[item].permanente && (seGana(item) || esDanino(item) || item === 'jefe1');

/** Apunta lo que ya no está al completar un nivel. Un arma que apareció en la pelea ocupa el sitio de otra que se gastó. */
export function anotarGastado(partida: Partida, { id, pistas }: Nivel, { itemsGastados, repuestos, jefes }: Pick<SoloLectura<EstadoSim>, 'itemsGastados' | 'repuestos' | 'jefes'>): Partida {
  const como = (item: ItemId, i: number): Gastado | undefined =>
    item === 'jefe1' ? (jefes.some((j) => j.casa === i) ? undefined : 'usado') : (itemsGastados[i] ?? (repuestos[i] ? 'usado' : undefined));
  const suyo = Object.fromEntries(pistas.flatMap(({ x, y, item }, i) => {
    const fin = noVuelve(item) && como(item, i);
    return fin ? [[`${x},${y}`, fin]] : [];
  }));
  return { ...partida, gastado: { ...partida.gastado, [id]: suyo } };
}

/**
 * Lo que ya no está en un nivel completado, por su pista. Si se completó antes de que esto se apuntara no se sabe qué se dejó: se da todo por
 * recogido, para que no se pueda ganar dos veces, menos los secretos que falten por encontrar.
 */
export function gastadosDe(partida: Partida, { id, pistas }: Nivel): Record<number, Gastado> {
  const suyo = Object.hasOwn(partida.gastado, id) ? partida.gastado[id]! : null;
  const falta = (x: number, y: number): boolean => ![`item ${x},${y}`, `${x},${y}`].some((c) => partida.secretos[id]?.includes(c));
  return Object.fromEntries(pistas.flatMap(({ x, y, item, itemSecreto }, i) => {
    if (!noVuelve(item)) return [];
    const fin = suyo ? (Object.hasOwn(suyo, `${x},${y}`) ? suyo[`${x},${y}`] : undefined) : itemSecreto && falta(x, y) ? undefined : 'usado';
    return fin ? [[i, fin]] : [];
  }));
}

/** Queda algo por lo que volver a un nivel completado: items, dinero o secretos. */
export function quedaAlgo(partida: Partida, nivel: Nivel): boolean {
  const gastados = gastadosDe(partida, nivel);
  const { encontrados, total } = secretosDe(partida, nivel);
  return (total ?? Infinity) > encontrados || nivel.pistas.some(({ item }, i) => noVuelve(item) && seGana(item) && item !== 'llanta' && !gastados[i]);
}

/** Gasta un permiso al entrar. */
export const gastarPermiso = (partida: Partida): Partida => ({ ...partida, permisos: partida.permisos - 1 });
