// Los coches de perfil, para verlos grandes en la tienda y en el taller (etapa 2, 3.3). Miran a la derecha y se apoyan en el origen, que queda
// en medio de su largo. En px propios: cada pantalla los amplía.
import { disco, TINTA, type Ctx } from './casa.ts';

/** Lo que ocupan: `x` a cada lado del centro, `alto` hacia arriba y `bajo` hacia abajo, para la sombra. */
export const PERFIL = { x: 112, alto: 103, bajo: 12 } as const;

const CRISTAL = '#a5dcf4';
const CROMO = '#d5dde1';

function pinceles(ctx: Ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const forma = (color: string, trazar: () => void, borde = 2.6): void => {
    ctx.beginPath();
    trazar();
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (!borde) return;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = borde;
    ctx.stroke();
  };
  const poligono = (color: string, puntos: readonly (readonly [number, number])[], borde = 2.6): void => forma(color, () => puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))), borde);
  const caja = (color: string, x: number, y: number, w: number, h: number, r: number | number[] = 0, borde = 2.6): void => forma(color, () => ctx.roundRect(x, y, w, h, r), borde);
  const linea = (color: string, ancho: number, puntos: readonly number[]): void => {
    ctx.beginPath();
    for (let i = 0; i < puntos.length; i += 2) ctx.lineTo(puntos[i]!, puntos[i + 1]!);
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.stroke();
  };
  const sombra = (ancho: number): void => {
    ctx.fillStyle = 'rgba(40, 25, 5, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, ancho, 7, 0, 0, 2 * Math.PI);
    ctx.fill();
  };
  const rueda = (x: number, r: number, llanta: string = CROMO, radios = 5): void => {
    disco(ctx, x, -r, r, TINTA);
    disco(ctx, x, -r, r - 2.2, '#2c2c2e');
    disco(ctx, x, -r, r * 0.58, TINTA);
    disco(ctx, x, -r, r * 0.58 - 1.6, llanta);
    for (let i = 0; i < radios; i++) {
      const a = (2 * Math.PI * i) / radios - Math.PI / 2;
      linea(TINTA, 1.8, [x, -r, x + Math.cos(a) * r * 0.45, -r + Math.sin(a) * r * 0.45]);
    }
    disco(ctx, x, -r, 2.6, TINTA);
  };
  return { forma, poligono, caja, linea, sombra, rueda };
}

function inicial(ctx: Ctx): void {
  const { forma, poligono, caja, linea, sombra, rueda } = pinceles(ctx);
  const [rojo, oscuro, luz] = ['#e02027', '#9c0f18', '#ff7a6e'];
  sombra(86);
  // La maleta, atada detrás.
  caja('#8f5c30', -88, -44, 20, 26, 3);
  for (const y of [-38, -28]) linea('#e0b45a', 2.4, [-87, y, -69, y]);
  caja(oscuro, -66, -24, 130, 8, 3);
  // Cabina alta, capó largo y radiador recto.
  forma(rojo, () => {
    ctx.moveTo(-64, -20);
    ctx.lineTo(-66, -46);
    ctx.quadraticCurveTo(-66, -52, -58, -52);
    ctx.lineTo(8, -52);
    ctx.lineTo(62, -47);
    ctx.lineTo(62, -20);
  });
  poligono(CRISTAL, [[-52, -54], [-46, -78], [2, -78], [8, -54]]);
  caja(oscuro, -56, -85, 66, 9, 4);
  linea(TINTA, 2.6, [-22, -77, -22, -53]);
  linea(luz, 3, [-56, -46, 6, -46]);
  for (const x of [22, 29, 36, 43]) linea(oscuro, 2.6, [x, -42, x, -29]);
  caja(CROMO, 61, -50, 7, 28, 2);
  disco(ctx, 66, -42, 8, TINTA);
  disco(ctx, 66, -42, 5.8, '#fff0b8');
  linea(TINTA, 2, [-30, -40, -22, -40]);
  rueda(-46, 19, '#e9e4d6', 8);
  rueda(50, 19, '#e9e4d6', 8);
  // Los guardabarros, por encima de las ruedas.
  for (const x of [-46, 50]) forma(oscuro, () => {
    ctx.arc(x, -19, 25, Math.PI * 1.04, Math.PI * 1.9);
    ctx.arc(x, -19, 19.5, Math.PI * 1.9, Math.PI * 1.04, true);
  });
}

