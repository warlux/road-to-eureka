// Cómo abre una tienda o un taller la primera vez que se llega hasta él (etapa 2, sección 4). Sin Phaser. El portón se sacude, sube y levanta
// polvo; se encienden las luces, brilla el letrero y, si atiende alguien a la puerta, sale de dentro a su sitio.
import type { EstadoCasa } from '../pintor/casa.ts';

export const INAUGURACION = { esperaMs: 320, sacudeMs: 260, subeMs: 560, luzMs: 160, saleMs: 680, brilloMs: 720, polvoMs: 620 } as const;
const { sacudeMs, subeMs, luzMs, saleMs, brilloMs, polvoMs } = INAUGURACION;
/** Cuándo llega arriba. */
const ARRIBA = sacudeMs + subeMs;

export interface MomentoInauguracion {
  readonly casa: EstadoCasa;
  /** De 0 a 1, o `null` si no se ve. */
  readonly polvo: number | null;
  readonly brillo: number | null;
  /** Lo que ha andado quien sale, de la puerta, 0, a su sitio, 1. `null`: aún no ha salido. */
  readonly sale: number | null;
  readonly acaba: boolean;
}

const entre = (t: number, desde: number, dura: number): number | null => (t < desde || t >= desde + dura ? null : (t - desde) / dura);
const tope = (v: number): number => Math.min(1, Math.max(0, v));

/** A los `t` ms de empezar. `atiende`: hay quien salga a la puerta. */
export function inauguracion(t: number, atiende: boolean): MomentoInauguracion {
  // Sube deprisa, se pasa un poco y se asienta.
  const u = tope((t - sacudeMs) / subeMs) - 1;
  const sube = 1 + 2.2 * u ** 3 + 1.2 * u ** 2;
  const sacude = t > 0 && t < sacudeMs ? 0.07 * Math.abs(Math.sin((3 * Math.PI * t) / sacudeMs)) : 0;
  const acabaEn = ARRIBA + (atiende ? saleMs : brilloMs - luzMs / 2);
  return {
    casa: { puerta: t < sacudeMs ? sacude : sube, luz: tope((t - ARRIBA + luzMs) / luzMs) },
    polvo: entre(t, sacudeMs, polvoMs),
    brillo: entre(t, ARRIBA - luzMs / 2, brilloMs),
    sale: !atiende || t < ARRIBA ? null : tope((t - ARRIBA) / saleMs),
    acaba: t >= acabaEn,
  };
}
