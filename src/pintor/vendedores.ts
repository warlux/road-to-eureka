// Quienes atienden las tiendas (etapa 2, E15). De frente, de cuerpo entero, con el origen entre los pies, como el mecánico y del mismo trazo.
// El de los items es moreno, muy flaco y muy largo, con gorra y el pelo ondulado: un desvelado de buen humor al que nada le corre prisa. La de los coches es rubia, lleva el pelo
// suelto y un vestido rojo, y mira más la cartera que a quien la lleva.
import { TINTA, type Ctx } from './casa.ts';

/** Lo que ocupan: `x` es la mitad de su ancho. */
export const VENDEDOR = { x: 46, alto: 166 } as const;
export const VENDEDORA = { x: 52, alto: 146 } as const;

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
  // Piernas de alambre, una más floja que la otra, y tenis.
  for (const s of [-1, 1]) {
    miembro('#4b5a70', 6.4, [s * 5.5, -58, s * (s > 0 ? 11 : 6), -33, s * 8, -10]);
    forma('#f7f4ec', () => ctx.roundRect(s * 9 - 9, -8, 18, 8, [5, 5, 2, 2]));
    linea('#d8402f', 2, () => {
      ctx.moveTo(s * 9 - 6, -3);
      ctx.lineTo(s * 9 + 6, -3);
    });
  }
  // Un brazo cuelga, con su taza; el otro saluda con dos dedos.
  miembro(piel, 5.4, [-12, -96, -24, -78, -20, -62]);
  // El pelo, por detrás: una melena ondulada hasta la mandíbula.
  forma(pelo, () => {
    ctx.moveTo(-12, -148);
    for (const [cx, cy, x, y] of [[-21, -145, -17.5, -138], [-24, -133, -18.5, -128], [-25, -122, -18, -117.5], [-20, -109, -12, -112.5], [-8, -109, -6, -115]] as const) ctx.quadraticCurveTo(cx, cy, x, y);
    ctx.lineTo(7, -115);
    for (const [cx, cy, x, y] of [[9, -109, 13, -112.5], [21, -109, 19, -117.5], [26, -122, 19.5, -128], [25, -133, 18.5, -138], [22, -145, 13, -148]] as const) ctx.quadraticCurveTo(cx, cy, x, y);
    ctx.closePath();
  }, 1.8);
  for (const s of [-1, 1]) linea('#5a3d2c', 1.4, () => {
    ctx.moveTo(s * 16, -141);
    ctx.bezierCurveTo(s * 20.5, -135, s * 14, -129, s * 18.5, -123);
    ctx.quadraticCurveTo(s * 20, -118, s * 14.5, -115.5);
  });
  // Cuello largo, con su nuez.
  forma(sombra, () => ctx.rect(-4, -112, 8.4, 17));
  linea('#70441f', 1.6, () => ctx.arc(0.6, -104.5, 2, -1.2, 1.4));
  // La camiseta le queda grande; el delantal, torcido.
  forma(camisa, () => {
    ctx.moveTo(-4.5, -98);
    ctx.quadraticCurveTo(-13, -97, -16.5, -90);
    ctx.lineTo(-18.5, -78);
    ctx.lineTo(-11.5, -76.5);
    ctx.quadraticCurveTo(-11, -64, -13, -51);
    ctx.lineTo(13, -51);
    ctx.quadraticCurveTo(10.5, -64, 11, -77);
    ctx.lineTo(18, -79);
    ctx.lineTo(16.5, -90);
    ctx.quadraticCurveTo(13, -97, 4.8, -98);
    ctx.quadraticCurveTo(0, -92.5, -4.5, -98);
    ctx.closePath();
  });
  forma(naranja, () => {
    ctx.moveTo(-7.6, -84);
    ctx.lineTo(7.4, -86);
    ctx.lineTo(11, -68);
    ctx.lineTo(12.6, -41);
    ctx.quadraticCurveTo(0, -37, -13.4, -41);
    ctx.lineTo(-10.4, -68);
    ctx.closePath();
  });
  linea(naranjaOscuro, 2.4, () => {
    ctx.moveTo(6.6, -86);
    ctx.lineTo(5.8, -96.5);
    ctx.moveTo(-7, -84);
    ctx.quadraticCurveTo(-14, -88, -10.6, -79); // este tirante se le cayó
  });
  forma(naranjaOscuro, () => ctx.roundRect(-7.4, -60, 15, 11, [1, 1, 5, 5]), 1.6);
  // El café, que es lo único que lo mantiene de pie.
  ctx.save();
  ctx.translate(-21, -57);
  ctx.rotate(-0.2);
  linea(TINTA, 4.6, () => ctx.ellipse(-7.6, -0.5, 4, 4.4, 0, 0, 2 * Math.PI));
  linea('#e9f1f4', 2, () => ctx.ellipse(-7.6, -0.5, 4, 4.4, 0, 0, 2 * Math.PI));
  forma('#e9f1f4', () => ctx.roundRect(-6, -7, 13, 14, [1, 1, 4, 4]), 1.8);
  oval('#4a2c17', 0.5, -7, 6.2, 2.2, 1.5);
  ctx.restore();
  oval(piel, -16.5, -58.5, 4, 4.6, 1.8);
  miembro(piel, 5.4, [12, -95, 29, -82, 30.5, -106]);
  // La mano, con los dos dedos en alto.
  for (const [x, y] of [[27, -128], [35.5, -127]] as const) for (const [ancho, color] of [[5.8, TINTA], [3, piel]] as const) linea(color, ancho, () => {
    ctx.moveTo(31, -113);
    ctx.lineTo(x, y);
  });
  oval(piel, 31, -111, 5, 5.4, 1.9);
  linea(sombra, 1.4, () => {
    ctx.moveTo(28.4, -110.5);
    ctx.quadraticCurveTo(31.5, -108.6, 34, -111);
  });
  // Cabeza larga y chupada, un poco ladeada.
  ctx.save();
  ctx.translate(0, -106);
  ctx.rotate(-0.07);
  ctx.translate(0, 106);
  for (const s of [-1, 1]) oval(sombra, s * 13, -130, 3.4, 5.2, 1.7);
  forma(piel, () => {
    ctx.moveTo(-12.4, -144);
    ctx.bezierCurveTo(-13.4, -127, -10.4, -122, -8.6, -114);
    ctx.quadraticCurveTo(-5, -104.6, 0.4, -104.4);
    ctx.quadraticCurveTo(5.8, -104.6, 9, -114);
    ctx.bezierCurveTo(10.6, -122, 13.4, -127, 12.4, -144);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    // Ojos entrecerrados, de recién levantado.
    linea(sombra, 1.3, () => {
      ctx.moveTo(s * 5.8 - 3.4, -123.6);
      ctx.quadraticCurveTo(s * 5.8, -122, s * 5.8 + 3.4, -123.6);
    });
    oval('#fff8ee', s * 5.8, -128.8, 4.3, 4, 0);
    oval('#3b2415', s * 5.8 + 0.4, -128, 2.2, 2.5, 0);
    oval('#ffffff', s * 5.8 + 1.2, -129, 0.75, 0.75, 0);
    const baja = s > 0 ? -129.6 : -130.2;
    forma('#96612f', () => {
      ctx.moveTo(s * 5.8 - 4.7, baja);
      ctx.bezierCurveTo(s * 5.8 - 4.4, -134.8, s * 5.8 + 4.4, -134.8, s * 5.8 + 4.7, baja);
      ctx.closePath();
    }, 0);
    linea(TINTA, 1.8, () => {
      ctx.moveTo(s * 5.8 - 4.8, baja + 0.3);
      ctx.quadraticCurveTo(s * 5.8, baja - 0.9, s * 5.8 + 4.8, baja + 0.3);
    });
    oval('#bd7a4c', s * 8, -119.4, 2.4, 1.4, 0);
    // Cejas altas y planas: le da igual.
    linea(pelo, 2.4, () => {
      const alza = s > 0 ? -2 : 0;
      ctx.moveTo(s * 2, -136.2 + alza);
      ctx.quadraticCurveTo(s * 6, -138.4 + alza, s * 10.4, -135.4 + alza);
    });
  }
  linea('#6d4220', 1.7, () => {
    ctx.moveTo(-0.6, -128);
    ctx.quadraticCurveTo(-4, -118.8, 1.4, -119);
  });
  // Sonrisa amplia y tranquila, un poco de lado.
  forma('#fffaf0', () => {
    ctx.moveTo(-6.4, -115);
    ctx.quadraticCurveTo(0.8, -112.8, 7.8, -116.4);
    ctx.quadraticCurveTo(5.6, -107.8, 0, -108.2);
    ctx.quadraticCurveTo(-4.8, -108.6, -6.4, -115);
    ctx.closePath();
  }, 1.6);
  linea(sombra, 1.3, () => {
    ctx.moveTo(8.6, -118.6);
    ctx.quadraticCurveTo(10, -116.6, 8.6, -114.8);
  });
  // La gorra, echada para atrás, y un mechón que se escapa.
  forma(naranja, () => {
    ctx.moveTo(-15.4, -141);
    ctx.bezierCurveTo(-19, -164, 16, -167, 15.4, -144);
    ctx.quadraticCurveTo(0, -149, -15.4, -141);
    ctx.closePath();
  });
  forma('#ffb35a', () => ctx.ellipse(-5, -155, 5.6, 2.4, -0.4, 0, 2 * Math.PI), 0);
  forma(naranjaOscuro, () => {
    ctx.moveTo(-15.6, -141);
    ctx.quadraticCurveTo(0, -150, 15.6, -144.4);
    ctx.quadraticCurveTo(25, -146, 25.4, -142);
    ctx.quadraticCurveTo(13, -137.6, 0, -142.4);
    ctx.quadraticCurveTo(-9, -142.6, -15.6, -141);
    ctx.closePath();
  });
  forma(pelo, () => {
    ctx.moveTo(-4, -143.6);
    ctx.bezierCurveTo(-4, -138.6, -10, -140.4, -10.4, -135.4);
    ctx.bezierCurveTo(-15.6, -136.6, -14.4, -141, -13, -142.6);
    ctx.closePath();
  }, 1.2);
  ctx.restore();
  ctx.restore();
}

