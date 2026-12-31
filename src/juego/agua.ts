// Cómo se hunde el carro (plan, T5.7): los tiempos y las posiciones, sin Phaser. Lo dibuja `CapaAgua.ts`.
import { AGUA } from './ajustes.ts';
import { tramo } from './CapaMuerte.ts';

/** Cómo se ve el carro a los `t` ms. */
export interface Hundido {
  /** De 0, donde murió, a 1, en el centro del agua. */
  readonly alCentro: number;
  readonly escala: number;
  readonly opacidad: number;
  /** Añadido a su giro, en radianes. */
  readonly giro: number;
  /** Bajo el agua, de 0 a 1. */
  readonly hundido: number;
}

/** De 0 a 1 entre `desde` y `hasta`. */
export const parte = (t: number, desde: number, hasta: number): number => Math.min(1, Math.max(0, (t - desde) / (hasta - desde)));

/** `quieto`: con movimiento reducido, solo se hunde. */
export function hundirse(t: number, quieto = false): Hundido {
  const { caeMs, flotaMs, hundeMs } = AGUA;
  const cae = parte(t, 0, caeMs);
  const flota = parte(t, caeMs, flotaMs);
  const baja = tramo(t, flotaMs, hundeMs);
  // Da un bote al caer; al golpear el agua se mete un poco y vuelve a salir.
  const bote = quieto ? 0 : 0.28 * Math.sin(Math.PI * cae) * (cae < 1 ? 1 : 0);
  const cabeceo = quieto || t < caeMs ? 0 : Math.sin((t - caeMs) / 92) * 0.2 * (1 - 0.6 * flota) * (1 - baja);
  const chapuzon = quieto || t < caeMs ? 0 : -0.2 * Math.exp(-(t - caeMs) / 130) * Math.cos((t - caeMs) / 75);
  return {
    alCentro: 1 - (1 - parte(t, 0, caeMs * 1.6)) ** 2,
    escala: (1 + bote + chapuzon) * (1 - 0.42 * baja),
    opacidad: 1 - tramo(baja, 0.35, 1),
    giro: cabeceo + (quieto ? 0 : 0.75 * baja),
    hundido: Math.min(1, 0.3 * parte(t, caeMs, caeMs + 80) + 0.7 * baja),
  };
}
