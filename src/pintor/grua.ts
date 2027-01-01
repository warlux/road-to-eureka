// La grúa del mecánico (etapa 2, 3.7), para el mapa del mundo: amarilla, con sus años, su luz en el techo y el brazo detrás. Vista desde
// arriba, mirando al norte, y del mismo estilo que el carro. En px del mapa.
import { TINTA, type Ctx } from './casa.ts';

/** Lo que mide el dibujo. Va centrada. */
export const GRUA = { ancho: 64, alto: 112, /** Del centro a la punta del brazo, que es de donde cuelga el gancho. */ punta: 47, /** Del centro a la luz del techo, hacia delante. */ luz: 13 } as const;

const AMARILLO = { vivo: '#f7b718', medio: '#dd9a0c', oscuro: '#a86c05', brillo: '#ffdb70' } as const;
const ACERO = { claro: '#cfd6da', medio: '#8d989e', oscuro: '#59636a' } as const;
/** El del overol del mecánico. */
const AZUL = '#4f74a8';

export function pintarGrua(ctx: Ctx): void {
  ctx.save();
  ctx.translate(GRUA.ancho / 2, GRUA.alto / 2);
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

  // La sombra, igual por todos lados: también gira.
  caja('rgba(0, 0, 0, 0.24)', -26, -41, 52, 80, 12, false);
  // Dos ruedas delante y cuatro detrás.
  for (const s of [-1, 1]) for (const y of [-32, 4, 19]) {
    caja('#151515', s * 20 - 5, y, 10, 14, 2.5);
    caja('#e9e4d6', s * 23 - 0.7, y + 3, 1.4, 8, 0.7, false);
  }
  // Parachoques y morro, con sus faros.
  caja(ACERO.medio, -17, -43, 34, 4.4, 2);
  caja(AMARILLO.vivo, -16, -39.5, 32, 21, [7, 7, 2, 2]);
  caja(AMARILLO.brillo, -12, -37, 3, 15, 1.5, false);
  for (const y of [-35.5, -32, -28.5]) caja(AMARILLO.oscuro, -5, y, 10, 1.5, 0.7, false);
  for (const s of [-1, 1]) {
    circulo(ACERO.claro, s * 12.5, -38.5, 3.4);
    circulo('#ffe9a0', s * 12.5, -38.9, 1.9, false);
  }
  // Cabina, con el parabrisas, los retrovisores y el techo.
  for (const s of [-1, 1]) caja(ACERO.medio, s * 20.5 - 2.5, -17, 5, 3.4, 1.4);
  caja(AMARILLO.vivo, -18.5, -19.5, 37, 21, 3.5);
  forma('#8fd3f0', () => {
    ctx.moveTo(-15.5, -17);
    ctx.lineTo(15.5, -17);
    ctx.lineTo(13.5, -12);
    ctx.lineTo(-13.5, -12);
  });
  caja(AMARILLO.medio, -14.5, -10.5, 29, 10, 2.5);
  // Plataforma de acero, con una franja del azul del mecánico a cada lado.
  caja(ACERO.oscuro, -17.5, 1.5, 35, 34, [1, 1, 4, 4]);
  for (const s of [-1, 1]) caja(AZUL, s * 15 - 2.5, 3, 5, 31, 1.5);
  for (const y of [10, 18, 26]) caja(ACERO.medio, -10.5, y, 21, 1.3, 0.6, false);
  // El brazo: dos vigas que se juntan en la polea, más allá de la cola.
  for (const s of [-1, 1]) forma(AMARILLO.vivo, () => {
    ctx.moveTo(s * 11.5, 4.5);
    ctx.lineTo(s * 6.5, 4.5);
    ctx.lineTo(s * 0.6, 41);
    ctx.lineTo(s * 4.4, 42.5);
  });
  caja(AMARILLO.medio, -7.5, 17, 15, 4, 1.5);
  caja(ACERO.medio, -8.5, 3.5, 17, 6, 2); // el torno, con su cable
  for (const x of [-5, -1.6, 1.8, 5.2]) caja(ACERO.oscuro, x - 0.5, 4, 1, 5, 0, false);
  circulo(ACERO.claro, 0, 42, 4.6);
  circulo(ACERO.oscuro, 0, 42, 1.7, false);
  // La barra de luces.
  caja(TINTA, -9.5, -GRUA.luz + 4.6, 19, 5.6, 2.6, false);
  for (const s of [-1, 1]) caja('#ff9a1f', s * 4.6 - 3.7, -GRUA.luz + 5.6, 7.4, 3.6, 1.7, false);
  ctx.restore();
}
