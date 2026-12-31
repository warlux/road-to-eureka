// Lo que en el mapa es paisaje y no un sitio al que ir (plan, 5.25). No se transparenta: se pinta con colores gastados, como visto de
// lejos, y así queda detrás de lo que sí se puede tocar.
import type { Ctx } from './casa.ts';

/** `color`: la parte que conserva de lo vivo que era. `velo`: hacia qué tono se acerca todo, y cuánto. */
export const PAISAJE = { color: 0.7, velo: [164, 160, 132], fuerza: 0.22 } as const;

/** Apaga todo lo pintado en el lienzo, sin tocar su contorno. */
export function apagar(ctx: Ctx): void {
  const { width, height } = ctx.canvas;
  const imagen = ctx.getImageData(0, 0, width, height);
  const { data } = imagen;
  const { color, velo, fuerza } = PAISAJE;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const gris = 0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!;
    for (let c = 0; c < 3; c++) {
      const gastado = gris + (data[i + c]! - gris) * color;
      data[i + c] = gastado + (velo[c]! - gastado) * fuerza;
    }
  }
  ctx.putImageData(imagen, 0, 0);
}
