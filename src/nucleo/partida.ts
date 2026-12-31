// Lo que se conserva de un nivel a otro (plan, 6.6): progreso, bolsa, vidas y sitio en el mapa. Son datos planos.
// Cada función devuelve una partida nueva; quien la guarda decide cuándo (`src/juego/guardado.ts`).
import { LLANTAS_INICIALES, VIDAS_INICIALES } from './constantes.ts';
import type { ItemContable } from './items.ts';
import type { Nivel } from './nivel.ts';
import { jugadorInicial, type EstadoSim, type Jugador, type SoloLectura } from './sim/estado.ts';
import { VEHICULO_V1 } from './vehiculos.ts';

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
}

export function partidaNueva(inicio: string): Partida {
  const { vidas, dinero, bolsa } = jugadorInicial();
  return { nodo: inicio, vidas, dinero, bolsa, completados: [], secretos: {} };
}

/** Tiene algo que se perdería al empezar otra. Haberse movido por el mapa no cuenta. */
export const haAvanzado = ({ vidas, dinero, bolsa, completados, secretos }: Partida): boolean =>
  completados.length > 0 || dinero > 0 || vidas !== VIDAS_INICIALES || Object.keys(secretos).length > 0 || Object.entries(bolsa).some(([item, n]) => n > (item === 'llanta' ? LLANTAS_INICIALES : 0));

/** Como se entra a un nivel: con lo que se tiene, la energía llena y ninguna llanta de menos. */
export const jugadorDe = ({ vidas, dinero, bolsa }: Partida): Jugador => ({
  vehiculo: VEHICULO_V1, energia: VEHICULO_V1.energiaMax, vidas, dinero, bolsa: { ...bolsa, llanta: Math.max(bolsa.llanta, LLANTAS_INICIALES) },
});

export const estaCompletado = ({ completados }: Partida, nivel: string): boolean => completados.includes(nivel);

/**
 * Completa un nivel. La primera vez se conserva lo que se lleva; repetirlo no cambia nada, ni a mejor ni a peor: si no,
 * los items de un nivel repetible no se acabarían nunca.
 */
export function completar(partida: Partida, nivel: string, { vidas, dinero, bolsa }: SoloLectura<Jugador>): Partida {
  if (estaCompletado(partida, nivel)) return partida;
  return { ...partida, vidas, dinero, bolsa: { ...bolsa }, completados: [...partida.completados, nivel] };
}

/** Completa un nivel de práctica: solo se apunta que se ha hecho. */
export const practicar = (partida: Partida, nivel: string): Partida => (estaCompletado(partida, nivel) ? partida : { ...partida, completados: [...partida.completados, nivel] });

/** Tras un GAME OVER se vuelve a empezar con las vidas del principio, o con las que tuviera al entrar si eran más. */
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
