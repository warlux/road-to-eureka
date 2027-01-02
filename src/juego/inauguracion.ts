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

/**
 * La obra de la escuela de manejo: al completar el primer nivel, el mecánico clava el poste de su taller. La vista va hasta allí en `vaMs`, el poste
 * sale en `clavaMs` y se mira `miraMs` antes de volver al carro. El mecánico habla a los `hablaMs`, cuando ya se ha visto: en una pantalla pequeña, lo que
 * dice tapa la escuela.
 */
export const OBRA = { vaMs: 700, clavaMs: 420, miraMs: 1500, hablaMs: 2100 } as const;

export interface MomentoObra {
  /** Lo que asoma el poste, de 0 a 1; se pasa un poco y se asienta. */
  readonly poste: number;
  readonly polvo: number | null;
  readonly brillo: number | null;
  readonly acaba: boolean;
}

export function obra(t: number): MomentoObra {
  const { vaMs, clavaMs, miraMs } = OBRA;
  const u = tope((t - vaMs) / clavaMs) - 1;
  return {
    poste: 1 + 2.9 * u ** 3 + 1.9 * u ** 2,
    polvo: entre(t, vaMs, polvoMs),
    brillo: entre(t, vaMs + clavaMs * 0.7, brilloMs),
    acaba: t >= vaMs + clavaMs + miraMs,
  };
}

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
