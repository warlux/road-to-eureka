// Los coches como imágenes (etapa 2, T12.3): de perfil, para las pantallas, y vistos desde arriba, para los niveles.
import { CARRO } from '../nucleo/constantes.ts';
import { CARRO_MUNDO } from '../pintor/carroMundo.ts';
import { pintarCoche } from '../pintor/coches.ts';
import { PERFIL, pintarConLona, pintarPerfil, pintarPorVenir } from '../pintor/perfiles.ts';
import { elemento } from './dom.ts';

/** Como se ve en una pantalla: un coche, uno tapado con su lona o uno que aún no ha llegado. */
export type Exhibido = { readonly coche: string } | 'lona' | 'porVenir';

const DETALLE = 3;

export function perfilCoche(cual: Exhibido, clase = ''): HTMLCanvasElement {
  const lienzo = elemento('canvas', `perfil ${clase}`.trim());
  lienzo.width = 2 * PERFIL.x * DETALLE;
  lienzo.height = (PERFIL.alto + PERFIL.bajo) * DETALLE;
  const ctx = lienzo.getContext('2d')!;
  ctx.scale(DETALLE, DETALLE);
  ctx.translate(PERFIL.x, PERFIL.alto);
  if (cual === 'lona') pintarConLona(ctx);
  else if (cual === 'porVenir') pintarPorVenir(ctx);
  else pintarPerfil(ctx, cual.coche);
  return lienzo;
}

/** Lado de la imagen de un coche para un nivel, en px. Son `CARRO` px de mundo, lo que ocupa al chocar: lo mismo para todos. */
export const LADO_COCHE = 80;
/** Lo que llena el dibujo del coche inicial en la suya, de 20 × 20. Los demás llenan justo eso: dentro de un nivel, todos miden lo mismo. */
export const HUECO_COCHE = { x: 4, y: 2, w: 12, h: 15 } as const;

/** Visto desde arriba, mirando al norte. Se recorta a lo que ocupa, sin contar su sombra, y se ajusta a `HUECO_COCHE`. */
export function pintarCocheNivel(ctx: CanvasRenderingContext2D, id: string): void {
  const grande = elemento('canvas');
  const lado = (grande.width = grande.height = CARRO_MUNDO * 4);
  const dibujo = grande.getContext('2d', { willReadFrequently: true })!;
  dibujo.scale(lado / CARRO_MUNDO, lado / CARRO_MUNDO);
  pintarCoche(dibujo, id);
  const { data } = dibujo.getImageData(0, 0, lado, lado);
  let [x0, y0, x1, y1] = [lado, lado, 0, 0];
  for (let i = 0; i < lado * lado; i++) {
    if (data[4 * i + 3]! < 200) continue;
    const [x, y] = [i % lado, Math.floor(i / lado)];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  }
  const { x, y, w, h } = HUECO_COCHE;
  const e = LADO_COCHE / CARRO;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(grande, x0, y0, x1 - x0, y1 - y0, x * e, y * e, w * e, h * e);
}
