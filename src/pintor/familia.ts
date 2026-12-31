// Quienes se quedan en la casa del inicio (plan, 5.25): una mujer pelirroja y un niño de rizos. De frente, con el origen entre los pies.
// `saluda`: con un brazo en alto. Es un guiño, no una parte del juego.
import type { Ctx } from './casa.ts';

export const MUJER = { x: 34, alto: 112 } as const;
export const NINO = { x: 26, alto: 76 } as const;

const LINEA = '#3a2a22';

type Trazo = () => void;

/** Pinceles con su contorno. */
function pinceles(ctx: Ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const forma = (color: string, trazar: Trazo, borde = 2.2): void => {
    ctx.beginPath();
    trazar();
    ctx.fillStyle = color;
    ctx.fill();
    if (!borde) return;
    ctx.strokeStyle = LINEA;
    ctx.lineWidth = borde;
    ctx.stroke();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, borde = 2.2): void => forma(color, () => ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI), borde);
  const linea = (color: string, ancho: number, trazar: Trazo): void => {
    ctx.beginPath();
    trazar();
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.stroke();
  };
  const brazo = (color: string, ancho: number, x0: number, y0: number, x1: number, y1: number): void => {
    for (const [a, c] of [[ancho + 4, LINEA], [ancho, color]] as const) linea(c, a, () => {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    });
  };
  return { forma, oval, linea, brazo };
}

