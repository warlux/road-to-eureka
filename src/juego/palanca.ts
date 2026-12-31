// Conducir con el dedo (plan, 5.27): de dónde está el pulgar a hacia dónde va el carro. Sin DOM.
import type { Lado } from '../nucleo/pistas.ts';

/** En px de la página, porque un dedo mide lo mismo en cualquier pantalla. */
export const PALANCA = {
  /** Hasta aquí el pulgar está quieto. */
  quieta: 11,
  /** Lo que se aleja el pomo. Si el pulgar va más allá, la palanca lo sigue: así cambiar de idea cuesta siempre lo mismo. */
  radio: 46,
} as const;

/** Para cambiar de rumbo, el otro eje tiene que ganar por esta parte: en plena diagonal no se duda. */
const GANA = 1.2;
/** Parte del eje principal a partir de la cual también se empuja hacia el otro, para tomar una curva sin soltar. `sigue`: si ya se hacía. */
const TAMBIEN = { entra: 0.55, sigue: 0.42 } as const;

const horizontal = (l: Lado): boolean => l === 'E' || l === 'O';

/**
 * Lados hacia los que empuja, con el principal el último, que es hacia el que mira el carro. `antes`: lo que devolvió la vez anterior,
 * para que un pulgar que tiembla no cambie de lado a cada momento.
 */
export function ladosDe(dx: number, dy: number, antes: readonly Lado[] = []): Lado[] {
  if (Math.hypot(dx, dy) < PALANCA.quieta) return [];
  const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
  const previo = antes.at(-1);
  const tumbado = previo === undefined ? ax >= ay : horizontal(previo) ? ax * GANA >= ay : ax > ay * GANA;
  const [lx, ly]: [Lado, Lado] = [dx >= 0 ? 'E' : 'O', dy >= 0 ? 'S' : 'N'];
  const [principal, otro] = tumbado ? [lx, ly] : [ly, lx];
  const parte = tumbado ? ay / ax : ax / ay;
  return parte > (antes.length === 2 ? TAMBIEN.sigue : TAMBIEN.entra) ? [otro, principal] : [principal];
}

/** Dónde queda el centro de la palanca cuando el pulgar está en `dedo`: lo sigue para no quedarse a más de `radio`. */
export function seguir(centro: { readonly x: number; readonly y: number }, dedo: { readonly x: number; readonly y: number }): { x: number; y: number } {
  const [dx, dy] = [dedo.x - centro.x, dedo.y - centro.y];
  const lejos = Math.hypot(dx, dy);
  if (lejos <= PALANCA.radio) return { x: centro.x, y: centro.y };
  const sobra = (lejos - PALANCA.radio) / lejos;
  return { x: centro.x + dx * sobra, y: centro.y + dy * sobra };
}
