// La casa de la que se sale (plan, 6.4): una cabaña de troncos junto al inicio del mapa del mundo. En px del mapa.
//
// Es decorado: contorno suave y, en el mapa, colores gastados (`paisaje.ts`). Lo que se puede tocar lleva el contorno oscuro.
import { caja as cajaCon, disco, type Ctx } from './casa.ts';
import { azar, claro, TIERRA } from './tierra.ts';

/** Lo que ocupa el dibujo. `y`: la altura de su sendero. `humo`: la boca de la chimenea. */
export const CASA_RUSTICA = { ancho: 262, alto: 184, y: 160, humo: { x: 47, y: 22 } } as const;

const LINEA = '#5e452c';
const caja = (ctx: Ctx, x: number, y: number, w: number, h: number, color: string, borde = 0): void => cajaCon(ctx, x, y, w, h, color, borde * 0.8, LINEA);

const TRONCO = { base: '#a8713f', luz: '#c58d56', sombra: '#7d4f28' } as const;
const PAJA = { base: '#d3a94c', luz: '#ecca74', sombra: '#a87f30' } as const;

/** Un sendero estrecho, de la puerta a la valla: no es una carretera, y no debe parecerlo. */
function suelo(ctx: Ctx): void {
  const { ancho, y } = CASA_RUSTICA;
  const contorno = (crece: number): void => {
    ctx.beginPath();
    claro(ctx, 100, y, 70 + crece, 16 + crece, 700);
    const medio = 10 + crece;
    for (let i = 0; i <= 12; i++) {
      const p = [130 + i * 10, y - medio + (azar(i + 600) - 0.5) * 5] as const;
      if (i) ctx.lineTo(...p);
      else ctx.moveTo(...p);
    }
    ctx.quadraticCurveTo(ancho - 1, y, 250, y + medio);
    for (let i = 12; i >= 0; i--) ctx.lineTo(130 + i * 10, y + medio + (azar(i + 660) - 0.5) * 5);
    ctx.closePath();
  };
  contorno(3);
  ctx.fillStyle = TIERRA.borde;
  ctx.fill();
  contorno(0);
  ctx.fillStyle = TIERRA.base;
  ctx.fill();
}

function cabana(ctx: Ctx): void {
  const [x, w, base] = [26, 128, 146];
  const pared = 88;
  ctx.fillStyle = 'rgba(10, 50, 20, 0.32)';
  ctx.fillRect(x + 8, 60, w + 12, base - 54);
  // Chimenea de piedra, por detrás del tejado.
  caja(ctx, 36, 22, 22, 44, '#9a948a', 3);
  for (const [px, py, pw] of [[36, 24, 9], [48, 24, 10], [38, 33, 12], [52, 33, 6], [36, 42, 8], [47, 42, 11]] as const) caja(ctx, px, py, pw, 7, '#b8b2a7');
  caja(ctx, 33, 18, 28, 6, '#7f796f', 3);
  // Troncos, uno encima de otro, con las puntas asomando en las esquinas.
  caja(ctx, x, pared, w, base - pared, TRONCO.base, 3);
  for (let i = 0; i < 5; i++) {
    const y = pared + i * 11.6;
    caja(ctx, x, y, w, 3, TRONCO.luz);
    caja(ctx, x, y + 9, w, 2.6, TRONCO.sombra);
    for (const ex of [x, x + w]) {
      disco(ctx, ex, y + 5.8, 6.8, LINEA);
      disco(ctx, ex, y + 5.8, 4.6, '#dfb27a');
      disco(ctx, ex, y + 5.8, 2, TRONCO.sombra);
    }
  }
  // Puerta de tablas, con su piedra delante, y una ventana encendida.
  caja(ctx, 84, 97, 28, 49, '#6b4322', 3);
  for (const px of [93, 102]) caja(ctx, px, 97, 1.8, 49, '#4c2e15');
  disco(ctx, 107, 126, 2.4, '#ffd21f');
  caja(ctx, 80, 145, 36, 6, '#b8b2a7', 2.4);
  caja(ctx, 44, 107, 24, 20, '#ffdf7a', 3);
  caja(ctx, 55, 107, 2.4, 20, LINEA);
  caja(ctx, 44, 116, 24, 2.4, LINEA);
  // Un farol junto a la puerta.
  caja(ctx, 126, 106, 9, 12, '#ffdf7a', 2.4);
  // Tejado de paja, con el alero desigual.
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 8, 46);
  ctx.lineTo(x + w - 8, 46);
  ctx.lineTo(x + w + 13, 90);
  for (let i = 0; i <= 15; i++) ctx.lineTo(x + w + 11 - i * 10, 91 + (i % 2 ? 6 : 0) + azar(i + 800) * 3);
  ctx.closePath();
  ctx.fillStyle = PAJA.base;
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 74; i++) {
    const [px, py] = [x - 10 + azar(i + 820) * (w + 20), 48 + azar(i + 900) * 40];
    ctx.strokeStyle = i % 3 ? PAJA.sombra : PAJA.luz;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + (px - (x + w / 2)) * 0.09, py + 9);
    ctx.stroke();
  }
  ctx.restore();
  caja(ctx, x + 6, 42, w - 12, 7, PAJA.sombra, 2.6);
}

/** Leña cortada, contra la pared. */
function lenera(ctx: Ctx, x: number, y: number): void {
  for (const [dx, dy] of [[0, 0], [13, 0], [26, 0], [6.5, -11], [19.5, -11]] as const) {
    disco(ctx, x + dx, y + dy, 7.6, LINEA);
    disco(ctx, x + dx, y + dy, 5.4, '#dfb27a');
    disco(ctx, x + dx, y + dy, 2.6, '#c08d52');
  }
}

/** Una valla baja, de `n` postes. */
function valla(ctx: Ctx, x: number, y: number, n: number): void {
  for (const dy of [-13, -6]) caja(ctx, x, y + dy, (n - 1) * 17, 3.4, TRONCO.luz, 1.8);
  for (let i = 0; i < n; i++) caja(ctx, x + i * 17 - 3, y - 18, 6, 18, TRONCO.base, 1.8);
}

export function pintarCasaRustica(ctx: Ctx): void {
  valla(ctx, 178, 128, 4);
  suelo(ctx);
  cabana(ctx);
  lenera(ctx, 158, 143);
}
