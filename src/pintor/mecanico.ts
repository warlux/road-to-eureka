// El mecánico (plan, 5.25): quien enseña a conducir. Es quien dice los carteles, y espera a la puerta de su escuela. De frente, de cuerpo
// entero, con el origen entre los pies. Mide `MECANICO.alto` y no se le ven los ojos: se los tapa la gorra.
import { TINTA, type Ctx } from './casa.ts';

/** Lo que ocupa: `x` es la mitad de su ancho, con la llave en alto. */
export const MECANICO = { x: 56, alto: 136 } as const;

const PIEL = { base: '#eeb48c', sombra: '#d58f68', nariz: '#e59a78' } as const;
const PETO = { base: '#56708a', sombra: '#3f566d', costura: '#d9b35a' } as const;
const CAMISA = { base: '#e8dcc0', sombra: '#cbbb97' } as const;
const GORRA = { base: '#6d4a2e', sombra: '#4a301c', luz: '#8a6240' } as const;

export function pintarMecanico(ctx: Ctx): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const forma = (color: string, trazar: () => void, borde = 2.4): void => {
    ctx.beginPath();
    trazar();
    ctx.fillStyle = color;
    ctx.fill();
    if (!borde) return;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = borde;
    ctx.stroke();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, borde = 2.4, giro = 0): void => forma(color, () => ctx.ellipse(x, y, rx, ry, giro, 0, 2 * Math.PI), borde);
  /** Un brazo: una línea gruesa con su contorno. */
  const brazo = (color: string, puntos: readonly number[]): void => {
    for (const [ancho, c] of [[19, TINTA], [14.5, color]] as const) {
      ctx.beginPath();
      ctx.moveTo(puntos[0]!, puntos[1]!);
      ctx.quadraticCurveTo(puntos[2]!, puntos[3]!, puntos[4]!, puntos[5]!);
      ctx.strokeStyle = c;
      ctx.lineWidth = ancho;
      ctx.stroke();
    }
  };

  // Botas y piernas, cortas.
  for (const s of [-1, 1]) {
    forma('#3b2a1c', () => ctx.roundRect(s * 15 - 13, -10, 26, 10, [6, 6, 2, 2]));
    forma(PETO.sombra, () => ctx.roundRect(s * 14 - 11, -30, 22, 23, 4));
  }
  // El brazo de la cadera va detrás de la barriga.
  brazo(CAMISA.base, [-28, -70, -52, -58, -34, -42]);
  // Barriga: la camisa asoma a los lados del peto.
  oval(CAMISA.base, 0, -56, 37, 31);
  forma(PETO.base, () => {
    ctx.moveTo(-36, -46);
    ctx.bezierCurveTo(-38, -16, -16, -14, 0, -14);
    ctx.bezierCurveTo(16, -14, 38, -16, 36, -46);
    ctx.quadraticCurveTo(24, -54, 18, -78);
    ctx.lineTo(-18, -78);
    ctx.quadraticCurveTo(-24, -54, -36, -46);
    ctx.closePath();
  });
  // Tirantes, botones y el bolsillo con su trapo.
  for (const s of [-1, 1]) {
    forma(PETO.sombra, () => {
      ctx.moveTo(s * 12, -76);
      ctx.lineTo(s * 19, -76);
      ctx.lineTo(s * 25, -90);
      ctx.lineTo(s * 18, -92);
      ctx.closePath();
    }, 2);
    oval(PETO.costura, s * 14.5, -73, 2.6, 2.6, 1.4);
  }
  forma('#c8372d', () => {
    ctx.moveTo(-3, -58);
    ctx.lineTo(4, -65);
    ctx.lineTo(10, -58);
    ctx.closePath();
  }, 1.6);
  forma(PETO.sombra, () => ctx.roundRect(-12, -59, 24, 17, [1, 1, 6, 6]), 1.8);
  ctx.strokeStyle = PETO.costura;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 2.4]);
  ctx.beginPath();
  ctx.moveTo(-9.5, -55.5);
  ctx.lineTo(9.5, -55.5);
  ctx.stroke();
  ctx.setLineDash([]);

  // La llave, en alto, y la mano que la agarra.
  brazo(CAMISA.base, [28, -72, 50, -66, 42, -88]);
  ctx.save();
  ctx.translate(42, -94);
  ctx.rotate(0.2);
  forma('#b9c3ca', () => {
    ctx.moveTo(-3.6, 14);
    ctx.lineTo(-3.6, -18);
    // La boca, abierta hacia arriba.
    ctx.bezierCurveTo(-13, -22, -12, -36, -4.5, -38);
    ctx.lineTo(-4.5, -29);
    ctx.lineTo(0, -26.5);
    ctx.lineTo(4.5, -29);
    ctx.lineTo(4.5, -38);
    ctx.bezierCurveTo(12, -36, 13, -22, 3.6, -18);
    ctx.lineTo(3.6, 14);
    ctx.closePath();
  });
  forma('#eef3f6', () => ctx.rect(-1.8, -16, 1.8, 14), 0);
  ctx.restore();
  oval(PIEL.base, 42, -93, 9, 8);
  for (const y of [-96.5, -92.5]) {
    ctx.beginPath();
    ctx.moveTo(35.5, y);
    ctx.lineTo(43, y + 0.6);
    ctx.strokeStyle = PIEL.sombra;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  oval(PIEL.base, -33, -42, 8, 7);

  // Cabeza ancha, con papada y orejas.
  for (const s of [-1, 1]) oval(PIEL.sombra, s * 21, -101, 5, 6.5, 2);
  oval(PIEL.base, 0, -99, 22, 19.5);
  // Sombra de la gorra, donde estarían los ojos.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -99, 20.8, 18.3, 0, 0, 2 * Math.PI);
  ctx.clip();
  forma('#8d5a3c', () => ctx.rect(-24, -120, 48, 17), 0);
  ctx.restore();
  // Bigote blanco, grueso y largo: tapa la boca y cuelga a los lados.
  forma('#fdfcf7', () => {
    ctx.moveTo(0, -97);
    for (const s of [1, -1]) {
      if (s > 0) {
        ctx.bezierCurveTo(9, -102, 22, -98, 26, -88);
        ctx.bezierCurveTo(29, -81, 28, -72, 24, -67);
        ctx.bezierCurveTo(22, -75, 14, -80, 0, -80);
      } else {
        ctx.bezierCurveTo(-14, -80, -22, -75, -24, -67);
        ctx.bezierCurveTo(-28, -72, -29, -81, -26, -88);
        ctx.bezierCurveTo(-22, -98, -9, -102, 0, -97);
      }
    }
    ctx.closePath();
  });
  ctx.strokeStyle = '#c9c4b4';
  ctx.lineWidth = 1.5;
  for (const s of [-1, 1]) {
    for (const [x0, y0, x1, y1] of [[4, -91, 16, -82], [11, -94, 22.5, -78]] as const) {
      ctx.beginPath();
      ctx.moveTo(s * x0, y0);
      ctx.quadraticCurveTo(s * x1, y0 + 1, s * x1, y1);
      ctx.stroke();
    }
  }
  oval(PIEL.nariz, 0, -99, 8, 6.5);
  oval('#f6c3a6', -2.4, -101.2, 2.4, 1.6, 0);
  // Gorra calada hasta las cejas.
  forma(GORRA.base, () => {
    ctx.moveTo(-25, -109);
    ctx.bezierCurveTo(-30, -124, -16, -133, 2, -133);
    ctx.bezierCurveTo(20, -133, 29, -122, 25, -109);
    ctx.closePath();
  });
  forma(GORRA.luz, () => ctx.ellipse(-7, -125, 10, 3.6, -0.25, 0, 2 * Math.PI), 0);
  forma(GORRA.sombra, () => {
    ctx.moveTo(-26, -111);
    ctx.quadraticCurveTo(0, -119, 26, -111);
    ctx.quadraticCurveTo(24, -101.5, 0, -103.5);
    ctx.quadraticCurveTo(-24, -101.5, -26, -111);
    ctx.closePath();
  });
  ctx.restore();
}
