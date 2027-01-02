// Cómo avisa el escudo de que se acaba (plan, 5.9): late despacio, cada vez más deprisa, mientras se va difuminando.
import { ESCUDO } from './ajustes.ts';

/** Cómo se ve la bola en un instante. Entera: todo a 1 y `blanco` a 0. */
export interface AspectoEscudo {
  /** Opacidad, de 0 a 1. */
  readonly fuerza: number;
  readonly tamano: number;
  /** Cuánto se aclara, de 0 a 1. */
  readonly blanco: number;
  /** Opacidad de cada placa, por su número, de 0 a 1. */
  readonly placa: (n: number) => number;
}

const ENTERA = (): number => 1;
const INTACTO: AspectoEscudo = { fuerza: 1, tamano: 1, blanco: 0, placa: ENTERA };

/**
 * Las tres propuestas entre las que elige el autor con el panel de `F4`. La primera es la del juego.
 * 1. Latido: respira, encogiéndose un poco al apagarse. 2. Placas: late y pierde las placas una a una.
 * 3. Destello: a escalones y hacia el blanco, como los cambios de paleta de las consolas de 16 bits.
 */
export const FINALES = ['Latido', 'Placas', 'Destello'] as const;

/** `queda`: ms hasta que se venza. `final`: cuál de los `FINALES`, desde 1. */
export function finDelEscudo(queda: number, final: number): AspectoEscudo {
  const p = 1 - queda / ESCUDO.finMs;
  if (p <= 0) return INTACTO;
  const onda = latido(p);
  const techo = 1 - 0.5 * p ** 1.4;
  if (final === 2) {
    const suelo = 0.5 * (1 - p) + 0.08;
    return { fuerza: suelo + (1 - 0.35 * p - suelo) * onda, tamano: 1, blanco: 0, placa: (n) => placaEn(n, p) };
  }
  if (final === 3) {
    const escalon = Math.round(onda * 3) / 3;
    return { fuerza: techo * (0.08 + 0.92 * escalon), tamano: 1, blanco: escalon === 1 ? 0.1 + 0.3 * p : 0, placa: ENTERA };
  }
  const suelo = 0.28 * (1 - p) + 0.02;
  return { fuerza: suelo + (techo - suelo) * onda, tamano: 1 - 0.03 * p - 0.07 * (1 - onda), blanco: 0, placa: ENTERA };
}

/** De 1, encendido, a 0, apagado, y vuelta, cada vez más deprisa. Empieza y acaba encendido: lo último es un suspiro, no un corte. */
function latido(p: number): number {
  const { latidos, calma, prisa } = ESCUDO;
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * latidos * (calma * p + (1 - calma) * p ** prisa));
}

/** Cada placa titila y se apaga a su hora, salteadas. */
function placaEn(n: number, p: number): number {
  const TITILA = 0.14;
  const hora = TITILA + (((n * 11) % 30) / 29) * (0.97 - TITILA);
  const t = (p - (hora - TITILA)) / TITILA;
  if (t <= 0) return 1;
  return t >= 1 ? 0 : (1 - t * 0.5) * (0.5 + 0.5 * Math.cos(2 * Math.PI * 2.5 * t));
}
