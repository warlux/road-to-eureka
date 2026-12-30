// Azar con semilla (plan, sección 4): la misma semilla da siempre la misma serie.

/** Número en `[0, 1)`. Avanza la serie, cuya posición se guarda en `serie.azar`. */
export function siguienteAzar(serie: { azar: number }): number {
  // mulberry32
  serie.azar = (serie.azar + 0x6d2b79f5) | 0;
  let t = Math.imul(serie.azar ^ (serie.azar >>> 15), 1 | serie.azar);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}