function utilitario(ctx: Ctx): void {
  const { forma, poligono, caja, linea, sombra, rueda } = pinceles(ctx);
  sombra(74);
  forma('#2b9ad6', () => {
    ctx.moveTo(-64, -14);
    ctx.quadraticCurveTo(-70, -30, -64, -48);
    ctx.quadraticCurveTo(-54, -78, -26, -79);
    ctx.lineTo(4, -79);
    ctx.quadraticCurveTo(22, -78, 36, -52);
    ctx.quadraticCurveTo(62, -50, 68, -34);
    ctx.quadraticCurveTo(70, -22, 66, -14);
  });
  poligono(CRISTAL, [[-50, -50], [-41, -69], [-15, -71], [-15, -50]]);
  poligono(CRISTAL, [[-9, -50], [-9, -71], [4, -71], [14, -66], [25, -50]]);
  linea('#8ed4f7', 3.4, [-58, -42, 30, -42]);
  linea(TINTA, 1.8, [-12, -48, -12, -20, 20, -20, 28, -46]);
  linea(TINTA, 2.6, [-5, -36, 3, -36]);
  forma('#fff0b8', () => ctx.ellipse(59, -37, 6, 7, -0.3, 0, 2 * Math.PI), 2.2);
  caja('#d8342b', -68, -42, 6, 11, 2, 2);
  caja('#e9eef0', -70, -20, 140, 7, 3, 2.2);
  caja('#1d6f9e', 24, -56, 9, 7, 3, 2);
  rueda(-40, 16);
  rueda(42, 16);
}

function familiar(ctx: Ctx): void {
  const { forma, poligono, caja, linea, sombra, rueda } = pinceles(ctx);
  sombra(98);
  // El equipaje, en la baca.
  caja('#c2452f', -62, -92, 32, 17, 3);
  caja('#3f7d5a', -27, -89, 24, 14, 3);
  caja('#7a5230', -1, -87, 18, 12, 2);
  linea('#e0b45a', 2.4, [-52, -91, -52, -76]);
  linea('#e0b45a', 2.4, [-40, -91, -40, -76]);
  linea('#8d969c', 3.4, [-68, -74, 22, -74]);
  forma('#f5ead0', () => {
    ctx.moveTo(-92, -15);
    ctx.lineTo(-92, -46);
    ctx.lineTo(-78, -70);
    ctx.lineTo(24, -70);
    ctx.lineTo(46, -46);
    ctx.lineTo(84, -41);
    ctx.quadraticCurveTo(92, -38, 92, -26);
    ctx.lineTo(92, -15);
  });
  for (const p of [[[-82, -46], [-73, -64], [-50, -64], [-50, -46]], [[-45, -46], [-45, -64], [-14, -64], [-14, -46]], [[-9, -46], [-9, -64], [20, -64], [36, -46]]] as const) poligono(CRISTAL, p);
  // Costados de madera.
  poligono('#b57a43', [[-90, -38], [44, -38], [44, -21], [-90, -21]], 2.2);
  for (const y of [-33, -27]) linea('#8a5a2c', 1.6, [-86, y, 40, y]);
  for (const x of [-48, -11]) linea(TINTA, 1.8, [x, -45, x, -18]);
  for (const x of [-20, 17]) linea(TINTA, 2.6, [x, -42, x + 8, -42]);
  disco(ctx, 84, -32, 6.4, TINTA);
  disco(ctx, 84, -32, 4.4, '#fff0b8');
  caja('#d8342b', -94, -44, 5, 12, 2, 2);
  caja(CROMO, -97, -20, 194, 7, 3, 2.2);
  rueda(-58, 17, '#f5ead0');
  rueda(60, 17, '#f5ead0');
}

