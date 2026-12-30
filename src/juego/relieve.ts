// Bordes del camino que se levantan en el viaje por la meta (plan, 5.20). Sin Phaser ni DOM. En px de mundo.
import { MARGEN_PASILLO, PISTA } from '../nucleo/constantes.ts';
import { esHueco, LADOS } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { brazosSinSalida, estadoPista } from './vision.ts';

const G = 3;
const [M, F] = [MARGEN_PASILLO, PISTA - MARGEN_PASILLO];

export interface Franja {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Los de las pistas que se ven y están a menos de `alcance` del punto. */
export function bordesDelCamino({ pistas, en, trasMeta }: Laberinto, estado: SoloLectura<EstadoSim>, { x, y }: { readonly x: number; readonly y: number }, alcance: number): Franja[] {
  return pistas.flatMap((p, i): Franja[] => {
    const [ox, oy] = [p.x * PISTA, p.y * PISTA];
    if (esHueco(p) || trasMeta.has(i) || Math.hypot(ox + PISTA / 2 - x, oy + PISTA / 2 - y) > alcance) return [];
    const vista = estadoPista(pistas, en, estado, i);
    const ciegos = brazosSinSalida(pistas, en, p);
    return LADOS.flatMap((l): Franja[] => {
      const vertical = l === 'N' || l === 'S';
      const alPrincipio = l === 'N' || l === 'O';
      /** `a`: a lo largo del brazo. `b`: a lo ancho. */
      const franja = (a: number, largo: number, b: number, ancho: number): Franja => (vertical ? { x: ox + b, y: oy + a, w: ancho, h: largo } : { x: ox + a, y: oy + b, w: largo, h: ancho });
      if (!p.brazos.includes(l) || vista.brazos[l] === 'oculto') return vista.centro === 'oculto' ? [] : [franja(alPrincipio ? M - G : F, G, M - G, F - M + 2 * G)];
      const lados = [M - G, F].map((b) => franja(alPrincipio ? 0 : F, M, b, G));
      return ciegos.includes(l) ? [...lados, franja(alPrincipio ? 0 : PISTA - G, G, M - G, F - M + 2 * G)] : lados;
    });
  });
}
