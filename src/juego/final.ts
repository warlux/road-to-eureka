// Qué se enseña al completar un nivel y cuándo (plan, 5.18). Sin DOM.
import type { ItemId } from '../nucleo/items.ts';
import { FINAL } from './ajustes.ts';

export interface DatosFinal {
  readonly hallados: Readonly<Partial<Record<ItemId, number>>>;
  readonly dinero: number;
  readonly secretos: { readonly encontrados: number; readonly total: number };
  /** Ha llegado con la última unidad de energía. */
  readonly porPoco?: boolean;
  /** Lo que dice el mecánico de este final. Sin ella, felicita: `frases.ts`. */
  readonly nota?: string;
}

const ORDEN = ['diamante', 'moneda', 'salto', 'escudo', 'sierra', 'tnt', 'llanta', 'llaveN', 'llaveFantasma', 'permiso', 'pieza'] as const satisfies readonly ItemId[];
export type Hallado = (typeof ORDEN)[number];

/** Lo encontrado, en su orden. De lo que no, ni se habla. */
export const listaHallados = (hallados: DatosFinal['hallados']): { readonly item: Hallado; readonly cantidad: number }[] =>
  ORDEN.flatMap((item) => (hallados[item] ? [{ item, cantidad: hallados[item] }] : []));

/** Columnas de la rejilla: filas lo más parejas posible. */
export const columnas = (n: number): number => (n === 0 ? 3 : n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : 3);

/** Ms, desde que se abre, en los que aparece cada cosa. */
export interface Guion {
  readonly objetos: readonly number[];
  readonly dinero: number;
  /** El dinero ha terminado de contar. */
  readonly contado: number;
  readonly secretos: number;
  /** Todo está a la vista, y habla el mecánico. */
  readonly fin: number;
}

export function guion({ hallados, dinero, secretos }: DatosFinal): Guion {
  const { empiezaMs, cadaMs, cuentaMs, pausaMs } = FINAL;
  const objetos = listaHallados(hallados).map((_, i) => empiezaMs + i * cadaMs);
  const trasObjetos = empiezaMs + Math.max(1, objetos.length) * cadaMs + pausaMs;
  const contado = trasObjetos + (dinero ? cuentaMs : 0);
  const trasDinero = contado + pausaMs;
  return { objetos, dinero: trasObjetos, contado, secretos: trasDinero, fin: trasDinero + (secretos.total ? pausaMs : 0) };
}

/** Dinero que se lee a los `t` ms: corre al principio y frena al llegar. */
export function dineroEn(t: number, { dinero: desde, contado }: Guion, total: number): number {
  if (t >= contado) return total;
  if (t <= desde) return 0;
  const s = 1 - (1 - (t - desde) / (contado - desde)) ** 3;
  return Math.floor((total * s) / 100) * 100;
}
