// La escuela de manejo del mapa del mundo (plan, 6.4): un camino de tierra que sale de la carretera hasta un patio con conos y su
// casa. En px del mapa.
import { caja, CASA, disco, pintarCasa, TINTA, type AspectoCasa, type Ctx } from './casa.ts';

/** Lo que ocupa el dibujo, y dónde está dentro de él el centro de la explanada, que es el del nodo. */
export const ESCUELA = { ancho: 470, alto: 262, x: 191, y: 160 } as const;

const TIERRA = { borde: '#8a6238', base: '#c1935f', clara: '#d2a873', rodada: '#a97a48' } as const;
/** El patio, delante de la casa. */
const PATIO = { x: 352, y: 186, rx: 104, ry: 52 } as const;
const SUELO_CASA = 152;

/** Siempre el mismo número para la misma semilla, de 0 a 1. */
const azar = (n: number): number => {
  const x = Math.sin(n * 91.7 + 4.3) * 24634.6345;
  return x - Math.floor(x);
};

/** Un claro de tierra, con el borde irregular de lo que no está asfaltado. */
function claro(ctx: Ctx, x: number, y: number, rx: number, ry: number, semilla: number): void {
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    const d = (azar((i % n) + semilla) - 0.5) * 6;
    const [px, py] = [x + Math.cos(a) * (rx + d), y + Math.sin(a) * (ry + d)];
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/** El camino, la explanada y el patio, en un solo trazo. `crece`: cuánto se ensancha. */
function contornoTierra(ctx: Ctx, crece: number): void {
  const { x, y } = ESCUELA;
  const medio = 31 + crece;
  ctx.beginPath();
  for (let i = 0; i <= 13; i++) {
    const p = [4 + i * 9, y - medio + (azar(i) - 0.5) * 5] as const;
    if (i) ctx.lineTo(...p);
    else ctx.moveTo(...p);
  }
  for (let i = 13; i >= 0; i--) ctx.lineTo(4 + i * 9, y + medio + (azar(i + 60) - 0.5) * 5);
  // La tierra que las ruedas han dejado en el asfalto.
  for (let i = 1; i < 8; i++) ctx.lineTo(3 + 9 * azar(i + 340), y + medio - (i * 2 * medio) / 8);
  ctx.closePath();
  claro(ctx, x, y, 84 + crece, 72 + crece, 400);
  claro(ctx, PATIO.x, PATIO.y, PATIO.rx + crece, PATIO.ry + crece, 500);
}

function tierra(ctx: Ctx): void {
  const { x, y } = ESCUELA;
  contornoTierra(ctx, 4);
  ctx.fillStyle = TIERRA.borde;
  ctx.fill();
  contornoTierra(ctx, 0);
  ctx.fillStyle = TIERRA.base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = TIERRA.clara;
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.ellipse(azar(i + 100) * ESCUELA.ancho, y + (azar(i + 130) - 0.4) * 170, 9 + 14 * azar(i + 160), 4 + 5 * azar(i + 190), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  // Rodadas de tantos principiantes: entran, dan la vuelta y hacen eses entre los conos.
  ctx.strokeStyle = TIERRA.rodada;
  ctx.lineWidth = 5;
  ctx.setLineDash([9, 4]);
  for (const s of [-6, 6]) {
    ctx.beginPath();
    ctx.moveTo(0, y + 2 * s);
    ctx.lineTo(112, y + 2 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, 60 + s, 49 + s, 0, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) ctx.lineTo(262 + i * 3, CONOS.y - 5 + s + Math.sin((i / 60) * Math.PI * CONOS.x.length - Math.PI / 2) * 15);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 3 ? TIERRA.borde : '#e6c69a';
    const r = 1.2 + 1.8 * azar(i + 220);
    ctx.fillRect(azar(i + 250) * ESCUELA.ancho, y + (azar(i + 280) - 0.4) * 160, r, r);
  }
  ctx.restore();
}

/** Los conos del patio, en fila. */
const CONOS = { x: [292, 337, 382, 427], y: 204 } as const;

function cono(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = 'rgba(60, 35, 10, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 1, 11, 5, 0, 0, 2 * Math.PI);
  ctx.fill();
  caja(ctx, x - 8, y - 3, 16, 5, '#f2711c', 1.5);
  const tronco = (y0: number, y1: number, color: string): void => {
    const medio = (v: number): number => 1.5 + ((v - (y - 22)) / 19) * 5;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [a, b] of [[-medio(y0), y0], [medio(y0), y0], [medio(y1), y1], [-medio(y1), y1]] as const) ctx.lineTo(x + a, b);
    ctx.fill();
  };
  tronco(y - 24, y - 2, TINTA);
  tronco(y - 22, y - 3, '#f2711c');
  tronco(y - 15, y - 9, '#ffffff');
}

/** Un birrete, con el origen en el centro de su tabla. */
function birrete(ctx: Ctx, ancho: number): void {
  const [a, b] = [ancho / 2, ancho * 0.2];
  const forma = (color: string, puntos: readonly (readonly [number, number])[]): void => {
    ctx.beginPath();
    for (const p of puntos) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 2;
  forma('#26407a', [[-a * 0.55, 0], [a * 0.55, 0], [a * 0.55, b * 1.6], [-a * 0.55, b * 1.6]]);
  forma('#3a5fb0', [[-a, 0], [0, -b], [a, 0], [0, b]]);
  // La borla.
  ctx.strokeStyle = '#ffd21f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(a * 0.82, b * 0.25);
  ctx.lineTo(a * 0.82, b * 1.7);
  ctx.stroke();
  disco(ctx, a * 0.82, b * 1.9, 2.8, '#ffd21f');
}

/** El letrero: un carro de frente, contento y con birrete. */
function carroConBirrete(ctx: Ctx): void {
  ctx.translate(0, 3);
  const redonda = (x: number, y: number, w: number, h: number, r: number, color: string, borde = 2): void => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
    if (!borde) return;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = borde;
    ctx.stroke();
  };
  for (const s of [-1, 1]) redonda(s * 13 - 4, 13, 8, 9, 2, '#2b2b2b');
  redonda(-13, -7, 26, 15, 5, '#d8362c');
  redonda(-10, -4, 20, 9, 3, '#9fdcf7');
  redonda(-19, 3, 38, 15, 6, '#e5433a');
  for (const s of [-1, 1]) {
    disco(ctx, s * 11.5, 9, 5, TINTA);
    disco(ctx, s * 11.5, 9, 3.6, '#fff8d8');
    disco(ctx, s * 11.5 + 0.8, 9, 1.7, TINTA);
  }
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 8.5, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.translate(0, -18);
  ctx.rotate(-0.12);
  birrete(ctx, 32);
}

const ASPECTO: AspectoCasa = { tejado: '#d8362c', raya: '#b52820', luz: '#f0685c', pared: '#fff1d2', alero: '#d9c08c', icono: carroConBirrete };

export function pintarEscuela(ctx: Ctx): void {
  tierra(ctx);
  pintarCasa(ctx, PATIO.x - CASA.ancho / 2, SUELO_CASA, ASPECTO);
  for (const x of CONOS.x) cono(ctx, x, CONOS.y);
}
