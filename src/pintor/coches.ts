// Los coches que se compran (etapa 2, 3.3), vistos desde arriba: así van por el mapa y por los niveles. Miran al norte y van centrados en un
// cuadro de `CARRO_MUNDO` px, como el inicial, que está en `carroMundo.ts`. Cada uno con su color y su silueta: dentro de un nivel miden
// unos 30 px, y hay que distinguirlos igual. De perfil, para la tienda, están en `perfiles.ts`.
import { CARRO_MUNDO, pintarCarroMundo } from './carroMundo.ts';
import { TINTA, type Ctx } from './casa.ts';

const CRISTAL = '#8fd3f0';
const CROMO = { claro: '#eef2f4', medio: '#aab4ba' } as const;

function pinceles(ctx: Ctx) {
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
  /** La misma cosa a los dos lados. */
  const pares = (hacer: (s: -1 | 1) => void): void => {
    hacer(-1);
    hacer(1);
  };
  const ruedas = (x: number, ys: readonly number[], ancho = 9, largo = 16): void => pares((s) => {
    for (const y of ys) caja('#151515', s * x - ancho / 2, y, ancho, largo, 2.5);
  });
  /** Parabrisas o luneta: un trapecio entre `y0` e `y1`. */
  const cristal = (y0: number, a0: number, y1: number, a1: number): void => forma(CRISTAL, () => {
    ctx.moveTo(-a0, y0);
    ctx.lineTo(a0, y0);
    ctx.lineTo(a1, y1);
    ctx.lineTo(-a1, y1);
  });
  return { forma, caja, circulo, pares, ruedas, cristal };
}

/** Pequeño, redondo y azul. */
function utilitario(ctx: Ctx): void {
  const { forma, caja, circulo, pares, ruedas, cristal } = pinceles(ctx);
  caja('rgba(0, 0, 0, 0.24)', -21, -28, 42, 58, 14, false);
  ruedas(16.5, [-21, 8]);
  caja('#2b9ad6', -17.5, -29, 35, 57, [13, 13, 10, 10]);
  caja('#8ed4f7', -13.5, -25.5, 3, 11, 1.5, false);
  pares((s) => {
    circulo('#fff3c0', s * 11.5, -25.6, 3.3);
    caja('#d8342b', s * 12 - 3, 24, 6, 3, 1);
    caja('#1d6f9e', s * 18.6 - 2, -12, 4, 4.5, 1.5); // retrovisores
  });
  cristal(-12.5, 13.4, -5.5, 11.6);
  caja('#55b9ea', -12, -5.5, 24, 21, 4);
  caja('#8ed4f7', -9.5, -3, 19, 2.4, 1.2, false);
  cristal(15.5, 11, 20.5, 12.4);
  forma('#1d6f9e', () => ctx.rect(-0.7, -26.5, 1.4, 12.5), false);
}

/** Largo, crema y de madera por los lados, con la baca cargada de maletas. */
function familiar(ctx: Ctx): void {
  const { caja, circulo, pares, ruedas, cristal } = pinceles(ctx);
  caja('rgba(0, 0, 0, 0.24)', -23, -34, 46, 72, 9, false);
  ruedas(18, [-26, 13]);
  caja('#f5ead0', -18.5, -35, 37, 71, [8, 8, 5, 5]);
  pares((s) => caja('#a8703d', s * 16.6 - 1.9, -12, 3.8, 44, 1)); // los costados de madera
  caja(CROMO.medio, -13, -36.5, 26, 3.4, 1.7);
  pares((s) => {
    circulo('#ffe9a0', s * 12.5, -31.5, 3.2);
    caja('#d8342b', s * 12.5 - 3.2, 32.8, 6.4, 3, 1);
  });
  caja('#d9c89c', -5.5, -31, 11, 15, 3, false);
  cristal(-15.5, 14, -8, 12.2);
  caja('#e9dab4', -13, -8, 26, 36, 3);
  // La baca y el equipaje.
  for (const y of [-4, 24]) caja(CROMO.medio, -11.5, y, 23, 2, 1, false);
  caja('#c2452f', -10, -2, 11, 15, 2);
  caja('#3f7d5a', 2.5, 0, 8, 12, 2);
  caja('#7a5230', -9, 15, 18, 8.5, 2);
  for (const x of [-6, 4]) caja('#e0b45a', x, 15, 2, 8.5, 0, false);
  cristal(28, 12, 32, 13.4);
}

/** Ancho, mostaza y con seis ruedas. */
function todoterreno(ctx: Ctx): void {
  const { caja, circulo, pares, ruedas, cristal } = pinceles(ctx);
  caja('rgba(0, 0, 0, 0.26)', -28, -33, 56, 70, 9, false);
  ruedas(22, [-29, -2, 17], 12, 17);
  pares((s) => {
    for (const y of [-29, -2, 17]) for (let i = 0; i < 4; i++) caja('#3a3a3a', s * 22 - 6, y + 2.2 + i * 3.8, 12, 1.3, 0, false); // los tacos
  });
  caja('#3f4447', -15, -36.5, 30, 5, 2); // la defensa, con su torno
  caja('#e3a21a', -19, -32, 38, 65, 5);
  pares((s) => {
    circulo('#fff3c0', s * 13, -29.5, 3.4);
    caja('#b57c0b', s * 16.6 - 2.2, -24, 4.4, 53, 1.5, false);
    caja('#d8342b', s * 13 - 3.5, 30, 7, 3, 1);
  });
  for (const x of [-5.5, -1.2, 3.1]) caja('#9a6906', x, -27, 2.4, 10, 1, false);
  cristal(-14.5, 14.5, -7.5, 13.2);
  caja('#f2c04a', -14, -7.5, 28, 24, 2.5);
  // Cuatro faros en el techo.
  caja('#3f4447', -12, -6, 24, 5, 2);
  for (const x of [-8.6, -2.9, 2.9, 8.6]) circulo('#fff3c0', x, -3.5, 1.9, false);
  caja('#8a6a2c', -14, 17, 28, 13.5, 2);
  circulo('#151515', 0, 23.5, 6.8);
  circulo(CROMO.medio, 0, 23.5, 2.6, false);
}

