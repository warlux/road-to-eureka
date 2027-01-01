// Los retratos de quienes hablan (plan, 5.25; etapa 2, sección 5): el mecánico y quienes atienden las tiendas, de cintura para arriba.
import { MECANICO, pintarMecanico } from '../pintor/mecanico.ts';
import { pintarVendedor, pintarVendedora, VENDEDOR, VENDEDORA } from '../pintor/vendedores.ts';
import { elemento } from './dom.ts';

export type Quien = 'mecanico' | 'vendedor' | 'vendedora';

/** Trozo de su dibujo, respecto al punto entre sus pies. Todos con la misma proporción, que es la de la hoja de estilo. */
const RETRATOS: Readonly<Record<Quien, { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number; readonly pintar: (ctx: CanvasRenderingContext2D) => void }>> = {
  mecanico: { x: -48, y: -MECANICO.alto - 2, ancho: 106, alto: 80, pintar: pintarMecanico },
  vendedor: { x: -55, y: -VENDEDOR.alto - 2, ancho: 112, alto: 84.5, pintar: pintarVendedor },
  // Algo más lejos que los otros, para que se le vea el talle.
  vendedora: { x: -62, y: -VENDEDORA.alto - 1, ancho: 126, alto: 95, pintar: pintarVendedora },
};
/** Se ve hasta el triple de grande que en px de página. */
const DETALLE = 4;

const imagenes = new Map<Quien, string>();

export function retrato(quien: Quien): HTMLElement {
  let imagen = imagenes.get(quien);
  if (!imagen) {
    const { x, y, ancho, alto, pintar } = RETRATOS[quien];
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho * DETALLE;
    lienzo.height = alto * DETALLE;
    const ctx = lienzo.getContext('2d')!;
    ctx.scale(DETALLE, DETALLE);
    ctx.translate(-x, -y);
    pintar(ctx);
    imagenes.set(quien, (imagen = `url("${lienzo.toDataURL()}")`));
  }
  const e = elemento('span', 'mecanico');
  e.dataset.quien = quien;
  e.style.backgroundImage = imagen;
  return e;
}

export const retratoMecanico = (): HTMLElement => retrato('mecanico');

/** Alguien y, a su derecha, una burbuja con lo que dice. */
export function dice(quien: Quien, frase: string, clase = ''): HTMLElement {
  const habla = elemento('div', `habla ${clase}`.trim());
  habla.append(retrato(quien), elemento('p', 'bocadillo', frase));
  return habla;
}

export const mecanicoDice = (frase: string, clase = ''): HTMLElement => dice('mecanico', frase, clase);
