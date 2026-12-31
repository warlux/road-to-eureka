// La escuela de manejo del mapa del mundo (plan, 6.4): un camino de tierra que sale de la carretera hasta un taller. En px del mapa.
type Ctx = CanvasRenderingContext2D;

/** Lo que ocupa el dibujo, y dónde está dentro de él el centro de la explanada, que es el del nodo. */
export const ESCUELA = { ancho: 270, alto: 300, x: 145, y: 205 } as const;

const TIERRA = { borde: '#8a6238', base: '#c1935f', clara: '#d2a873', rodada: '#a97a48' } as const;

/** Siempre el mismo número para la misma semilla, de 0 a 1. */
const azar = (n: number): number => {
  const x = Math.sin(n * 91.7 + 4.3) * 24634.6345;
  return x - Math.floor(x);
};

function caja(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, borde = 0): void {
  if (borde) {
    ctx.fillStyle = '#1a1208';
    ctx.fillRect(x - borde, y - borde, w + 2 * borde, h + 2 * borde);
  }
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** El camino y la explanada, con el borde irregular de lo que no está asfaltado. `crece`: cuánto se ensancha. */
function contornoTierra(ctx: Ctx, crece: number): void {
  const { x, y } = ESCUELA;
  const medio = 31 + crece;
  ctx.beginPath();
  // Por arriba, de la carretera a la explanada; la vuelta, por abajo.
  for (let i = 0; i <= 8; i++) ctx.lineTo(4 + i * 9, y - medio + (azar(i) - 0.5) * 5);
  const radio = 80 + crece;
  const desde = Math.PI + Math.asin(Math.min(1, medio / radio));
  const vuelta = 2 * Math.PI - 2 * Math.asin(Math.min(1, medio / radio));
  for (let i = 0; i <= 34; i++) {
    const a = desde + (vuelta * i) / 34;
    const r = radio + (azar(i + 20) - 0.5) * 7;
    ctx.lineTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 0.92);
  }
  for (let i = 8; i >= 0; i--) ctx.lineTo(4 + i * 9, y + medio + (azar(i + 60) - 0.5) * 5);
  // La tierra que las ruedas han dejado en el asfalto.
  for (let i = 1; i < 8; i++) ctx.lineTo(3 + 9 * azar(i + 340), y + medio - (i * 2 * medio) / 8);
  ctx.closePath();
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
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    ctx.ellipse(azar(i + 100) * ESCUELA.ancho, y + (azar(i + 130) - 0.5) * 170, 9 + 14 * azar(i + 160), 4 + 5 * azar(i + 190), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  // Rodadas de tantos principiantes: entran, dan la vuelta y salen.
  ctx.strokeStyle = TIERRA.rodada;
  ctx.lineWidth = 6;
  ctx.setLineDash([9, 4]);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, y + s * 14);
    ctx.lineTo(70, y + s * 14);
    ctx.ellipse(x, y, 58 + s * 7, 46 + s * 7, 0, Math.PI * 0.9, Math.PI * -0.9, true);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = i % 3 ? TIERRA.borde : '#e6c69a';
    const r = 1.2 + 1.8 * azar(i + 220);
    ctx.fillRect(azar(i + 250) * ESCUELA.ancho, y + (azar(i + 280) - 0.5) * 160, r, r);
  }
  ctx.restore();
}

/** Taller visto de frente y desde arriba: tejado, fachada con su portón y, en lo alto, la L de quien aprende. */
function taller(ctx: Ctx): void {
  const [x, w] = [ESCUELA.x - 82, 164];
  const [tejado, fachada, suelo] = [34, 78, 128];
  ctx.fillStyle = 'rgba(10, 50, 20, 0.32)';
  ctx.fillRect(x + 8, tejado + 14, w + 8, suelo - tejado - 6);
  caja(ctx, x, tejado, w, fachada - tejado, '#d8362c', 3);
  for (let i = 0; i * 14 < w; i++) caja(ctx, x + i * 14, tejado, 4, fachada - tejado, '#b52820');
  caja(ctx, x, tejado, w, 5, '#f0685c');
  caja(ctx, x + 5, fachada, w - 10, suelo - fachada, '#fff1d2', 3);
  caja(ctx, x + 5, fachada, w - 10, 6, '#d9c08c');
  // El portón, medio subido, con el fondo oscuro.
  const [px, pw] = [x + 51, 62];
  caja(ctx, px, fachada + 10, pw, suelo - fachada - 10, '#241c18', 3);
  for (let i = 0; i < 2; i++) caja(ctx, px, fachada + 10 + i * 8, pw, 6, i ? '#9aa7b4' : '#b9c5d0');
  for (let i = 0; i < 6; i++) caja(ctx, px + 3 + i * 10, suelo - 5, 5, 5, i % 2 ? '#1a1208' : '#ffd21f');
  // Ventanas a los lados.
  for (const vx of [x + 14, x + w - 42]) {
    caja(ctx, vx, fachada + 15, 28, 18, '#6fc3ee', 2.5);
    caja(ctx, vx + 3, fachada + 17, 8, 5, '#d9f2ff');
    caja(ctx, vx + 13, fachada + 15, 2.5, 18, '#1a1208');
  }
  // La placa.
  const lx = ESCUELA.x - 23;
  caja(ctx, lx + 20, tejado - 8, 6, 12, '#1a1208');
  caja(ctx, lx, 6, 46, 46, '#ffffff', 4);
  caja(ctx, lx + 14, 14, 8, 30, '#d8261c');
  caja(ctx, lx + 14, 36, 20, 8, '#d8261c');
}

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
  tronco(y - 24, y - 2, '#1a1208');
  tronco(y - 22, y - 3, '#f2711c');
  tronco(y - 15, y - 9, '#ffffff');
}

/** Ruedas apiladas. */
function ruedas(ctx: Ctx, x: number, y: number): void {
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#0d0d0d';
    ctx.beginPath();
    ctx.ellipse(x, y - i * 7, 14, 8, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    ctx.ellipse(x, y - i * 7 - 1.5, 11.5, 6, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = '#8f8f8f';
  ctx.beginPath();
  ctx.ellipse(x, y - 15.5, 5.5, 3, 0, 0, 2 * Math.PI);
  ctx.fill();
}

export function pintarEscuela(ctx: Ctx): void {
  tierra(ctx);
  taller(ctx);
  ruedas(ctx, ESCUELA.x + 63, 140);
  for (const [x, y] of [[72, 160], [66, 262], [104, 286], [186, 286], [226, 262]] as const) cono(ctx, x, y);
}
