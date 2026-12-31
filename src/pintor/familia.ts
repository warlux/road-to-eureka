// Quienes se quedan en la casa del inicio (plan, 5.25): una mujer pelirroja y un niño de rizos. De frente, con el origen entre los pies.
// `saluda`: con un brazo en alto. Es un guiño, no una parte del juego.
import type { Ctx } from './casa.ts';

export const MUJER = { x: 34, alto: 112 } as const;
export const NINO = { x: 26, alto: 70 } as const;

const LINEA = '#3a2a22';
/** La misma para los dos. */
const PIEL = '#f6cfb0';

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
  const [piel, pelo, negro, blanco] = [PIEL, '#d8342a', '#2b2a33', '#f7f4ee'];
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

/** De dos o tres años: cabeza grande, cuerpo corto y trazo fino. */
export function pintarNino(ctx: Ctx, saluda: boolean): void {
  const { forma, oval, linea } = pinceles(ctx);
  const FINO = 1.1;
  const [pelo, rizo, brillo] = ['#5a3a28', '#3f281b', '#94684a'];
  const [sudadera, puno, pantalon] = ['#bb6244', '#94472f', '#eeebe3'];
  const manga = (x0: number, y0: number, x1: number, y1: number): void => {
    for (const [ancho, color] of [[5.4 + 2 * FINO, LINEA], [5.4, sudadera]] as const) linea(color, ancho, () => {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    });
  };
  // Zapatos y pantalón, claro y holgado.
  for (const s of [-1, 1]) {
    forma('#ffffff', () => ctx.ellipse(s * 5, -2.6, 4.4, 2.5, 0, 0, 2 * Math.PI), FINO);
    forma(pantalon, () => ctx.roundRect(s * 4.7 - 4.3, -17, 8.6, 13.6, [3, 3, 4, 4]), FINO);
  }
  // Brazos y manitas.
  oval(PIEL, -14.2, -18.4, 2.4, 2.4, FINO);
  manga(-7.5, -28, -12.2, -22.4);
  const [mx, my] = saluda ? [19.6, -37] : [14.2, -18.4];
  oval(PIEL, mx, my, 2.4, 2.4, FINO);
  manga(7.5, -28, mx - (saluda ? 4 : 2), my + (saluda ? 4 : -4));
  // Sudadera con cremallera y unos dibujitos.
  forma(sudadera, () => ctx.roundRect(-9.2, -32.5, 18.4, 18, [6, 6, 4, 4]), FINO);
  forma(puno, () => ctx.roundRect(-8.5, -17.6, 17, 2.6, 1.2), 0);
  linea(puno, 1, () => {
    ctx.moveTo(0, -31);
    ctx.lineTo(0, -18);
  });
  for (const [x, y] of [[-5.4, -26.4], [4.6, -24.4], [-3.6, -21.4], [6, -29]] as const) forma('#4a2b22', () => {
    ctx.moveTo(x, y - 1.3);
    ctx.lineTo(x + 1.1, y + 1);
    ctx.lineTo(x - 1.1, y + 1);
    ctx.closePath();
  }, 0);

  /** Un rizo: parte de una vuelta, de un trazo muy fino. `de` y `cuanto`, en vueltas. */
  const vuelta = (color: string, x: number, y: number, r: number, de: number, cuanto: number, ancho: number): void => linea(color, ancho, () => ctx.arc(x, y, r, de * 2 * Math.PI, (de + cuanto) * 2 * Math.PI));
  // El pelo de atrás, ligero: poca masa, sin contorno, y muchos rizos finos que se escapan de ella.
  forma(pelo, () => {
    ctx.moveTo(-14.6, -39.6);
    ctx.bezierCurveTo(-18.6, -44, -17.4, -53, -13.4, -57.4);
    ctx.bezierCurveTo(-9, -62.4, -4, -63.6, 0.6, -63.4);
    ctx.bezierCurveTo(6, -63.4, 11, -61.4, 14, -57);
    ctx.bezierCurveTo(17.8, -52, 18.4, -44, 14.6, -39.6);
    ctx.closePath();
  }, 0);
  /** Un rizo suelto: sale de (x, y) hacia `a`, en vueltas, y se enrosca hacia `lado`. */
  const suelto = (x: number, y: number, a: number, largo: number, lado: 1 | -1, ancho = 1.05): void => {
    const [ux, uy] = [Math.cos(a * 2 * Math.PI) * largo, Math.sin(a * 2 * Math.PI) * largo];
    const en = (u: number, n: number): [number, number] => [x + ux * u - uy * n * lado, y + uy * u + ux * n * lado];
    linea(pelo, ancho, () => {
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(...en(0.75, -0.25), ...en(1.25, 0.35), ...en(0.85, 0.75));
      ctx.quadraticCurveTo(...en(0.5, 0.95), ...en(0.42, 0.55));
    });
  };
  for (const [x, y, a, largo, lado] of [
    [-15.4, -42, 0.44, 3.6, -1], [-16.4, -46.6, 0.5, 4.2, 1], [-16, -51.4, 0.55, 3.8, -1], [-13.6, -56, 0.6, 4.6, -1], [-9.8, -59.8, 0.66, 3.8, 1], [-5.4, -61.8, 0.7, 4.4, -1],
    [-0.4, -62.4, 0.76, 3.8, 1], [4.6, -62, 0.8, 4.6, 1], [9.4, -60, 0.86, 3.8, -1], [13.4, -56.4, 0.92, 4.6, 1], [16, -51.4, 0.96, 3.8, 1], [16.6, -46.4, 0, 4.2, -1], [15.6, -42, 0.06, 3.6, 1],
  ] as const) suelto(x, y, a, largo * 0.8, lado);
  // Orejas y cara, de mofletes redondos.
  for (const s of [-1, 1]) {
    oval(PIEL, s * 14, -43, 2.8, 3.3, FINO);
    oval('#eeb592', s * 14.2, -43, 1.2, 1.7, 0);
  }
  forma(PIEL, () => {
    ctx.moveTo(0, -59.4);
    ctx.bezierCurveTo(9.4, -59.4, 13.6, -53, 13.6, -45.8);
    ctx.bezierCurveTo(13.6, -36.6, 8, -32.4, 0, -32.4);
    ctx.bezierCurveTo(-8, -32.4, -13.6, -36.6, -13.6, -45.8);
    ctx.bezierCurveTo(-13.6, -53, -9.4, -59.4, 0, -59.4);
    ctx.closePath();
  }, FINO);
  // Ojos que ríen, cejas finas, naricita y colorete.
  for (const s of [-1, 1]) {
    linea(LINEA, 1.7, () => ctx.arc(s * 5.8, -43.6, 2.5, 1.12 * Math.PI, 1.88 * Math.PI));
    linea('#a9785a', 1, () => ctx.arc(s * 6, -46.4, 3.6, 1.25 * Math.PI, 1.75 * Math.PI));
    oval('#f5a996', s * 9.4, -40, 2.7, 1.8, 0);
  }
  linea('#d9946f', 1.1, () => ctx.arc(0, -42.6, 1.3, 0.15 * Math.PI, 0.85 * Math.PI));
  // La risa: boca abierta, dientecitos y lengua.
  const boca = (): void => {
    ctx.moveTo(-4.4, -39.4);
    ctx.quadraticCurveTo(0, -38.4, 4.4, -39.4);
    ctx.quadraticCurveTo(3.8, -33.8, 0, -33.8);
    ctx.quadraticCurveTo(-3.8, -33.8, -4.4, -39.4);
    ctx.closePath();
  };
  forma('#8e3b36', boca, 0);
  ctx.save();
  ctx.beginPath();
  boca();
  ctx.clip();
  oval('#f0887e', 0, -34, 2.6, 1.8, 0);
  forma('#ffffff', () => ctx.rect(-3.4, -40, 6.8, 2.1), 0);
  ctx.restore();
  linea(LINEA, 1.1, boca);

  // El flequillo, corto y ralo: deja ver la frente.
  forma(pelo, () => {
    ctx.moveTo(-13.6, -49);
    ctx.bezierCurveTo(-15, -58, -8, -62.4, 0, -62.4);
    ctx.bezierCurveTo(8, -62.4, 15, -58, 13.6, -49);
    ctx.quadraticCurveTo(12.6, -52.6, 10.6, -54);
    ctx.quadraticCurveTo(8.4, -55.6, 5.4, -55.4);
    ctx.quadraticCurveTo(2.6, -57.8, -0.6, -57.4);
    ctx.quadraticCurveTo(-3.4, -56, -6.4, -56.6);
    ctx.quadraticCurveTo(-9.6, -55.8, -11.2, -53.4);
    ctx.quadraticCurveTo(-13, -51.6, -13.6, -49);
    ctx.closePath();
  }, 0);
  for (const [x, y, a, largo, lado] of [[-9.8, -55.6, 0.3, 3.4, 1], [-4.2, -57, 0.27, 4.2, -1], [2, -56.6, 0.22, 3.2, 1], [7.6, -55.6, 0.2, 3.8, 1]] as const) suelto(x, y, a, largo, lado, 1.15);
  // Mechones finos por dentro, unos más oscuros y otros con luz.
  for (const [x, y, r, de] of [[-14.6, -47, 2.4, 0.3], [-12.2, -55, 2.6, 0.45], [-6.6, -59.4, 2.6, 0.5], [0.6, -60.4, 2.5, 0.55], [7.4, -59, 2.6, 0.6], [12.8, -54.4, 2.6, 0.7], [15, -46.6, 2.4, 0.8]] as const) {
    vuelta(rizo, x, y, r, de, 0.5, 0.75);
    vuelta(brillo, x + 0.3, y + 0.2, r - 1, de, 0.55, 0.7);
  }
  for (const [x, y, r, de] of [[-9.4, -57.8, 1.6, 0.4], [-2.8, -60.2, 1.7, 0.5], [4.2, -60.2, 1.7, 0.6], [10.4, -57.2, 1.6, 0.7]] as const) vuelta(brillo, x, y, r, de, 0.5, 0.7);
}
