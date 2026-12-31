// Los muros cruzan la pista (plan, 5.3): qué parte de ella ocupan. Los demás objetos ocupan toda la zona central.
import { GROSOR_MURO, MARGEN_PASILLO, PASILLO, PISTA, ZONA_CENTRAL } from './constantes.ts';
import type { Caja } from './geometria.ts';
import type { ItemId } from './items.ts';
import type { FormaPista, Tablero } from './pistas.ts';

export type Muralla = Extract<ItemId, 'muro' | 'muroGrande'>;
export const esMuralla = (item: ItemId | undefined): item is Muralla => item === 'muro' || item === 'muroGrande';

/** Hacia dónde va el camino en una pista, o `null` si gira o se cruza con otro. */
export function ejeDelCamino({ brazos }: Pick<FormaPista, 'brazos'>): Tablero | null {
  const [h, v] = [brazos.some((l) => l === 'E' || l === 'O'), brazos.some((l) => l === 'N' || l === 'S')];
  return h === v ? null : h ? 'H' : 'V';
}

/**
 * Donde se toca un objeto, en coordenadas locales. Un muro va de lado a lado del pasillo y solo tiene su grosor en el sentido del
 * camino; donde el camino gira o se cruza, es un bloque que lo ocupa entero.
 */
export function cajaItem(p: Pick<FormaPista, 'brazos'>, item: ItemId | undefined): Readonly<Caja> {
  const eje = esMuralla(item) ? ejeDelCamino(p) : null;
  if (!eje) return ZONA_CENTRAL;
  const grosor = GROSOR_MURO[item as Muralla];
  const desde = (PISTA - grosor) / 2;
  return eje === 'H' ? { x: desde, y: MARGEN_PASILLO, w: grosor, h: PASILLO } : { x: MARGEN_PASILLO, y: desde, w: PASILLO, h: grosor };
}
