// A qué lado de su nodo va cada nombre del mapa del mundo (plan, 5.19). Sin DOM. Todo en px de la página.
import { LADOS, OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { Punto, Rect } from './guia.ts';

export const seTocan = (a: Rect, b: Rect): boolean => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
const contiene = (fuera: Rect, r: Rect): boolean => r.x >= fuera.x && r.y >= fuera.y && r.x + r.ancho <= fuera.x + fuera.ancho && r.y + r.alto <= fuera.y + fuera.alto;

/** Rótulo de `ancho` × `alto` a `separacion` del `centro`, hacia ese lado. */
export function cajaRotulo({ x, y }: Punto, separacion: number, { ancho, alto }: Pick<Rect, 'ancho' | 'alto'>, lado: Lado): Rect {
  const [dx, dy] = VECINO[lado];
  return { x: x + dx * separacion + ((dx - 1) * ancho) / 2, y: y + dy * separacion + ((dy - 1) * alto) / 2, ancho, alto };
}

/** Su sitio preferido o, si algo lo ocupa o se sale del `area`, el primero libre. `null` si no cabe en ninguno: mejor sin rótulo que tapado. */
export function colocarRotulo(centro: Punto, separacion: number, medidas: Pick<Rect, 'ancho' | 'alto'>, preferido: Lado, area: Rect, ocupado: readonly Rect[]): Rect | null {
  for (const lado of new Set([preferido, OPUESTO[preferido], ...LADOS])) {
    const caja = cajaRotulo(centro, separacion, medidas, lado);
    if (contiene(area, caja) && !ocupado.some((o) => seTocan(o, caja))) return caja;
  }
  return null;
}
