// Los muros, con los colores de los de v1 (plan, 9.2). Cruzan la pista: se ve su parte de arriba y, por debajo, la cara que da al sur.
import { GROSOR_MURO, PASILLO, PISTA } from '../nucleo/constantes.ts';
import type { Muralla } from '../nucleo/muros.ts';
import type { Tablero } from '../nucleo/pistas.ts';

type Ctx = CanvasRenderingContext2D;

const COLOR = { arriba: '#ed1c24', claro: '#ff6a5e', cara: '#c4141c', junta: '#ad0e16', juntaCara: '#7d0910' } as const;
/** Lo que se mete en los bordes de la pista por cada lado. */
const ASOMA = { muro: 4, muroGrande: 8 } as const;
/** Alto de la cara que da al sur. */
const CARA = 8;
const HILADA = 8;
const LADRILLO = 12;

/** Hiladas de ladrillos a matajunta, en un rectángulo. `de`: hacia dónde van tumbados. */
function ladrillos(ctx: Ctx, x: number, y: number, w: number, h: number, de: Tablero, hilada: number, junta: string): void {
  ctx.fillStyle = junta;
  const [largo, ancho] = de === 'H' ? [w, h] : [h, w];
  const linea = (a: number, b: number, l: number, g: number): void => (de === 'H' ? ctx.fillRect(x + a, y + b, l, g) : ctx.fillRect(x + b, y + a, g, l));
  for (let b = 0, n = 0; b < ancho; b += hilada, n++) {
    if (b) linea(0, b, largo, 1);
    for (let a = n % 2 ? LADRILLO / 2 : LADRILLO; a < largo; a += LADRILLO) linea(a, b, 1, Math.min(hilada, ancho - b));
  }
}

/** Lo que mide el dibujo, en px de mundo. En el sentido del camino es el mismo grosor con el que se choca. */
export function medidasMuro(item: Muralla, camino: Tablero | null): { readonly w: number; readonly h: number } {
  const [grosor, largo] = [GROSOR_MURO[item], PASILLO + 2 * ASOMA[item]];
  if (!camino) return { w: PASILLO, h: PASILLO };
  return camino === 'H' ? { w: grosor, h: largo } : { w: largo, h: grosor };
}

/** Un bloque de ladrillos: su parte de arriba y la cara que da al sur, de `cara` px. La luz viene de arriba a la izquierda. */
function bloque(ctx: Ctx, x: number, y: number, w: number, h: number, cara: number, camino: Tablero | null): void {
  const alto = h - cara;
  ctx.fillStyle = COLOR.arriba;
  ctx.fillRect(x, y, w, alto);
  ladrillos(ctx, x, y, w, alto, camino === 'H' ? 'V' : 'H', HILADA, COLOR.junta);
  ctx.fillStyle = COLOR.cara;
  ctx.fillRect(x, y + alto, w, cara);
  ladrillos(ctx, x, y + alto, w, cara, 'H', 4, COLOR.juntaCara);
  ctx.fillStyle = COLOR.claro;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, alto);
  ctx.fillStyle = COLOR.juntaCara;
  ctx.fillRect(x, y + alto, w, 1);
}

/** Pinta el muro en una casilla de `PISTA` px. `camino`: el eje de su pista; el muro la cruza. */
export function pintarMuro(ctx: Ctx, item: Muralla, camino: Tablero | null): void {
  const { w, h } = medidasMuro(item, camino);
  const [x, y] = [(PISTA - w) / 2, (PISTA - h) / 2];
  bloque(ctx, x, y, w, h, CARA, camino);
  if (item === 'muro') return;
  // El grande lleva otro piso encima: así se distingue también donde los dos ocupan lo mismo.
  const [dx, dy, sombra] = [6, 3, 2];
  ctx.fillStyle = COLOR.juntaCara;
  ctx.fillRect(x + dx - 1, y + dy, w - 2 * dx + 2 + sombra, h - CARA - 2 * dy + sombra);
  bloque(ctx, x + dx, y + dy, w - 2 * dx, h - CARA - 2 * dy, 6, camino);
}
