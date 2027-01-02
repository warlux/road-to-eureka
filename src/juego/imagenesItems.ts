// Dibujos originales de los items: 100×100 px, la casilla entera. Los sustituye la fase 8. El cartel no es de v1: va en la esquina
// de arriba a la derecha, donde ninguna pista tiene camino.
import type { ItemId } from '../nucleo/items.ts';
import { ejeDelCamino, esMuralla, type Muralla } from '../nucleo/muros.ts';
import type { FormaPista, Tablero } from '../nucleo/pistas.ts';
import bomba from './imagenes/items/bomba.png';
import cartel from './imagenes/items/cartel.png';
import clavos from './imagenes/items/clavos.png';
import diamante from './imagenes/items/diamante.png';
import escudo from './imagenes/items/escudo.png';
import llanta from './imagenes/items/llanta.png';
import llaveFantasma from './imagenes/items/llaveFantasma.png';
import llaveN from './imagenes/items/llaveN.png';
import moneda from './imagenes/items/moneda.png';
import peaje from './imagenes/items/peaje.png';
import permiso from './imagenes/items/permiso.png';
import peajePagado from './imagenes/items/peajePagado.png';
import pieza from './imagenes/items/pieza.png';
import reparacion from './imagenes/items/reparacion.png';
import robaObjetos from './imagenes/items/robaObjetos.png';
import salto from './imagenes/items/salto.png';
import sierra from './imagenes/items/sierra.png';
import tnt from './imagenes/items/tnt.png';

/** Los túneles y los muros los dibuja el pintor, y `jefe1` no se ve: solo marca dónde aparece (fase 5). */
export const IMAGENES_ITEMS = {
  bomba,
  cartel,
  clavos,
  diamante,
  escudo,
  llanta,
  llaveFantasma,
  llaveN,
  moneda,
  peaje,
  peajePagado,
  permiso,
  pieza,
  reparacion,
  robaObjetos,
  salto,
  sierra,
  tnt,
} as const;

export type DibujoItem = keyof typeof IMAGENES_ITEMS;

/**
 * Lo que se recoge se ve en la pista algo más pequeño que su imagen: así, con su contorno, queda aire hasta los bordes del camino,
 * que mide `PASILLO`. Solo se ve: se recoge igual. Lo que hace daño llena el camino a propósito.
 */
const ESCALA: Partial<Record<DibujoItem, number>> = { moneda: 0.86, escudo: 0.76, salto: 0.82, sierra: 0.8, llanta: 0.92, diamante: 0.94, permiso: 0.88, pieza: 0.84, reparacion: 0.74 };

export const escalaDe = (dibujo: string): number => ESCALA[dibujo as DibujoItem] ?? 1;

/** Un muro tal como queda en su pista: `X` es donde el camino gira o se cruza. */
export type DibujoMuro = `${Muralla}-${Tablero | 'X'}`;
/** Un peaje en un camino de norte a sur: su cadena lo cruza de lado a lado. */
export type DibujoPeaje = `${'peaje' | 'peajePagado'}-V`;
/** Todo lo que se ve en el centro de una pista. */
export type DibujoPista = DibujoItem | DibujoMuro | DibujoPeaje;

/** Con qué se dibuja un objeto en su pista, o `null` si no tiene dibujo aquí. */
export function dibujoEn(p: Pick<FormaPista, 'brazos'>, item: ItemId): DibujoPista | null {
  if (esMuralla(item)) return `${item}-${ejeDelCamino(p) ?? 'X'}`;
  if (item === 'peaje') return peajeEn(p, 'peaje');
  return item in IMAGENES_ITEMS ? (item as DibujoItem) : null;
}

/** El peaje de una pista, cerrado o ya pagado. */
export const peajeEn = (p: Pick<FormaPista, 'brazos'>, cual: 'peaje' | 'peajePagado'): DibujoItem | DibujoPeaje => (ejeDelCamino(p) === 'V' ? `${cual}-V` : cual);
/** La imagen de la que sale un peaje de norte a sur, o `null` si es otro dibujo. */
export const peajeDe = (dibujo: DibujoPista): 'peaje' | 'peajePagado' | null => (dibujo === 'peaje-V' ? 'peaje' : dibujo === 'peajePagado-V' ? 'peajePagado' : null);

/** El muro y el eje de su pista, o `null` si es otro dibujo. */
export function muroDe(dibujo: DibujoPista): { readonly item: Muralla; readonly camino: Tablero | null } | null {
  const [item, eje] = dibujo.split('-') as [ItemId, Tablero | 'X' | undefined];
  return eje && esMuralla(item) ? { item, camino: eje === 'X' ? null : eje } : null;
}
