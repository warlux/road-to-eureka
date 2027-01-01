// Quienes atienden las tiendas (etapa 2, E15). De frente, de cuerpo entero, con el origen entre los pies, como el mecánico y del mismo trazo.
// El de los items es flaco, moreno y con gorra: diligente, y siempre preocupado. La de los coches es rubia y elegante, y mira más la cartera
// que a quien la lleva.
import { TINTA, type Ctx } from './casa.ts';

/** Lo que ocupan: `x` es la mitad de su ancho. */
export const VENDEDOR = { x: 46, alto: 140 } as const;
export const VENDEDORA = { x: 48, alto: 140 } as const;

type Trazo = () => void;

function pinceles(ctx: Ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const forma = (color: string, trazar: Trazo, borde = 2.2): void => {
    ctx.beginPath();
    trazar();
    ctx.fillStyle = color;
    ctx.fill();
    if (!borde) return;
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = borde;
    ctx.stroke();
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number, borde = 2.2, giro = 0): void => forma(color, () => ctx.ellipse(x, y, rx, ry, giro, 0, 2 * Math.PI), borde);
  const linea = (color: string, ancho: number, trazar: Trazo): void => {
    ctx.beginPath();
    trazar();
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.stroke();
  };
  /** Un brazo o una pierna: una línea gruesa con su contorno. */
  const miembro = (color: string, ancho: number, puntos: readonly number[]): void => {
    for (const [a, c] of [[ancho + 4.4, TINTA], [ancho, color]] as const) linea(c, a, () => {
      ctx.moveTo(puntos[0]!, puntos[1]!);
      ctx.quadraticCurveTo(puntos[2]!, puntos[3]!, puntos[4]!, puntos[5]!);
    });
  };
  return { forma, oval, linea, miembro };
}

