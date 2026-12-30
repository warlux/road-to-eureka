// Guarda y lee la partida (plan, 6.6 y T6.3). Sin DOM: recibe el almacén. Nada de lo que haya guardado impide arrancar.
import type { ItemContable } from '../nucleo/items.ts';
import { alcanzables, type Overworld } from '../nucleo/overworld.ts';
import { partidaNueva, type Partida } from '../nucleo/partida.ts';

export const CLAVE_PARTIDA = 'partida';
/** La del modo de desarrollo, para no mezclarla con la de jugar. */
export const CLAVE_PARTIDA_DEV = 'partida:dev';
/** Copia de lo último que no se pudo leer y se ha sobrescrito, por si se puede rescatar. */
export const claveIlegible = (clave: string): string => `${clave}:ilegible`;
/** Sube si cambia lo que significan los datos. Una versión que no se conoce no se lee ni se da por buena. */
export const VERSION_PARTIDA = 1;

export type Lectura = { readonly estado: 'ninguna' | 'ilegible' } | { readonly estado: 'valida'; readonly partida: Partida };

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const esCantidad = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every((t) => typeof t === 'string');

export const escribirPartida = (partida: Partida): string => JSON.stringify({ version: VERSION_PARTIDA, ...partida });

/** `texto`: lo que hay en el almacén, o `null` si no hay nada. */
export function leerPartida(texto: string | null, mundo: Overworld): Lectura {
  if (texto === null) return { estado: 'ninguna' };
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { estado: 'ilegible' };
  }
  if (!esObjeto(datos) || datos.version !== VERSION_PARTIDA) return { estado: 'ilegible' };
  const { nodo, vidas, dinero, bolsa, completados, secretos } = datos;
  if (!esCantidad(vidas) || !esCantidad(dinero) || !esObjeto(bolsa) || !sonTextos(completados) || !esObjeto(secretos)) return { estado: 'ilegible' };
  if (!Object.values(secretos).every(sonTextos)) return { estado: 'ilegible' };

  const nueva = partidaNueva(mundo.inicio);
  const leida = { ...nueva.bolsa };
  for (const item of Object.keys(leida) as ItemContable[]) {
    const n = bolsa[item];
    if (n === undefined) continue; // un item que aún no existía al guardar
    if (!esCantidad(n)) return { estado: 'ilegible' };
    leida[item] = n;
  }
  const unicos = (lista: readonly string[]): string[] => [...new Set(lista)];
  const hechos = unicos(completados);
  return {
    estado: 'valida',
    partida: {
      // Si el mapa ha cambiado y ya no se llega hasta ahí, se vuelve al inicio con todo lo demás.
      nodo: typeof nodo === 'string' && alcanzables(mundo, hechos).has(nodo) ? nodo : nueva.nodo,
      vidas,
      dinero,
      bolsa: leida,
      completados: hechos,
      secretos: Object.fromEntries(Object.entries(secretos as Record<string, string[]>).map(([nivel, casillas]) => [nivel, unicos(casillas)])),
    },
  };
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

export class Guardado {
  readonly #almacen: () => Almacen;
  readonly #mundo: Overworld;
  readonly #clave: string;
  /** Lo último que no se ha podido guardar: mientras no se cierre la página, sigue valiendo. */
  #pendiente: Partida | null = null;

  /** `almacen`: una función, porque con el almacén bloqueado hasta pedirlo falla. */
  constructor(almacen: () => Almacen, mundo: Overworld, clave = CLAVE_PARTIDA) {
    this.#clave = clave;
    this.#almacen = almacen;
    this.#mundo = mundo;
  }

  /** La última vez no se pudo guardar. */
  get falla(): boolean {
    return this.#pendiente !== null;
  }

  leer(): Lectura {
    if (this.#pendiente) return { estado: 'valida', partida: this.#pendiente };
    try {
      return leerPartida(this.#almacen().getItem(this.#clave), this.#mundo);
    } catch {
      return { estado: 'ninguna' };
    }
  }

  /** `false` si no se ha podido: el juego sigue con ella en memoria. */
  guardar(partida: Partida): boolean {
    try {
      const almacen = this.#almacen();
      const antes = almacen.getItem(this.#clave);
      if (antes !== null && leerPartida(antes, this.#mundo).estado === 'ilegible') almacen.setItem(claveIlegible(this.#clave), antes);
      almacen.setItem(this.#clave, escribirPartida(partida));
      this.#pendiente = null;
    } catch {
      this.#pendiente = partida;
    }
    return !this.falla;
  }
}