function todoterreno(ctx: Ctx): void {
  const { forma, poligono, caja, linea, sombra, rueda } = pinceles(ctx);
  sombra(98);
  caja('#3f4447', -86, -38, 176, 10, 3);
  // Rueda de repuesto, detrás.
  caja('#2c2c2e', -97, -74, 12, 34, 5);
  forma('#e3a21a', () => {
    ctx.moveTo(-84, -34);
    ctx.lineTo(-84, -84);
    ctx.quadraticCurveTo(-84, -90, -78, -90);
    ctx.lineTo(14, -90);
    ctx.lineTo(30, -62);
    ctx.lineTo(80, -60);
    ctx.quadraticCurveTo(86, -59, 86, -52);
    ctx.lineTo(86, -34);
  });
  for (const p of [[[-76, -64], [-76, -82], [-44, -82], [-44, -64]], [[-38, -64], [-38, -82], [-10, -82], [-10, -64]], [[-4, -64], [-4, -82], [9, -82], [20, -64]]] as const) poligono(CRISTAL, p);
  linea('#ffd778', 3.4, [-78, -57, 26, -57]);
  for (const x of [-41, -7]) linea(TINTA, 1.8, [x, -62, x, -38]);
  for (const x of [-34, 0]) linea(TINTA, 3, [x, -50, x + 9, -50]);
  for (const x of [40, 48, 56]) linea('#9a6906', 3, [x, -52, x, -43]);
  // Los faros del techo y la defensa.
  for (const x of [-18, -4, 10]) {
    disco(ctx, x, -95, 5.6, TINTA);
    disco(ctx, x, -95, 3.8, '#fff0b8');
  }
  disco(ctx, 82, -49, 6.6, TINTA);
  disco(ctx, 82, -49, 4.6, '#fff0b8');
  poligono('#3f4447', [[86, -58], [98, -50], [98, -28], [86, -28]]);
  rueda(-60, 21, '#c9a14a', 6);
  rueda(-12, 21, '#c9a14a', 6);
  rueda(60, 21, '#c9a14a', 6);
}