export function pintarVendedor(ctx: Ctx): void {
  const { forma, oval, linea, miembro } = pinceles(ctx);
  const [piel, sombra, pelo] = ['#a8703f', '#8a5930', '#2b1d16'];
  const [naranja, naranjaOscuro, camisa] = ['#ee8a1f', '#c46b0d', '#f4efe2'];
  ctx.save();
  // Piernas largas y flacas, y tenis.
  for (const s of [-1, 1]) {
    miembro('#4b5a70', 8, [s * 7, -44, s * 8, -26, s * 8, -10]);
    forma('#f7f4ec', () => ctx.roundRect(s * 9 - 9, -8, 18, 8, [5, 5, 2, 2]));
    linea('#d8402f', 2, () => {
      ctx.moveTo(s * 9 - 6, -3);
      ctx.lineTo(s * 9 + 6, -3);
    });
  }
  // El brazo que se lleva la mano al pecho va delante; el otro sujeta la libreta.
  miembro(camisa, 8, [-13, -80, -26, -66, -19, -54]);
  // Cuerpo estrecho, con su delantal.
  forma(camisa, () => {
    ctx.moveTo(-14, -42);
    ctx.lineTo(-16, -78);
    ctx.quadraticCurveTo(-13, -89, 0, -89);
    ctx.quadraticCurveTo(13, -89, 16, -78);
    ctx.lineTo(14, -42);
    ctx.closePath();
  });
  forma(naranja, () => {
    ctx.moveTo(-9, -80);
    ctx.lineTo(9, -80);
    ctx.lineTo(13.5, -62);
    ctx.lineTo(15, -32);
    ctx.quadraticCurveTo(0, -27, -15, -32);
    ctx.lineTo(-13.5, -62);
    ctx.closePath();
  });
  for (const s of [-1, 1]) linea(naranjaOscuro, 2.6, () => {
    ctx.moveTo(s * 8, -80);
    ctx.lineTo(s * 7, -88);
  });
  forma(naranjaOscuro, () => ctx.roundRect(-8.5, -53, 17, 12, [1, 1, 5, 5]), 1.6);
  // La libreta, con todo apuntado.
  ctx.save();
  ctx.translate(-20, -52);
  ctx.rotate(-0.16);
  forma('#fffaf0', () => ctx.roundRect(-10, -10, 20, 24, 2), 1.8);
  forma('#8a5c33', () => ctx.roundRect(-10, -12, 20, 5, 2), 1.6);
  for (const y of [-2, 3, 8]) linea('#b9a882', 1.5, () => {
    ctx.moveTo(-6, y);
    ctx.lineTo(y === 8 ? 1 : 6, y);
  });
  ctx.restore();
  oval(piel, -19, -46, 5.4, 4.8, 2);
  // Cuello largo.
  forma(sombra, () => ctx.rect(-5.5, -97, 11, 13));
  // La mano en la mejilla: ay.
  miembro(camisa, 8, [13, -80, 30, -78, 24, -98]);
  // Cabeza alargada, con orejas.
  for (const s of [-1, 1]) oval(sombra, s * 16.5, -108, 4.2, 5.8, 1.8);
  forma(pelo, () => ctx.roundRect(-17, -124, 34, 16, 6));
  forma(piel, () => {
    ctx.moveTo(-15.5, -118);
    ctx.bezierCurveTo(-17, -99, -9, -90, 0, -90);
    ctx.bezierCurveTo(9, -90, 17, -99, 15.5, -118);
    ctx.closePath();
  });
  // Ojos grandes, y las cejas hacia arriba por el medio: todo le preocupa.
  for (const s of [-1, 1]) {
    oval('#ffffff', s * 6.6, -107, 4.3, 4.9, 1.5);
    oval(TINTA, s * 6, -106.3, 2, 2.5, 0);
    oval('#ffffff', s * 6 + 0.8, -107.4, 0.8, 0.8, 0);
    linea(pelo, 2.6, () => {
      ctx.moveTo(s * 2.6, -115.6);
      ctx.quadraticCurveTo(s * 7, -115.2, s * 11.4, -112.2);
    });
  }
  forma(sombra, () => {
    ctx.moveTo(-1, -105);
    ctx.quadraticCurveTo(-4.4, -99.6, 0.6, -99.4);
  }, 0);
  linea(TINTA, 1.5, () => {
    ctx.moveTo(-1, -104.5);
    ctx.quadraticCurveTo(-4.2, -99.8, 0.8, -99.6);
  });
  // Media sonrisa, con dudas.
  linea(TINTA, 1.9, () => {
    ctx.moveTo(-4.4, -95.2);
    ctx.quadraticCurveTo(-1.6, -96.8, 0.6, -95.2);
    ctx.quadraticCurveTo(2.8, -93.8, 5, -95.4);
  });
  // Gorra naranja, con la visera un poco levantada.
  forma(naranja, () => {
    ctx.moveTo(-18, -117);
    ctx.bezierCurveTo(-20, -137, 20, -137, 18, -117);
    ctx.closePath();
  });
  forma('#ffb35a', () => ctx.ellipse(-6, -128, 6.5, 2.6, -0.3, 0, 2 * Math.PI), 0);
  forma(naranjaOscuro, () => {
    ctx.moveTo(-19, -117);
    ctx.quadraticCurveTo(0, -125, 19, -117);
    ctx.quadraticCurveTo(25, -114, 22, -111.6);
    ctx.quadraticCurveTo(0, -118.4, -20, -113.4);
    ctx.closePath();
  });
  oval(naranjaOscuro, 0, -132.6, 2.6, 1.6, 1.4);
  oval(piel, 20.5, -100, 5.6, 6.2, 2, 0.3);
  for (const y of [-102.6, -99.6]) linea(sombra, 1.3, () => {
    ctx.moveTo(15.8, y);
    ctx.lineTo(20.4, y + 0.8);
  });
  ctx.restore();
}

