// Los coches como imágenes (etapa 2, T12.3): de perfil, para las pantallas, y vistos desde arriba, para los niveles.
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

/** Lado de la imagen de un coche visto desde arriba, para un nivel, en px. */
export const LADO_COCHE = 120;
/** Lo que ocupa esa imagen, en px de mundo. El coche choca siempre como uno de 20 px: su dibujo casi los llena. */
export const ANCHO_COCHE = 21.5;

/** Visto desde arriba, mirando al norte y centrado. */
export function pintarCocheNivel(ctx: CanvasRenderingContext2D, id: string): void {
  ctx.save();
  ctx.scale(LADO_COCHE / CARRO_MUNDO, LADO_COCHE / CARRO_MUNDO);
  pintarCoche(ctx, id);
  ctx.restore();
}