/** Bajo, negro y envuelto en llamas. */
function llamas(ctx: Ctx): void {
  const { forma, caja, pares, ruedas, cristal } = pinceles(ctx);
  caja('rgba(0, 0, 0, 0.26)', -24, -35, 48, 72, 14, false);
  // Lo que deja detrás.
  for (const [color, largo, ancho] of [['#ff5a1a', 40, 9], ['#ffc933', 36, 5.5]] as const) pares((s) => forma(color, () => {
    ctx.moveTo(s * 9 - ancho / 2, 28);
    ctx.quadraticCurveTo(s * 9 - ancho / 2, 34, s * 9, largo);
    ctx.quadraticCurveTo(s * 9 + ancho / 2, 34, s * 9 + ancho / 2, 28);
  }, false));
  ruedas(18.5, [-25, 10], 10, 18);
  forma('#26252c', () => {
    ctx.moveTo(-8, -36);
    ctx.quadraticCurveTo(0, -38.5, 8, -36);
    ctx.quadraticCurveTo(19, -32, 19.5, -20);
    ctx.quadraticCurveTo(16, -4, 20.5, 10);
    ctx.lineTo(20, 29);
    ctx.quadraticCurveTo(0, 33, -20, 29);
    ctx.lineTo(-20.5, 10);
    ctx.quadraticCurveTo(-16, -4, -19.5, -20);
    ctx.quadraticCurveTo(-19, -32, -8, -36);
  });
  // Las llamas salen del morro y corren por los costados.
  for (const [color, e] of [['#ff4a1a', 1], ['#ffc933', 0.62]] as const) pares((s) => forma(color, () => {
    ctx.moveTo(s * 2, -34.5);
    ctx.quadraticCurveTo(s * (4 + 12 * e), -32, s * (6 + 11 * e), -20);
    ctx.quadraticCurveTo(s * (6 + 10 * e), -10, s * (5 + 11 * e), 8 * e - 2);
    ctx.quadraticCurveTo(s * (4 + 8 * e), -8, s * (3 + 7 * e), -10);
    ctx.quadraticCurveTo(s * (4 + 5 * e), -16, s * (2 + 4 * e), -15 * e - 5);
    ctx.quadraticCurveTo(s * 2, -25, s * 2, -34.5);
  }, false));
  pares((s) => forma('#fff3c0', () => {
    ctx.moveTo(s * 9, -33);
    ctx.lineTo(s * 16, -28.5);
    ctx.lineTo(s * 15, -26);
    ctx.lineTo(s * 9, -30);
  }));
  cristal(-8, 12.5, 2, 10.6);
  caja('#3a3843', -10.8, 2, 21.6, 14, 3);
  forma('#ff4a1a', () => ctx.rect(-1.6, 2.6, 3.2, 13), false);
  for (const y of [19, 22]) caja('#101014', -8, y, 16, 1.5, 0.7, false);
  // Alerón.
  caja('#ff4a1a', -21, 25, 42, 5.5, 2);
}

/** El color de cada uno y su sombra, para cuando se le ve con volumen. */
export const TONO_COCHE: Readonly<Record<string, { readonly vivo: string; readonly oscuro: string }>> = {
  inicial: { vivo: '#c41219', oscuro: '#7a0b10' },
  utilitario: { vivo: '#2b9ad6', oscuro: '#1d6f9e' },
  familiar: { vivo: '#f5ead0', oscuro: '#a8703d' },
  todoterreno: { vivo: '#e3a21a', oscuro: '#9a6906' },
  llamas: { vivo: '#26252c', oscuro: '#ff4a1a' },
};

/** El que más luce de cada uno, para celebrarlo. */
export const LUCE_COCHE: Readonly<Record<string, string>> = { inicial: '#ed1c24', utilitario: '#2b9ad6', familiar: '#3f9d6a', todoterreno: '#eda01c', llamas: '#ff5a1a' };

const DIBUJOS: Readonly<Record<string, (ctx: Ctx) => void>> = { utilitario, familiar, todoterreno, llamas };

/** El coche `id`, en su cuadro de `CARRO_MUNDO` px. Uno que no se conoce se ve como el inicial. */
export function pintarCoche(ctx: Ctx, id: string): void {
  const dibujo = DIBUJOS[id];
  if (!dibujo) return pintarCarroMundo(ctx);
  ctx.save();
  ctx.translate(CARRO_MUNDO / 2, CARRO_MUNDO / 2);
  dibujo(ctx);
  ctx.restore();
}
