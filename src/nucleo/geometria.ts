// Rectángulos alineados a los ejes, en píxeles (plan, 5.7).
import type { Lado } from './pistas.ts';

export interface Caja {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Sólido que frena a la caja. Con `solo` es un muro direccional: frena únicamente a quien va hacia ese lado. */
export interface Muro extends Caja {
  solo?: Lado;
}

/** Centro y radio, en px. */
export interface Circulo {
  x: number;
  y: number;
  radio: number;
}

/** `true` si el círculo y la caja se solapan. Tocarse no cuenta. */
export function tocaCirculo({ x, y, radio }: Circulo, c: Caja): boolean {
  const [dx, dy] = [x - Math.min(Math.max(x, c.x), c.x + c.w), y - Math.min(Math.max(y, c.y), c.y + c.h)];
  return dx * dx + dy * dy < radio * radio - EPS;
}

export type EjeMovimiento = 'x' | 'y';

// Holgura para los errores de redondeo de las posiciones con decimales.
const EPS = 1e-6;

/** `true` si las dos cajas se solapan. Tocarse por un borde no cuenta. */
export function intersecta(a: Caja, b: Caja): boolean {
  return a.x + EPS < b.x + b.w && a.x + a.w > b.x + EPS && a.y + EPS < b.y + b.h && a.y + a.h > b.y + EPS;
}

/** `true` si `interior` está entera dentro de `exterior`. Los bordes cuentan como dentro. */
export function contiene(exterior: Caja, interior: Caja): boolean {
  return (
    interior.x >= exterior.x - EPS &&
    interior.y >= exterior.y - EPS &&
    interior.x + interior.w <= exterior.x + exterior.w + EPS &&
    interior.y + interior.h <= exterior.y + exterior.h + EPS
  );
}

/**
 * Mueve `caja` en un solo eje hasta `delta` px, recortando contra la cara frontal de cada muro.
 * Modifica la caja y devuelve lo que avanzó.
 *
 * - Mover un eje cada vez permite deslizarse por las paredes.
 * - No atraviesa muros finos a ninguna velocidad.
 * - Si algo quedara encima de la caja, puede salir: nunca se queda pegada.
 */
export function moverEje(caja: Caja, eje: EjeMovimiento, delta: number, muros: readonly Muro[]): number {
  if (!delta) return 0;
  // p, tp: posición y tamaño en el eje que se mueve; q, tq: en el otro.
  const [p, q, tp, tq] = eje === 'x' ? (['x', 'y', 'w', 'h'] as const) : (['y', 'x', 'h', 'w'] as const);
  const sentido: Lado = eje === 'x' ? (delta > 0 ? 'E' : 'O') : delta > 0 ? 'S' : 'N';
  for (const m of muros) {
    if (m.solo && m.solo !== sentido) continue;
    if (caja[q] + caja[tq] <= m[q] + EPS || caja[q] >= m[q] + m[tq] - EPS) continue; // no está enfrente
    if (delta > 0) {
      const d = m[p] - (caja[p] + caja[tp]);
      if (d >= -EPS && d < delta) delta = Math.max(0, d);
    } else {
      const d = m[p] + m[tp] - caja[p];
      if (d <= EPS && d > delta) delta = Math.min(0, d);
    }
  }
  caja[p] += delta;
  return delta;
}
