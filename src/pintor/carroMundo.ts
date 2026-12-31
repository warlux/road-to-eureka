// El carro del mapa del mundo (plan, 6.4): el mismo del nivel, visto de cerca. Modesto y con sus años: ruedas al aire, guardabarros,
// faros redondos y una maleta atada detrás, que acaba de salir de casa. Visto desde arriba, mirando al norte. En px del mapa.
import { TINTA, type Ctx } from './casa.ts';

/** Lado del dibujo. El carro va centrado. */
export const CARRO_MUNDO = 80;

/** Los rojos del carro del nivel. */
const ROJO = { vivo: '#ed1c24', medio: '#c81018', oscuro: '#880015', brillo: '#ff6a60' } as const;
const CROMO = { claro: '#eef2f4', medio: '#aab4ba' } as const;

export function pintarCarroMundo(ctx: Ctx): void {
  ctx.save();
  ctx.translate(CARRO_MUNDO / 2, CARRO_MUNDO / 2);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 1.6;
  const forma = (color: string, trazar: () => void, borde = true): void => {
    ctx.beginPath();
    trazar();
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (borde) ctx.stroke();
  };
  const caja = (color: string, x: number, y: number, w: number, h: number, r: number | number[] = 0, borde = true): void => forma(color, () => ctx.roundRect(x, y, w, h, r), borde);
  const circulo = (color: string, x: number, y: number, r: number, borde = true): void => forma(color, () => ctx.arc(x, y, r, 0, 2 * Math.PI), borde);

  // La sombra, igual por todos lados: el carro gira.
  forma('rgba(0, 0, 0, 0.24)', () => ctx.roundRect(-24, -32, 48, 66, 12), false);
  // Las cuatro ruedas, al aire, con su banda blanca.
  for (const s of [-1, 1]) {
    for (const y of [-24, 9]) {
      caja('#151515', s * 18 - 5, y, 10, 18, 2.5);
      caja('#e9e4d6', s * 21 - 0.7, y + 3.5, 1.4, 11, 0.7, false);
    }
    // Estribo de madera, de un guardabarros al otro.
    caja('#8a5a33', s * 15 - 2.5, -8, 5, 18, 1);
    // Guardabarros: cubren media rueda y se afinan hacia el centro del carro.
    forma(ROJO.oscuro, () => {
      ctx.moveTo(s * 8, -25);
      ctx.quadraticCurveTo(s * 16, -27, s * 16.5, -16);
      ctx.quadraticCurveTo(s * 17, -8, s * 14, -5);
      ctx.lineTo(s * 9, -7);
    });
    forma(ROJO.oscuro, () => {
      ctx.moveTo(s * 10, 6);
      ctx.quadraticCurveTo(s * 16.5, 6, s * 16.5, 17);
      ctx.quadraticCurveTo(s * 16.5, 26, s * 10, 27);
    });
  }
  // Parachoques y la maleta, atada con sus correas.
  caja(CROMO.medio, -14, -33.5, 28, 3.4, 1.7);
  caja('#8f5c30', -10, 23, 20, 10, 2);
  for (const x of [-5.5, 3.5]) caja('#e0b45a', x, 23, 2, 10, 0, false);
  // Capó, más estrecho por delante, con el radiador en la punta y sus rejillas.
  forma(ROJO.vivo, () => {
    ctx.moveTo(-6.5, -29);
    ctx.lineTo(6.5, -29);
    ctx.lineTo(10.5, -6);
    ctx.lineTo(-10.5, -6);
  });
  forma(ROJO.brillo, () => ctx.roundRect(-3.6, -27, 2.4, 19, 1.2), false);
  forma(ROJO.oscuro, () => ctx.rect(-0.6, -28, 1.2, 21), false);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) forma(ROJO.oscuro, () => ctx.rect(s * (5.4 + i * 0.5) - 1.4, -21 + i * 3.4, 2.8, 1.3), false);
  caja(CROMO.claro, -6.5, -31, 13, 3.6, 1.6);
  for (const s of [-1, 1]) {
    circulo(CROMO.claro, s * 10.5, -27, 3.7);
    circulo('#ffe9a0', s * 10.5, -27.4, 2.1, false);
  }
  // La cabina: caja roja, parabrisas y techo oscuro, como el del nivel.
  caja(ROJO.vivo, -12.5, -8, 25, 32, [3, 3, 6, 6]);
  forma('#8fd3f0', () => {
    ctx.moveTo(-10, -5.5);
    ctx.lineTo(10, -5.5);
    ctx.lineTo(8.6, -1);
    ctx.lineTo(-8.6, -1);
  });
  caja(ROJO.oscuro, -9.5, 0.5, 19, 17, 2.5);
  forma(ROJO.medio, () => ctx.roundRect(-7.5, 2.2, 15, 2, 1), false);
  forma(ROJO.brillo, () => ctx.roundRect(-9, 19.4, 18, 1.8, 0.9), false);
  ctx.restore();
}
