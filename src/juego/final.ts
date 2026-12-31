// Qué se enseña al completar un nivel y cuándo (plan, 5.18). Sin DOM.
import type { ItemId } from '../nucleo/items.ts';
import { FINAL } from './ajustes.ts';

export interface DatosFinal {
  readonly hallados: Readonly<Partial<Record<ItemId, number>>>;
  readonly dinero: number;
  readonly secretos: { readonly encontrados: number; readonly total: number };
  /** Ha llegado con la última unidad de energía. */
  readonly porPoco?: boolean;
  /** Lo que dice el mecánico de este final. Sin ella, felicita: `elogio`. */
  readonly nota?: string;
}

/** Lo que dice el mecánico al completar un nivel (5.25), según cómo haya ido. Nunca reprocha nada, y no dice qué ha faltado. */
export const ELOGIOS = {
  bien: [
    '¡Bien hecho! Sabía que podías.',
    '¡Lo has hecho excelente!',
    '¡Eso es manejar! Sigue así.',
    'Así se hace. Vas por muy buen camino.',
    'Ese laberinto no pudo contigo.',
    'Cada vez manejas mejor.',
  ],
  porPoco: ['¡Uf, por poquito! Pero lo lograste.', 'Llegaste con el coche en las últimas. ¡Qué valiente!'],
  todosLosSecretos: ['¡Excelente! No se te escapó ni un secreto.', '¡Impresionante! Encontraste hasta lo que estaba escondido.'],
} as const;

/** `suerte`, de 0 a 1, elige una frase. No repite la de la vez anterior. */
export function elogio({ secretos: { encontrados, total }, porPoco, nota }: DatosFinal, suerte: number, anterior = ''): string {
  if (nota) return nota;
  const lista: readonly string[] = ELOGIOS[total > 0 && encontrados === total ? 'todosLosSecretos' : porPoco ? 'porPoco' : 'bien'];
  const quedan = lista.filter((t) => t !== anterior);
  return quedan[Math.min(quedan.length - 1, Math.floor(suerte * quedan.length))]!;
}

const ORDEN = ['diamante', 'moneda', 'salto', 'escudo', 'sierra', 'tnt', 'llanta', 'llaveN', 'llaveFantasma'] as const satisfies readonly ItemId[];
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