export function pintarVendedora(ctx: Ctx): void {
  const { forma, oval, linea, miembro } = pinceles(ctx);
  const [piel, sombra, oro, oroOscuro, oroClaro] = ['#f7d0b2', '#e2a986', '#f6c945', '#d09a1e', '#ffe694'];
  const [magenta, magentaOscuro, labios] = ['#b53a98', '#86246f', '#cf2440'];
  ctx.save();
  // La melena, por detrás, en ondas hasta los hombros.
  forma(oro, () => {
    ctx.moveTo(-15, -126);
    ctx.bezierCurveTo(-31, -116, -22, -104, -28, -95);
    ctx.bezierCurveTo(-33, -86, -24, -77, -15, -79);
    ctx.lineTo(15, -79);
    ctx.bezierCurveTo(25, -76, 34, -86, 28, -95);
    ctx.bezierCurveTo(22, -104, 32, -115, 16, -126);
    ctx.closePath();
  });
  // Pantalón ancho y zapatos de punta.
  for (const s of [-1, 1]) {
    forma(magentaOscuro, () => {
      ctx.moveTo(s * 7 - 3.5, -4);
      ctx.lineTo(s * 7 + 3.5, -8);
      ctx.lineTo(s * 17, -1);
      ctx.lineTo(s * 5, 0);
      ctx.closePath();
    }, 1.8);
    forma('#3b2f4a', () => {
      ctx.moveTo(s * 1, -46);
      ctx.lineTo(s * 15, -46);
      ctx.lineTo(s * 15.5, -5);
      ctx.lineTo(s * 3, -5);
      ctx.closePath();
    });
  }
  // La mano en la cadera.
  miembro(magenta, 8.5, [14, -78, 33, -66, 17, -51]);
  // Saco entallado, cerrado con un botón, y la blusa.
  forma(magenta, () => {
    ctx.moveTo(-17, -78);
    ctx.quadraticCurveTo(-12, -87, 0, -87);
    ctx.quadraticCurveTo(12, -87, 17, -78);
    ctx.quadraticCurveTo(13, -66, 11.5, -58);
    ctx.quadraticCurveTo(15, -48, 18.5, -38);
    ctx.quadraticCurveTo(0, -33, -18.5, -38);
    ctx.quadraticCurveTo(-15, -48, -11.5, -58);
    ctx.quadraticCurveTo(-13, -66, -17, -78);
    ctx.closePath();
  });
  forma('#fff6ef', () => {
    ctx.moveTo(-6.5, -87);
    ctx.lineTo(6.5, -87);
    ctx.lineTo(0, -66);
    ctx.closePath();
  }, 1.6);
  for (const s of [-1, 1]) forma(magentaOscuro, () => {
    ctx.moveTo(s * 6, -87.5);
    ctx.lineTo(s * 12.5, -81);
    ctx.lineTo(s * 8.4, -77.6);
    ctx.lineTo(s * 0.6, -63);
    ctx.closePath();
  }, 1.6);
  oval('#ffd75e', 0, -58.5, 2, 2, 1.3);
  linea(magentaOscuro, 1.6, () => {
    ctx.moveTo(0, -55);
    ctx.lineTo(0, -37);
  });
  // Cuello, con sus perlas.
  forma(sombra, () => ctx.rect(-4.8, -94, 9.6, 9), 1.8);
  for (let i = -3; i <= 3; i++) oval('#fffdf7', i * 2.4, -84.6 + 0.34 * (9 - i * i) * 0.6, 1.7, 1.7, 1);
  miembro(magenta, 8.5, [-14, -78, -32, -62, -31, -82]);
  // La otra mano deja colgar una llave, con su aro.
  for (const [color, ancho] of [[TINTA, 3.8], ['#cfd6da', 1.6]] as const) linea(color, ancho, () => ctx.arc(-37.5, -89, 4.6, 0, 2 * Math.PI));
  forma('#ffcf3f', () => {
    ctx.moveTo(-41.5, -74);
    ctx.lineTo(-41.5, -58);
    ctx.lineTo(-38.5, -55);
    ctx.lineTo(-38.5, -74);
    ctx.closePath();
    ctx.rect(-44.6, -62.5, 3.4, 2.8);
    ctx.rect(-44.6, -67.5, 3.4, 2.8);
  }, 1.5);
  oval('#ffcf3f', -40, -78, 5.2, 5.6, 1.7);
  oval('#fff6ef', -40, -79.6, 1.7, 1.7, 1.2);
  oval(piel, -31, -88, 5.2, 5.4, 2);
  oval(piel, 16.5, -50, 4.8, 4.4, 2);
  // Cara, pendientes y maquillaje.
  forma(piel, () => {
    ctx.moveTo(-14.5, -114);
    ctx.bezierCurveTo(-15, -98, -7, -91, 0, -90.5);
    ctx.bezierCurveTo(7, -91, 15, -98, 14.5, -114);
    ctx.bezierCurveTo(13, -126, -13, -126, -14.5, -114);
    ctx.closePath();
  });
  for (const s of [-1, 1]) oval('#ffd75e', s * 15.4, -99, 2, 2.6, 1.2);
  for (const s of [-1, 1]) {
    // Mirada tranquila, con las pestañas largas; la ceja de un lado, más alta.
    oval('#ffffff', s * 6.4, -107.4, 4, 3.3, 0);
    oval('#2f7f8a', s * 6.2 + 0.6, -107.1, 2.3, 2.6, 0);
    oval(TINTA, s * 6.2 + 0.6, -107.1, 1.2, 1.5, 0);
    oval('#ffffff', s * 6.2 + 1.3, -108, 0.7, 0.7, 0);
    linea(TINTA, 2, () => {
      ctx.moveTo(s * 2.4, -110);
      ctx.quadraticCurveTo(s * 6.6, -113.2, s * 11, -108.6);
      ctx.lineTo(s * 13, -111);
    });
    linea(oroOscuro, 1.9, () => {
      const alza = s > 0 ? -2.2 : 0;
      ctx.moveTo(s * 2.8, -116 + alza);
      ctx.quadraticCurveTo(s * 7.4, -118.6 + alza, s * 12, -114 + alza);
    });
    oval('#f3a594', s * 9.6, -101.6, 2.8, 1.7, 0);
  }
  linea(sombra, 1.5, () => {
    ctx.moveTo(0.4, -105);
    ctx.quadraticCurveTo(2, -101.4, -0.4, -101.2);
  });
  // Sonrisa de lado.
  forma(labios, () => {
    ctx.moveTo(-5, -97.8);
    ctx.quadraticCurveTo(-1.8, -98.4, 0, -97.2);
    ctx.quadraticCurveTo(2, -98.4, 6, -99.2);
    ctx.quadraticCurveTo(2, -92.6, -5, -97.8);
    ctx.closePath();
  }, 0);
  oval(TINTA, 6.6, -95.2, 0.7, 0.7, 0);
  // El peinado: raya a un lado y una onda que le cae sobre la frente.
  forma(oro, () => {
    ctx.moveTo(-15.5, -104);
    ctx.bezierCurveTo(-22, -122, -14, -136, 3, -136);
    ctx.bezierCurveTo(20, -136, 23, -119, 15.5, -103);
    ctx.bezierCurveTo(16, -113, 13, -120, 6, -123.4);
    ctx.bezierCurveTo(-1, -116.6, -13, -118, -15.5, -104);
    ctx.closePath();
  });
  linea(oroClaro, 2.4, () => {
    ctx.moveTo(-9, -124);
    ctx.quadraticCurveTo(-3, -132, 6, -131);
  });
  for (const s of [-1, 1]) linea(oroOscuro, 1.6, () => {
    ctx.moveTo(s * 20, -109);
    ctx.bezierCurveTo(s * 19, -101, s * 26, -96, s * 22, -87);
  });
  ctx.restore();
}