function llamas(ctx: Ctx): void {
  const { forma, caja, linea, sombra, rueda } = pinceles(ctx);
  sombra(100);
  // El fuego del escape.
  for (const [color, e] of [['#ff5a1a', 1], ['#ffc933', 0.6]] as const) forma(color, () => {
    ctx.moveTo(-88, -24);
    ctx.quadraticCurveTo(-88 - 14 * e, -26, -88 - 22 * e, -18 - 8 * e);
    ctx.quadraticCurveTo(-88 - 12 * e, -16, -88 - 16 * e, -10);
    ctx.quadraticCurveTo(-88 - 6 * e, -12, -88, -14);
  }, 0);
  // Alerón.
  linea(TINTA, 5, [-74, -42, -78, -56]);
  forma('#ff4a1a', () => ctx.roundRect(-96, -62, 32, 7, 3));
  forma('#26252c', () => {
    ctx.moveTo(-90, -14);
    ctx.quadraticCurveTo(-95, -36, -82, -43);
    ctx.quadraticCurveTo(-58, -46, -42, -50);
    ctx.quadraticCurveTo(-20, -65, 4, -64);
    ctx.quadraticCurveTo(22, -62, 40, -45);
    ctx.quadraticCurveTo(82, -42, 97, -24);
    ctx.quadraticCurveTo(100, -16, 92, -14);
  });
  // Las llamas nacen en el morro y se afilan hacia atrás.
  for (const [color, e] of [['#ff4a1a', 1], ['#ffc933', 0.58]] as const) forma(color, () => {
    ctx.moveTo(94, -19);
    ctx.quadraticCurveTo(80, -24 - 15 * e, 44, -25 - 15 * e);
    ctx.quadraticCurveTo(30, -24 - 13 * e, 84 - 112 * e, -27 - 14 * e);
    ctx.quadraticCurveTo(84 - 88 * e, -24 - 7 * e, 84 - 78 * e, -25 - 4 * e);
    ctx.quadraticCurveTo(84 - 116 * e, -25 - 3 * e, 84 - 146 * e, -28 - 4 * e);
    ctx.quadraticCurveTo(84 - 108 * e, -20, 84 - 88 * e, -19);
    ctx.quadraticCurveTo(84 - 96 * e, -17, 84 - 106 * e, -16);
    ctx.lineTo(90, -16);
  }, 0);
  forma(CRISTAL, () => {
    ctx.moveTo(-28, -47);
    ctx.quadraticCurveTo(-14, -59, 3, -59);
    ctx.quadraticCurveTo(17, -57, 29, -46);
  }, 2.4);
  linea(TINTA, 2.4, [1, -59, -2, -47]);
  forma('#fff0b8', () => {
    ctx.moveTo(74, -36);
    ctx.quadraticCurveTo(88, -33, 93, -26);
    ctx.lineTo(80, -28);
  }, 2);
  caja('#ff3b30', -94, -36, 8, 6, 2, 2);
  linea('#ffffff66', 2.4, [-76, -39, -46, -45]);
  rueda(-58, 18, '#ffc933', 5);
  rueda(58, 18, '#ffc933', 5);
}

/** Uno que aún no se vende: el mismo bulto para todos, tapado con una lona. `color`: el de la lona. */
function tapado(ctx: Ctx, color: string, pliegue: string): void {
  const { forma, linea, sombra } = pinceles(ctx);
  sombra(92);
  forma(color, () => {
    ctx.moveTo(-88, -2);
    ctx.quadraticCurveTo(-90, -34, -74, -42);
    ctx.quadraticCurveTo(-46, -47, -38, -60);
    ctx.quadraticCurveTo(-20, -72, 6, -69);
    ctx.quadraticCurveTo(24, -66, 38, -47);
    ctx.quadraticCurveTo(80, -43, 88, -24);
    ctx.quadraticCurveTo(92, -12, 90, -2);
    for (let i = 0; i < 9; i++) ctx.quadraticCurveTo(80 - i * 20, i % 2 ? 1 : -8, 70 - i * 19.8, -2);
  });
  for (const p of [[-70, -36, -76, -8], [-36, -56, -46, -10], [-6, -66, -8, -12], [26, -58, 34, -10], [62, -38, 70, -8]]) linea(pliegue, 2.4, p);
}

/** Lona roja, atada: está a la venta, pero falta su pieza. */
export function pintarConLona(ctx: Ctx): void {
  const { linea } = pinceles(ctx);
  // Más grande que una sombra: al quitarla, no puede asomar nada del coche.
  ctx.scale(1.14, 1.08);
  tapado(ctx, '#c9382c', '#94241b');
  linea(TINTA, 6.4, [-64, -40, -58, -4]);
  linea('#f0d79a', 3, [-64, -40, -58, -4]);
  linea(TINTA, 6.4, [52, -42, 60, -4]);
  linea('#f0d79a', 3, [52, -42, 60, -4]);
}

/** Una sombra: todavía no ha llegado. */
export const pintarPorVenir = (ctx: Ctx): void => tapado(ctx, '#8d836c', '#766d58');

const PERFILES: Readonly<Record<string, (ctx: Ctx) => void>> = { inicial, utilitario, familiar, todoterreno, llamas };

export function pintarPerfil(ctx: Ctx, id: string): void {
  ctx.save();
  (PERFILES[id] ?? inicial)(ctx);
  ctx.restore();
}
