// Logo del juego (plan, 5.16): el túnel de meta con su rótulo, atravesado por el camino. Se dibuja por capas para que el carro
// pueda pasar por debajo del techo. La unidad es el píxel de sus letras: todas las medidas son números enteros de ellos.
import { ESTILO_V1, type Estilo } from './estilo.ts';
import { GLIFOS } from './pintor.ts';

type Ctx = CanvasRenderingContext2D;

/** Medidas del dibujo entero, en unidades. */
export const LOGO = { ancho: 69, alto: 24 } as const;
const TECHO = { x: 10, y: 9, w: 49, h: 13 } as const;
const PASILLO_LOGO = { y: TECHO.y + 2, h: TECHO.h - 4 } as const;
/** Alto del centro del camino, en unidades. */
export const LOGO_CAMINO = PASILLO_LOGO.y + PASILLO_LOGO.h / 2;

const TITULO = { x: TECHO.x + 10, y: TECHO.y + 3 } as const;

function escribir(ctx: Ctx, texto: string, x: number, y: number, u: number, color: string, grueso = 0): void {
  ctx.fillStyle = color;
  let cx = x;
  for (const letra of texto) {
    if (letra === ' ') {
      cx += 3 * u;
      continue;
    }
    GLIFOS[letra]!.forEach((fila, j) => [...fila].forEach((punto, k) => {
      if (punto === '#') ctx.fillRect(cx + k * u - grueso, y + j * u - grueso, u + 2 * grueso, u + 2 * grueso);
    }));
    cx += (GLIFOS[letra]![0]!.length + 1) * u;
  }
}

/** Camino que entra por un lado del túnel y sale por el otro. Sus extremos se pierden. */
export function pintarCaminoLogo(ctx: Ctx, u: number, estilo: Estilo = ESTILO_V1): void {
  const { y, h } = PASILLO_LOGO;
  ctx.fillStyle = estilo.borde.color;
  ctx.fillRect(0, (y - 0.5) * u, LOGO.ancho * u, (h + 1) * u);
  ctx.fillStyle = estilo.pasillo.activo;
  ctx.fillRect(0, y * u, LOGO.ancho * u, h * u);
  ctx.globalCompositeOperation = 'destination-out';
  for (const [desde, hasta] of [[0, 9], [LOGO.ancho, LOGO.ancho - 9]] as const) {
    const g = ctx.createLinearGradient(desde * u, 0, hasta * u, 0);
    g.addColorStop(0, '#000');
    g.addColorStop(1, '#0000');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(desde, hasta) * u, 0, 9 * u, LOGO.alto * u);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Techo del túnel, con sus bocas, las banderas del logo de v1 y las letras apagadas. */
export function pintarTechoLogo(ctx: Ctx, u: number, estilo: Estilo = ESTILO_V1): void {
  const { techo, luz, borde, boca, rotulo } = estilo.tunel;
  const caja = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x * u), Math.round(y * u), Math.round(w * u), Math.round(h * u));
  };
  const { x, y, w, h } = TECHO;
  caja(x, y, w, h, borde);
  caja(x + 0.5, y + 0.5, w - 1, h - 1, techo);
  caja(x + 0.5, y + 0.5, w - 1, 1.5, luz);
  for (const bx of [x, x + w - 2.5]) {
    caja(bx, PASILLO_LOGO.y - 0.5, 2.5, PASILLO_LOGO.h + 1, borde);
    caja(bx, PASILLO_LOGO.y, 2.5, PASILLO_LOGO.h, boca);
  }
  // Banderas de cuadros, como en el logo «EUREKA presenta».
  for (const bx of [x + 4, x + w - 8]) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2 === 0) caja(bx + i, TITULO.y + j, 1, 1, rotulo);
  }
  escribir(ctx, 'EUREKA', (TITULO.x + 0.35) * u, (TITULO.y + 0.35) * u, u, '#5b3420');
  escribir(ctx, 'EUREKA', TITULO.x * u, TITULO.y * u, u, '#e0a83e');
}

/** Las letras de EUREKA encendidas, para poner encima. */
export const pintarLucesLogo = (ctx: Ctx, u: number): void => escribir(ctx, 'EUREKA', TITULO.x * u, TITULO.y * u, u, '#fff3b0');

/** «ROAD TO», sobre el techo. */
export function pintarPreludioLogo(ctx: Ctx, u: number): void {
  const ancho = (6 * 5 - 1 + 3) * u; // seis letras, sus huecos y el espacio
  const x = (LOGO.ancho * u - ancho) / 2;
  escribir(ctx, 'ROAD TO', x, 1 * u, u, '#0c100e', 0.7 * u);
  escribir(ctx, 'ROAD TO', x, 1 * u, u, '#ffffff');
}
