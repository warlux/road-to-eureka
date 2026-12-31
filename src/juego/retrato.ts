// El retrato del mecánico, para cuando habla (plan, 5.25): de cintura para arriba, con su llave en alto.
import { MECANICO, pintarMecanico } from '../pintor/mecanico.ts';
import { elemento } from './dom.ts';

/** Trozo de su dibujo, respecto al punto entre sus pies. La hoja de estilo le da la misma proporción. */
const RETRATO = { x: -48, y: -MECANICO.alto - 2, ancho: 106, alto: 80 } as const;
/** Se ve hasta el triple de grande que en px de página. */
const DETALLE = 4;

let imagen = '';

export function retratoMecanico(): HTMLElement {
  if (!imagen) {
    const lienzo = document.createElement('canvas');
    lienzo.width = RETRATO.ancho * DETALLE;
    lienzo.height = RETRATO.alto * DETALLE;
    const ctx = lienzo.getContext('2d')!;
    ctx.scale(DETALLE, DETALLE);
    ctx.translate(-RETRATO.x, -RETRATO.y);
    pintarMecanico(ctx);
    imagen = `url("${lienzo.toDataURL()}")`;
  }
  const retrato = elemento('span', 'mecanico');
  retrato.style.backgroundImage = imagen;
  return retrato;
}

/** El mecánico y, a su derecha, una burbuja con lo que dice. */
export function mecanicoDice(frase: string, clase = ''): HTMLElement {
  const habla = elemento('div', `habla ${clase}`.trim());
  habla.append(retratoMecanico(), elemento('p', 'bocadillo', frase));
  return habla;
}
