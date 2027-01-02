// Un coche después de estallar (plan, 5.9): sale de su propia imagen, así que vale para cualquiera. Partido en dos, lleno de hollín, con el capó
// suelto y dos ruedas por el suelo. Visto desde arriba, mirando al norte. En px de mundo.
import { siguienteAzar } from '../nucleo/azar.ts';
import { CARRO } from '../nucleo/constantes.ts';

type Ctx = CanvasRenderingContext2D;
type Punto = readonly [number, number];

/** Lado de su dibujo, en px de mundo: el doble que el coche, porque las piezas quedan alrededor. */
export const LADO_AVERIADO = 2 * CARRO;
const C = LADO_AVERIADO / 2;
/** Centro del coche dentro de su imagen, que no es el de ella. */
const EN_SU_IMAGEN = { x: CARRO / 2, y: 9.5 } as const;
/** Por dónde se parte, de lado a lado, respecto a su centro. */
const GRIETA: readonly Punto[] = [[-9, -0.8], [-4.6, 0.9], [-2.2, -0.9], [0.8, 1.1], [3, -0.6], [9, 0.6]];

function lienzo(lado: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  return [c, c.getContext('2d')!];
}

function rueda(ctx: Ctx, x: number, y: number, giro: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  for (const [rx, ry, color] of [[2.5, 1.9, '#0d0b0a'], [1.9, 1.35, '#262220'], [1, 0.7, '#8b8378'], [0.45, 0.32, '#2a2522']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

/** `coche`: su imagen de siempre, cuadrada. `escala`: px de `ctx` por px de mundo. */
export function pintarAveriado(ctx: Ctx, coche: HTMLImageElement | HTMLCanvasElement, escala: number): void {
  const serie = { azar: 41 };
  const azar = (a: number, b: number): number => a + siguienteAzar(serie) * (b - a);
  // El coche, tiznado.
  const [tiznado, t] = lienzo(CARRO * escala);
  t.imageSmoothingEnabled = coche.width > CARRO;
  t.drawImage(coche, 0, 0, tiznado.width, tiznado.height);
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = 'rgba(38, 26, 20, 0.16)';
  t.fillRect(0, 0, tiznado.width, tiznado.height);
  t.scale(escala, escala);
  for (let i = 0; i < 8; i++) {
    const [x, y, r] = [azar(4, 16), azar(2, 17), azar(1.6, 3.4)];
    const g = t.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(12, 8, 7, 0.9)');
    g.addColorStop(1, 'rgba(12, 8, 7, 0)');
    t.fillStyle = g;
    t.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Arañazos hasta la chapa, y los cristales rotos.
  t.lineCap = 'round';
  for (const [x, y, dx, dy, color] of [[6, 12.5, 2.4, 1, '#cfc8bd'], [13.2, 9, -1.2, 2.4, '#cfc8bd'], [8, 6.2, 1.8, 1.5, '#e8f6fb'], [9.8, 7.7, 2, -1.7, '#e8f6fb'], [9.8, 7.7, 0.3, 1.6, '#e8f6fb']] as const) {
    t.strokeStyle = color;
    t.lineWidth = 0.38;
    t.beginPath();
    t.moveTo(x, y);
    t.lineTo(x + dx, y + dy);
    t.stroke();
  }

  ctx.save();
  ctx.scale(escala, escala);
  // El suelo quemado.
  const suelo = ctx.createRadialGradient(C, C, 2, C, C, 17);
  for (const [donde, alfa] of [[0, 0.75], [0.5, 0.5], [1, 0]] as const) suelo.addColorStop(donde, `rgba(20, 13, 9, ${alfa})`);
  ctx.fillStyle = suelo;
  ctx.fillRect(0, 0, LADO_AVERIADO, LADO_AVERIADO);
  rueda(ctx, C - 11.5, C + 6.5, 0.7);
  rueda(ctx, C + 10.5, C - 8, -0.5);

  const mitad = (giro: number, dx: number, dy: number, y: number): void => {
    ctx.save();
    ctx.translate(C + dx, C + dy);
    ctx.rotate(giro);
    ctx.beginPath();
    ctx.moveTo(-10, y);
    for (const [px, py] of GRIETA) ctx.lineTo(px, py);
    ctx.lineTo(10, y);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(tiznado, -EN_SU_IMAGEN.x, -EN_SU_IMAGEN.y, CARRO, CARRO);
    ctx.restore();
  };
  // Las entrañas, entre las dos mitades.
  ctx.fillStyle = '#17100d';
  ctx.beginPath();
  ctx.ellipse(C, C, 5.2, 2.6, 0.1, 0, 2 * Math.PI);
  ctx.fill();
  mitad(0.13, 0.7, 1.3, 12);
  mitad(-0.2, -0.5, -1.1, -12);
  // El capó, que saltó: un trozo de su misma chapa.
  ctx.save();
  ctx.translate(C + 9.5, C + 4.5);
  ctx.rotate(0.85);
  ctx.beginPath();
  for (const [px, py] of [[-3, -2.2], [2.6, -2.6], [3.2, 1.6], [0.4, 2.5], [-2.8, 1.9]] as const) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = '#120c0a';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(tiznado, 6 * escala, 11 * escala, 8 * escala, 5 * escala, -2.7, -2.3, 5.5, 4.4);
  ctx.restore();
  // Tuercas y cristales.
  for (let i = 0; i < 16; i++) {
    const [a, d, r] = [azar(0, 2 * Math.PI), azar(8, 15), azar(0.3, 0.75)];
    ctx.fillStyle = ['#8d857a', '#2a2320', '#cfe9f2'][i % 3]!;
    ctx.fillRect(C + Math.cos(a) * d, C + Math.sin(a) * d, r, r);
  }
  ctx.restore();
}
