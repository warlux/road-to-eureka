// Las casas del mapa del mundo (plan, 6.4): todas iguales, cada una con sus colores y su letrero. Son la escuela de manejo y los sitios
// de la etapa 2 (`sitios.ts`). En px del mapa.
export type Ctx = CanvasRenderingContext2D;

export interface AspectoCasa {
  readonly tejado: string;
  /** Las rayas del tejado, más oscuras. */
  readonly raya: string;
  /** El filo de arriba, al que le da la luz. */
  readonly luz: string;
  readonly pared: string;
  readonly alero: string;
  /** Lo que se vende o se enseña, sobre el letrero redondo. Se dibuja con el origen en su centro; `LETRERO` es su radio. */
  readonly icono: (ctx: Ctx) => void;
}

/** Cómo está una casa. `puerta`: 0, cerrada, y 1, subida; pasarse un poco vale. `luz`: la de las ventanas, de 0 a 1. */
export interface EstadoCasa {
  readonly puerta: number;
  readonly luz: number;
}
export const ABIERTA: EstadoCasa = { puerta: 1, luz: 1 };
export const CERRADA: EstadoCasa = { puerta: 0, luz: 0 };
/** Lo que sube el portón, y sus lamas, de arriba abajo. */
const PORTON = { sube: 24, lamas: 5 } as const;

/** De ancho, y de alto sin el letrero, que asoma `LETRERO.asoma` por encima. */
export const CASA = { ancho: 164, alto: 94 } as const;
export const LETRERO = { radio: 34, asoma: 42 } as const;
export const TINTA = '#1a1208';

export function caja(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, borde = 0, linea: string = TINTA): void {
  if (borde) {
    ctx.fillStyle = linea;
    ctx.fillRect(x - borde, y - borde, w + 2 * borde, h + 2 * borde);
  }
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function disco(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

/** Un letrero redondo, con su centro en `x`, `y`. `aro`: el color que rodea el dibujo, que se hace al tamaño de `LETRERO`. */
export function letrero(ctx: Ctx, x: number, y: number, radio: number, icono: (ctx: Ctx) => void, aro = '#ffd21f'): void {
  const talla = radio / LETRERO.radio;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(talla, talla);
  disco(ctx, 3, 4, LETRERO.radio, 'rgba(40, 10, 5, 0.35)');
  disco(ctx, 0, 0, LETRERO.radio, TINTA);
  disco(ctx, 0, 0, LETRERO.radio - 3, aro);
  disco(ctx, 0, 0, LETRERO.radio - 7, '#fffaf0');
  icono(ctx);
  ctx.restore();
}

/** Vista de frente y desde arriba: tejado, fachada con su portón y, en lo alto, el letrero. `x`: su izquierda. `suelo`: donde se apoya. */
export function pintarCasa(ctx: Ctx, x: number, suelo: number, { tejado, raya, luz, pared, alero, icono }: AspectoCasa, { puerta, luz: encendida }: EstadoCasa = ABIERTA): void {
  const w = CASA.ancho;
  const arriba = suelo - CASA.alto;
  const fachada = suelo - 50;
  ctx.fillStyle = 'rgba(10, 50, 20, 0.32)';
  ctx.fillRect(x + 8, arriba + 14, w + 8, CASA.alto - 6);
  caja(ctx, x, arriba, w, fachada - arriba, tejado, 3);
  for (let i = 0; i * 14 < w; i++) caja(ctx, x + i * 14, arriba, 4, fachada - arriba, raya);
  caja(ctx, x, arriba, w, 5, luz);
  caja(ctx, x + 5, fachada, w - 10, 50, pared, 3);
  caja(ctx, x + 5, fachada, w - 10, 6, alero);
  // El portón, que al abrir se queda medio subido, con el fondo oscuro.
  const [px, pw] = [x + 51, 62];
  caja(ctx, px, fachada + 10, pw, 40, '#241c18', 3);
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, fachada + 10, pw, 40);
  ctx.clip();
  for (let i = 0; i < PORTON.lamas; i++) caja(ctx, px, fachada + 10 + i * 8 - PORTON.sube * puerta, pw, 6, i === PORTON.lamas - 1 ? '#9aa7b4' : '#b9c5d0');
  ctx.restore();
  for (let i = 0; i < 6; i++) caja(ctx, px + 3 + i * 10, suelo - 5, 5, 5, i % 2 ? TINTA : '#ffd21f');
  // Ventanas a los lados.
  for (const vx of [x + 14, x + w - 42]) {
    caja(ctx, vx, fachada + 15, 28, 18, '#48626f', 2.5);
    ctx.save();
    ctx.globalAlpha *= encendida;
    caja(ctx, vx, fachada + 15, 28, 18, '#6fc3ee');
    caja(ctx, vx + 3, fachada + 17, 8, 5, '#d9f2ff');
    ctx.restore();
    caja(ctx, vx + 13, fachada + 15, 2.5, 18, TINTA);
  }
  letrero(ctx, x + w / 2, arriba + LETRERO.radio - LETRERO.asoma, LETRERO.radio, icono);
}