export function pintarMujer(ctx: Ctx, saluda: boolean): void {
  const { forma, oval, linea, brazo } = pinceles(ctx);
  const [piel, pelo, negro, blanco] = ['#f6cfb0', '#d8342a', '#2b2a33', '#f7f4ee'];
  // El pelo de atrás, hasta los hombros.
  forma(pelo, () => {
    ctx.moveTo(-22, -88);
    ctx.bezierCurveTo(-27, -70, -24, -58, -17, -54);
    ctx.lineTo(19, -54);
    ctx.bezierCurveTo(27, -60, 27, -74, 22, -88);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    brazo(piel, 5, s * 6, -18, s * 6, -6);
    forma(negro, () => ctx.ellipse(s * 7, -3, 6.5, 3.6, 0, 0, 2 * Math.PI), 1.8);
  }
  brazo(piel, 5.5, -14, -52, -21, -32);
  if (saluda) brazo(piel, 5.5, 14, -53, 29, -74);
  else brazo(piel, 5.5, 14, -52, 21, -32);
  // Falda con sus dos volantes.
  forma(negro, () => {
    ctx.moveTo(-9, -42);
    ctx.lineTo(9, -42);
    ctx.quadraticCurveTo(17, -28, 23, -16);
    ctx.lineTo(-23, -16);
    ctx.quadraticCurveTo(-17, -28, -9, -42);
    ctx.closePath();
  });
  for (const [y, ancho] of [[-25, 17], [-15.5, 22.5]] as const) {
    forma(blanco, () => {
      ctx.moveTo(-ancho, y - 2);
      for (let i = 0; i < 6; i++) ctx.quadraticCurveTo(-ancho + ((i + 0.5) * ancho) / 3, y + 9, -ancho + ((i + 1) * ancho) / 3, y - 2);
      ctx.closePath();
    }, 1.4);
  }
  // Corpiño, con mangas de farol y dos cintas.
  for (const s of [-1, 1]) oval(negro, s * 13, -53, 6, 5.5);
  forma(negro, () => ctx.roundRect(-11.5, -59, 23, 19, 5));
  for (const s of [-1, 1]) forma(blanco, () => ctx.rect(s * 5 - 1.5, -56, 3, 14), 0);
  // Cara: ojos oscuros, colorete y una sonrisa.
  oval(piel, 0, -80, 18.5, 18);
  for (const s of [-1, 1]) {
    oval(LINEA, s * 7, -77, 2.5, 3.6, 0);
    oval('#ffffff', s * 7 + 0.8, -78.4, 0.9, 1.1, 0);
    oval('#f0a08c', s * 11.5, -71.5, 3, 1.8, 0);
  }
  linea(LINEA, 1.8, () => ctx.arc(0, -72.5, 4, 0.2 * Math.PI, 0.8 * Math.PI));
  // Flequillo, peinado hacia un lado.
  forma(pelo, () => {
    ctx.moveTo(-21, -76);
    ctx.bezierCurveTo(-26, -100, -10, -107, 3, -106);
    ctx.bezierCurveTo(20, -105, 27, -92, 21, -74);
    ctx.bezierCurveTo(20, -84, 14, -90, 6, -92);
    ctx.bezierCurveTo(-2, -84, -14, -82, -21, -76);
    ctx.closePath();
  });
  linea('#f2695c', 2.4, () => {
    ctx.moveTo(-13, -95);
    ctx.quadraticCurveTo(-4, -103, 7, -101);
  });
}

export function pintarNino(ctx: Ctx, saluda: boolean): void {
  const { forma, oval, linea, brazo } = pinceles(ctx);
  const [piel, pelo, jersey, pantalon] = ['#d79c70', '#2f211c', '#9aa3a8', '#3f5f86'];
  for (const s of [-1, 1]) {
    brazo(pantalon, 5, s * 4.5, -20, s * 4.5, -6);
    forma('#c8493c', () => ctx.ellipse(s * 5.5, -3, 5.5, 3.2, 0, 0, 2 * Math.PI), 1.8);
  }
  brazo(jersey, 5, -8, -33, -14, -21);
  oval(piel, -14.5, -19, 2.8, 2.8, 1.6);
  const [mx, my] = saluda ? [23, -42] : [14.5, -19];
  brazo(jersey, 5, 8, -33, mx - 0.8, my + (saluda ? 2.2 : -2));
  oval(piel, mx, my, 2.8, 2.8, 1.6);
  // Delgado, con su jersey.
  forma(jersey, () => ctx.roundRect(-8, -37, 16, 19, 4.5));
  linea('#c3c9cc', 1.6, () => {
    ctx.moveTo(-6, -21.5);
    ctx.lineTo(6, -21.5);
  });
  // Rizos por detrás, la cara y rizos por encima.
  const rizos = (lista: readonly (readonly [number, number, number])[]): void => {
    for (const [x, y, r] of lista) oval(LINEA, x, y, r + 1.6, r + 1.6, 0);
    for (const [x, y, r] of lista) oval(pelo, x, y, r, r, 0);
  };
  rizos([[-13.5, -56, 4.6], [13.5, -56, 4.6], [-13.5, -48.5, 3.8], [13.5, -48.5, 3.8], [-12, -42.5, 3], [12, -42.5, 3]]);
  oval(piel, 0, -50, 13.5, 13);
  for (const s of [-1, 1]) {
    oval(LINEA, s * 5, -50, 2, 2.8, 0);
    oval('#ffffff', s * 5 + 0.6, -51, 0.8, 0.9, 0);
  }
  // Una sonrisa de oreja a oreja.
  forma('#ffffff', () => {
    ctx.moveTo(-6, -45.5);
    ctx.quadraticCurveTo(0, -37, 6, -45.5);
    ctx.closePath();
  }, 1.6);
  rizos([[-10.5, -60.5, 4.6], [-4.5, -63.5, 5], [3.5, -64, 5], [10, -60.5, 4.6], [-6.5, -58, 3.2], [-1, -59.5, 3], [3.5, -57.5, 3], [8.5, -57.5, 2.8]]);
  for (const [x, y] of [[-9.5, -62], [-3.5, -65], [4.5, -65.5], [10, -62]] as const) linea('#5b4238', 1.3, () => ctx.arc(x, y, 2.4, 1.1 * Math.PI, 1.8 * Math.PI));
}
