// Cómo avisa el escudo de que se acaba (plan, 5.9): late despacio, cada vez más deprisa, mientras se va difuminando.
import { ESCUDO } from './ajustes.ts';

/** Cómo se ve la bola cuando le quedan `queda` ms: su opacidad, de 0 a 1, y su tamaño, que se encoge un poco cada vez que se apaga. */
export function finDelEscudo(queda: number): { readonly fuerza: number; readonly tamano: number } {
  const p = 1 - queda / ESCUDO.finMs;
  if (p <= 0) return { fuerza: 1, tamano: 1 };
  const onda = latido(p);
  const techo = 1 - 0.5 * p ** 1.4;
  const suelo = 0.28 * (1 - p) + 0.02;
  return { fuerza: suelo + (techo - suelo) * onda, tamano: 1 - 0.03 * p - 0.07 * (1 - onda) };
}

/** De 1, encendido, a 0, apagado, y vuelta, cada vez más deprisa. Empieza y acaba encendido: lo último es un suspiro, no un corte. */
function latido(p: number): number {
  const { latidos, calma, prisa } = ESCUDO;
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * latidos * (calma * p + (1 - calma) * p ** prisa));
}
