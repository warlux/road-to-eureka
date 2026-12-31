// Dibuja el mapa de lo descubierto en un canvas 2D (plan, 5.8). No depende de Phaser.
import type { Caja } from '../nucleo/geometria.ts';
import type { ResumenMapa } from '../nucleo/mapa.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';

export const ESTILO_MAPA = {
  activo: '#35e05a',
  descubierto: '#a89a3a',
  salida: '#ffffff',
  puerta: '#ff3b30',
  compuerta: '#ff8a1f',
  carro: { color: '#ff3b30', borde: '#ffffff' },
  inicio: { color: '#c04dff', borde: '#1a0826' },
  muerte: { color: '#141a17', borde: '#ffffff' },
  tunel: '#b9774f',
  /** Túnel EUREKA. */
  meta: '#ffd21f',
  reja: '#ffffff',
  hueco: '#0b0f0d',
  abismo: '#b9774f',
  agua: '#2f7bff',
} as const;

// Medidas en casillas.
const PASILLO = 0.48;
const M = (1 - PASILLO) / 2;
const RADIO_SALIDA = 0.2;

/**
 * Dibuja `mapa` con la casilla `(origen.x, origen.y)` en la esquina del canvas y casillas de `lado` px.
 * El carro va aparte, con `pintarCarroMapa`, porque se mueve en cada fotograma.
 */
export function pintarMapa(ctx: CanvasRenderingContext2D, mapa: ResumenMapa, origen: { x: number; y: number }, lado: number): void {
  const px = (v: number, inicio: number): number => Math.round((v - inicio) * lado);
  /** En casillas, con los bordes ajustados a px enteros para que no haya líneas entre pistas. */
  const caja = ({ x, y, w, h }: Caja, color: string): void => {
    const [x0, y0] = [px(x, origen.x), px(y, origen.y)];
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, Math.max(1, px(x + w, origen.x) - x0), Math.max(1, px(y + h, origen.y) - y0));
  };
  const circulo = (x: number, y: number, radio: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x - origen.x) * lado, (y - origen.y) * lado, radio * lado, 0, 2 * Math.PI);
    ctx.fill();
  };

  for (const { x, y, tipo, brazos, activo } of mapa.casillas) {
    const color = activo ? ESTILO_MAPA.activo : ESTILO_MAPA.descubierto;
    if (tipo === 'agua') caja({ x, y, w: 1, h: 1 }, ESTILO_MAPA.agua);
    else if (tipo === 'abismo') {
      circulo(x + 0.5, y + 0.5, 0.48, ESTILO_MAPA.abismo);
      circulo(x + 0.5, y + 0.5, 0.3, ESTILO_MAPA.hueco);
    } else {
      caja({ x: x + M, y: y + M, w: PASILLO, h: PASILLO }, color);
      for (const l of brazos) caja(brazo(x, y, l), color);
    }
  }

  // Cada boca dibuja su mitad del techo. Cerrado es macizo y con reja; abierto deja ver el paso.
  for (const { x, y, interior, meta, abierto, ciega } of mapa.bocas) {
    const color = meta ? ESTILO_MAPA.meta : ESTILO_MAPA.tunel;
    /** `a`: a lo largo del túnel. `b`: a lo ancho. */
    const tira = (a: number, largo: number, b: number, ancho: number, c: string): void =>
      caja(interior === 'N' || interior === 'S' ? { x: x + b, y: y + a, w: ancho, h: largo } : { x: x + a, y: y + b, w: largo, h: ancho }, c);
    const entrada = interior === 'E' || interior === 'S';
    const desde = entrada ? 0.7 : -0.5;
    tira(desde, 0.8, 0.12, 0.76, color);
    if (ciega) continue;
    if (abierto) tira(desde, 0.8, 0.32, 0.36, ESTILO_MAPA.hueco);
    else tira(entrada ? desde : 0.14, 0.16, 0.12, 0.76, ESTILO_MAPA.reja);
  }

  if (mapa.inicio) pintarInicio(ctx, (mapa.inicio.x + 0.5 - origen.x) * lado, (mapa.inicio.y + 0.5 - origen.y) * lado, 0.4 * lado);
  const cierre = (x: number, y: number, l: Lado, desde: number, hasta: number, color: string): void => {
    const [dx, dy] = VECINO[l];
    const [cx, cy, medio, largo] = [x + 0.5 + dx * 0.42, y + 0.5 + dy * 0.42, (desde + hasta) / 2, hasta - desde];
    const [w, h] = dx ? [0.2, largo] : [largo, 0.2];
    caja({ x: cx + (dy ? medio : 0) - w / 2, y: cy + (dx ? medio : 0) - h / 2, w, h }, color);
  };
  for (const { x, y, lado: l, cerrada } of mapa.compuertas) {
    if (cerrada) cierre(x, y, l, -0.45, 0.45, ESTILO_MAPA.compuerta);
    // Abierta, solo sus dos postes.
    else for (const s of [-1, 1]) cierre(x, y, l, s > 0 ? 0.24 : -0.45, s > 0 ? 0.45 : -0.24, ESTILO_MAPA.compuerta);
  }
  if (mapa.puerta) cierre(mapa.puerta.x, mapa.puerta.y, mapa.puerta.lado, -0.45, 0.45, ESTILO_MAPA.puerta);
  for (const { x, y, lado: l } of mapa.salidas) {
    circulo(x + 0.5 + VECINO[l][0] * 0.8, y + 0.5 + VECINO[l][1] * 0.8, RADIO_SALIDA, ESTILO_MAPA.salida);
  }
}

const brazo = (x: number, y: number, lado: Lado): Caja =>
  ({
    N: { x: x + M, y, w: PASILLO, h: M },
    S: { x: x + M, y: y + 1 - M, w: PASILLO, h: M },
    E: { x: x + 1 - M, y: y + M, w: M, h: PASILLO },
    O: { x, y: y + M, w: M, h: PASILLO },
  })[lado];

/** Rombo que marca la casilla de inicio: ni su forma ni su color son los del carro. */
function pintarInicio(ctx: CanvasRenderingContext2D, x: number, y: number, radio: number): void {
  const { color, borde } = ESTILO_MAPA.inicio;
  ctx.beginPath();
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) ctx.lineTo(x + dx * radio, y + dy * radio);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = radio / 3;
  ctx.strokeStyle = borde;
  ctx.stroke();
}

/** Aspa donde se perdió la última vida: ninguna otra marca del mapa tiene esa forma. Todo en px. */
export function pintarMuerte(ctx: CanvasRenderingContext2D, x: number, y: number, radio: number): void {
  const { color, borde } = ESTILO_MAPA.muerte;
  ctx.lineCap = 'round';
  for (const [estilo, grosor] of [[borde, 1.25], [color, 0.6]] as const) {
    ctx.beginPath();
    for (const s of [1, -1]) {
      ctx.moveTo(x - radio, y - s * radio);
      ctx.lineTo(x + radio, y + s * radio);
    }
    ctx.strokeStyle = estilo;
    ctx.lineWidth = grosor * radio;
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/** Marca del carro, con el centro en `x`, `y`. Todo en px. */
export function pintarCarroMapa(ctx: CanvasRenderingContext2D, x: number, y: number, radio: number): void {
  const { color, borde } = ESTILO_MAPA.carro;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = radio / 3;
  ctx.strokeStyle = borde;
  ctx.stroke();
}
