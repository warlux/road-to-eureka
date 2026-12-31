// Dibujos originales de los items: 100×100 px, la casilla entera. Los sustituye la fase 8. El cartel no es de v1: va en la esquina
// de arriba a la derecha, donde ninguna pista tiene camino.
import bomba from './imagenes/items/bomba.png';
import cartel from './imagenes/items/cartel.png';
import clavos from './imagenes/items/clavos.png';
import diamante from './imagenes/items/diamante.png';
import escudo from './imagenes/items/escudo.png';
import llanta from './imagenes/items/llanta.png';
import llaveFantasma from './imagenes/items/llaveFantasma.png';
import llaveN from './imagenes/items/llaveN.png';
import moneda from './imagenes/items/moneda.png';
import muro from './imagenes/items/muro.png';
import muroGrande from './imagenes/items/muroGrande.png';
import peaje from './imagenes/items/peaje.png';
import peajePagado from './imagenes/items/peajePagado.png';
import robaObjetos from './imagenes/items/robaObjetos.png';
import salto from './imagenes/items/salto.png';
import sierra from './imagenes/items/sierra.png';
import tnt from './imagenes/items/tnt.png';

/** Los túneles los dibuja el pintor y `jefe1` no se ve: solo marca dónde aparece (fase 5). */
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
  muro,
  muroGrande,
  peaje,
  peajePagado,
  robaObjetos,
  salto,
  sierra,
  tnt,
} as const;

export type DibujoItem = keyof typeof IMAGENES_ITEMS;