export function pintarVendedora(ctx: Ctx): void {
  const { forma, oval, linea, miembro } = pinceles(ctx);
  const [piel, sombra, oro, oroOscuro, oroClaro] = ['#f7d0b2', '#dd9f7c', '#f6c945', '#c98f16', '#ffe694'];
  const [rojo, rojoOscuro, rojoClaro, labios] = ['#d81f2f', '#98101f', '#f25a5f', '#c4122f'];
  ctx.save();
  // La melena, suelta: cae por la espalda en ondas.
  forma('#e3ab2b', () => {
    ctx.moveTo(-18, -118);
    ctx.bezierCurveTo(-22, -110, -29, -103, -29.5, -94);
    ctx.bezierCurveTo(-30, -86, -25, -82, -28, -73);
    ctx.bezierCurveTo(-23, -67, -14, -69, -10, -76);
    ctx.lineTo(20, -76);
    ctx.lineTo(18, -118);
    ctx.closePath();
  });
  // Piernas y tacones.
  for (const s of [-1, 1]) {
    miembro(piel, 5.6, [s * 6, -30, s * 7, -18, s * 6, -8]);
    forma(rojoOscuro, () => {
      ctx.moveTo(s * 2, -8);
      ctx.lineTo(s * 10, -8);
      ctx.lineTo(s * 14.5, -1.6);
      ctx.lineTo(s * 13.5, 0);
      ctx.lineTo(s * 7, -1);
      ctx.lineTo(s * 4, 0);
      ctx.closePath();
    }, 1.8);
  }
  // La mano en la cadera.
  miembro(piel, 5.8, [14.5, -85, 33, -72, 18.5, -56]);
  miembro(piel, 5.8, [-14.5, -85, -35, -68, -35, -87]);
  // Hombros y escote.
  forma(piel, () => {
    ctx.moveTo(-4.6, -94);
    ctx.quadraticCurveTo(-15, -92, -17.4, -84);
    ctx.lineTo(-13, -70);
    ctx.lineTo(13, -70);
    ctx.lineTo(17.4, -84);
    ctx.quadraticCurveTo(15, -92, 4.6, -94);
    ctx.closePath();
  });
  linea(sombra, 1.5, () => {
    ctx.moveTo(0, -81.5);
    ctx.lineTo(0, -75);
  });
  // El vestido: escote de corazón, talle ceñido y vuelo desde la cadera.
  forma(rojo, () => {
    ctx.moveTo(-14.4, -90.5);
    ctx.bezierCurveTo(-12.6, -82.5, -4.4, -84.5, 0, -74.5);
    ctx.bezierCurveTo(4.4, -84.5, 12.6, -82.5, 14.4, -90.5);
    ctx.bezierCurveTo(20, -86, 22, -79, 20, -73.5);
    ctx.bezierCurveTo(18, -68, 13, -66.5, 11, -63);
    ctx.quadraticCurveTo(16.5, -56, 17.5, -48);
    ctx.quadraticCurveTo(17.5, -36, 21, -25);
    ctx.quadraticCurveTo(0, -18.5, -21, -25);
    ctx.quadraticCurveTo(-17.5, -36, -17.5, -48);
    ctx.quadraticCurveTo(-16.5, -56, -11, -63);
    ctx.bezierCurveTo(-13, -66.5, -18, -68, -20, -73.5);
    ctx.bezierCurveTo(-22, -79, -20, -86, -14.4, -90.5);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    linea(rojoOscuro, 1.7, () => {
      ctx.moveTo(s * 15.6, -69.6);
      ctx.quadraticCurveTo(s * 7, -65.4, s * 1.4, -72);
    });
    linea(rojoClaro, 1.9, () => {
      ctx.moveTo(s * 15.4, -80.6);
      ctx.quadraticCurveTo(s * 11.4, -81.4, s * 8.2, -79.2);
    });
  }
  for (const [x, a] of [[-7, -10], [3, 4], [10, 14]] as const) linea(rojoOscuro, 1.7, () => {
    ctx.moveTo(x, -50);
    ctx.quadraticCurveTo(x * 1.05, -38, a, -26);
  });
  forma(rojoOscuro, () => {
    ctx.moveTo(-11, -64.6);
    ctx.quadraticCurveTo(0, -61, 11, -64.6);
    ctx.lineTo(11.8, -60.4);
    ctx.quadraticCurveTo(0, -56.6, -11.8, -60.4);
    ctx.closePath();
  }, 1.6);
  // Cuello y una cadena fina, con su dije.
  forma(sombra, () => {
    ctx.moveTo(-4.4, -102);
    ctx.lineTo(4.4, -102);
    ctx.lineTo(5, -92.6);
    ctx.quadraticCurveTo(0, -90, -5, -92.6);
    ctx.closePath();
  }, 0);
  for (const s of [-1, 1]) linea(TINTA, 2, () => {
    ctx.moveTo(s * 4.6, -100);
    ctx.quadraticCurveTo(s * 4.4, -95, s * 7, -93.2);
  });
  linea('#d9a520', 1.5, () => {
    ctx.moveTo(-7, -92);
    ctx.quadraticCurveTo(0, -80.6, 7, -92);
  });
  oval('#ffd75e', 0, -84.6, 2, 2.4, 1.2);
  // La otra mano deja colgar una llave, con su aro.
  for (const [color, ancho] of [[TINTA, 3.8], ['#cfd6da', 1.6]] as const) linea(color, ancho, () => ctx.arc(-41.5, -94, 4.6, 0, 2 * Math.PI));
  forma('#ffcf3f', () => {
    ctx.moveTo(-45.5, -79);
    ctx.lineTo(-45.5, -63);
    ctx.lineTo(-42.5, -60);
    ctx.lineTo(-42.5, -79);
    ctx.closePath();
    ctx.rect(-48.6, -67.5, 3.4, 2.8);
    ctx.rect(-48.6, -72.5, 3.4, 2.8);
  }, 1.5);
  oval('#ffcf3f', -44, -83, 5.2, 5.6, 1.7);
  oval('#fff6ef', -44, -84.6, 1.7, 1.7, 1.2);
  oval(piel, -35, -92, 4.8, 5, 1.9);
  oval(piel, 17.6, -55, 4.4, 4.2, 1.9);
  // Cara fina, de pómulos altos y barbilla en punta.
  forma(piel, () => {
    ctx.moveTo(-14, -121);
    ctx.bezierCurveTo(-14.4, -108, -8, -99, 0, -96.6);
    ctx.bezierCurveTo(8, -99, 14.4, -108, 14, -121);
    ctx.bezierCurveTo(13, -134, -13, -134, -14, -121);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    // Ojos de zorro: rasgados, hacia arriba por fuera y medio cerrados.
    forma('#ffffff', () => {
      ctx.moveTo(s * 2.4, -112.2);
      ctx.quadraticCurveTo(s * 6, -118.4, s * 12, -117.8);
      ctx.quadraticCurveTo(s * 9.4, -111.4, s * 5.4, -111);
      ctx.quadraticCurveTo(s * 3.6, -111, s * 2.4, -112.2);
      ctx.closePath();
    }, 0);
    oval('#2f8f5b', s * 6.9 + 0.5, -114, 2.1, 2.5, 0);
    oval(TINTA, s * 6.9 + 0.5, -114, 1, 1.6, 0);
    oval('#ffffff', s * 6.9 + 1.2, -115, 0.65, 0.65, 0);
    linea('#d98a8f', 2.2, () => {
      ctx.moveTo(s * 5, -117.8);
      ctx.quadraticCurveTo(s * 8, -120, s * 12, -120);
    });
    forma(TINTA, () => {
      ctx.moveTo(s * 1.9, -111.7);
      ctx.quadraticCurveTo(s * 6, -118.9, s * 11.4, -118.2);
      ctx.lineTo(s * 15, -121.6);
      ctx.quadraticCurveTo(s * 13.4, -116.8, s * 11.2, -116.4);
      ctx.quadraticCurveTo(s * 6, -116.6, s * 1.9, -111.7);
      ctx.closePath();
    }, 0);
    linea(TINTA, 0.9, () => {
      ctx.moveTo(s * 11.6, -117);
      ctx.quadraticCurveTo(s * 9.4, -111, s * 5.2, -110.7);
    });
    // Cejas finas, una más alta.
    linea(oroOscuro, 1.8, () => {
      const alza = s > 0 ? -2.4 : 0;
      ctx.moveTo(s * 3.4, -122.2 + alza * 0.8);
      ctx.quadraticCurveTo(s * 7.8, -125.4 + alza, s * 12.4, -121 + alza);
    });
    oval('#f5b4a0', s * 9.2, -107, 2.5, 1.3, 0, -s * 0.4);
  }
  linea(sombra, 1.5, () => {
    ctx.moveTo(0.5, -111);
    ctx.quadraticCurveTo(1.9, -107.4, -0.5, -107);
  });
  // Sonrisa pícara: cerrada, y solo sube por un lado.
  forma(labios, () => {
    ctx.moveTo(-3.8, -102.8);
    ctx.quadraticCurveTo(-1.6, -104.5, 0.3, -103.7);
    ctx.quadraticCurveTo(2.2, -105, 6, -105);
    ctx.quadraticCurveTo(3.8, -99.9, 0.6, -100);
    ctx.quadraticCurveTo(-2.2, -100.2, -3.8, -102.8);
    ctx.closePath();
  }, 0);
  linea('#7c0a1c', 1, () => {
    ctx.moveTo(-4.4, -103.1);
    ctx.quadraticCurveTo(1.4, -101, 7, -105.8);
  });
  linea(sombra, 1.2, () => ctx.arc(6.6, -105.2, 2, -0.9, 0.7));
  oval(TINTA, -5.8, -100.6, 0.65, 0.65, 0);
  // El pelo cae sobre un lado de la frente y por delante de los hombros.
  forma(oro, () => {
    ctx.moveTo(-4.6, -132);
    ctx.bezierCurveTo(-8, -126, -14, -124, -13.8, -111);
    ctx.bezierCurveTo(-13, -99, -13.4, -93, -19, -83);
    ctx.bezierCurveTo(-25, -81.6, -29, -87, -26, -95);
    ctx.bezierCurveTo(-22, -104, -25, -110, -23, -119);
    ctx.bezierCurveTo(-22, -135, -13, -143.4, 1, -143.4);
    ctx.bezierCurveTo(17, -143.4, 24, -133, 24, -119);
    ctx.bezierCurveTo(24, -109, 31, -103, 31.5, -93);
    ctx.bezierCurveTo(32, -84, 26, -79, 29, -69);
    ctx.bezierCurveTo(23.6, -68.4, 20.6, -76, 19.6, -84);
    ctx.bezierCurveTo(18.6, -92, 13.6, -98, 14, -107);
    ctx.bezierCurveTo(15.4, -119, 12, -128, -4.6, -132);
    ctx.closePath();
  });
  linea(oroClaro, 2.4, () => {
    ctx.moveTo(-10.6, -130);
    ctx.quadraticCurveTo(-4, -138.6, 6, -137.4);
  });
  linea(oroOscuro, 1.5, () => {
    ctx.moveTo(4, -131.4);
    ctx.bezierCurveTo(15, -128, 18.6, -118, 16.6, -108);
  });
  for (const [x, hacia, baja] of [[-18.6, -20, -89], [21, 27, -78]] as const) linea(oroOscuro, 1.6, () => {
    ctx.moveTo(x, -113);
    ctx.bezierCurveTo(x, -102, hacia * 1.14, -96, hacia * 0.86, baja);
  });
  ctx.restore();
}
