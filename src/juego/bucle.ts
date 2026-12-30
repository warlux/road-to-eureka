// Paso fijo con interpolación (plan, 4.2).
import { PASO_MS } from '../nucleo/constantes.ts';

/** Al volver de otra pestaña no hay avalancha de pasos. */
export const DELTA_MAX_MS = 100;

export class Bucle {
  #acumulado = 0;

  /** Pasos que toca dar después de `deltaMs`. */
  avanzar(deltaMs: number): number {
    this.#acumulado += Math.min(deltaMs, DELTA_MAX_MS);
    let pasos = 0;
    for (; this.#acumulado >= PASO_MS; this.#acumulado -= PASO_MS) pasos++;
    return pasos;
  }

  /** De 0 a 1: cuánto dibujar entre la posición previa y la actual. */
  get alfa(): number {
    return this.#acumulado / PASO_MS;
  }
}
