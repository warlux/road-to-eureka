// El túnel EUREKA del logo, montado por capas: el camino, un carro que lo cruza, el techo y las letras que se encienden a su
// paso. Lo usan la portada y el final del nivel; cuándo cruza lo dice la hoja de estilo.
import { LOGO, LOGO_CAMINO, pintarCaminoLogo, pintarLucesLogo, pintarPreludioLogo, pintarTechoLogo } from '../pintor/logo.ts';
import { elemento } from './dom.ts';
import imagenCarro from './imagenes/carro.png';

/** Alto de «ROAD TO», en unidades del logo: sin él, el dibujo empieza ahí. */
const SIN_PRELUDIO = 8;

/** Llena `donde`. `ancho`: lo que puede medir, en px de la página. */
export function montarRotulo(donde: HTMLElement, ancho: number, { preludio }: { readonly preludio: boolean }): void {
  const escala = window.devicePixelRatio;
  const u = Math.max(1, Math.floor((ancho * escala) / LOGO.ancho));
  const desde = preludio ? 0 : SIN_PRELUDIO;
  const alto = LOGO.alto - desde;
  const capa = (pintar: (ctx: CanvasRenderingContext2D, u: number) => void, clase = ''): HTMLCanvasElement => {
    const c = elemento('canvas', clase);
    c.width = LOGO.ancho * u;
    c.height = alto * u;
    const ctx = c.getContext('2d')!;
    ctx.translate(0, -desde * u);
    pintar(ctx, u);
    return c;
  };
  donde.style.width = `${(LOGO.ancho * u) / escala}px`;
  donde.style.height = `${(alto * u) / escala}px`;
  const carro = elemento('div', 'carro-logo');
  carro.style.backgroundImage = `url("${imagenCarro}")`;
  carro.style.top = `${((LOGO_CAMINO - desde) / alto) * 100}%`;
  carro.style.width = carro.style.height = `${(5.5 * u) / escala}px`;
  donde.replaceChildren(capa(pintarCaminoLogo), carro, capa(pintarTechoLogo), capa(pintarLucesLogo, 'luces'), ...(preludio ? [capa(pintarPreludioLogo)] : []));
}
