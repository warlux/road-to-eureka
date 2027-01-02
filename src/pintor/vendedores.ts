// Quienes atienden las tiendas (etapa 2, E15). De frente, de cuerpo entero, con el origen entre los pies, como el mecánico y del mismo trazo.
// El de los items es moreno, muy flaco y muy largo, con gorra y el pelo ondulado: un desvelado de buen humor al que nada le corre prisa. La de los coches es rubia y
// coqueta, con el pelo suelto y un vestido rojo ceñido al talle, y mira más la cartera que a quien la lleva.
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
  const miembro = (color: string, ancho: number, puntos: readonly number[], borde = 4.4): void => {
    for (const [a, c] of [[ancho + borde, TINTA], [ancho, color]] as const) linea(c, a, () => {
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
  const [piel, sombra, oro, oroOscuro, oroClaro] = ['#fbd8bf', '#e9ab8c', '#f9d056', '#d39b20', '#fff0b5'];
  const [rojo, rojoOscuro, rojoClaro, labios] = ['#dc2436', '#9e1224', '#f4666c', '#e03a58'];
  ctx.save();
  // La melena, suelta, por detrás del cuello.
  forma('#e2aa30', () => {
    ctx.moveTo(-16, -124);
    ctx.bezierCurveTo(-23, -112, -22, -100, -22, -94);
    ctx.bezierCurveTo(-22, -87, -17, -85, -13, -88);
    ctx.lineTo(13, -88);
    ctx.bezierCurveTo(18, -85, 23, -87, 22, -94);
    ctx.bezierCurveTo(22, -100, 23, -112, 16, -124);
    ctx.closePath();
  });
  // Piernas finas y tacones.
  for (const s of [-1, 1]) {
    miembro(piel, 4.6, [s * 5, -30, s * 6.2, -18, s * 5, -8]);
    forma(rojoOscuro, () => {
      ctx.moveTo(s * 1.8, -8);
      ctx.lineTo(s * 8.4, -8);
      ctx.lineTo(s * 12.6, -1.6);
      ctx.lineTo(s * 11.8, 0);
      ctx.lineTo(s * 6, -1);
      ctx.lineTo(s * 3.4, 0);
      ctx.closePath();
    }, 1.7);
  }
  // Una mano en la cadera, con el codo hacia fuera: entre el brazo y el talle queda aire.
  miembro(piel, 4.6, [12.5, -86, 36, -73, 16.5, -53]);
  miembro(piel, 4.6, [-12.5, -86, -34, -71, -33.5, -90]);
  forma(piel, () => {
    ctx.moveTo(-4, -95);
    ctx.quadraticCurveTo(-12.6, -93.6, -14.6, -87);
    ctx.lineTo(-10.6, -74);
    ctx.lineTo(10.6, -74);
    ctx.lineTo(14.6, -87);
    ctx.quadraticCurveTo(12.6, -93.6, 4, -95);
    ctx.closePath();
  });
  linea(sombra, 1.3, () => {
    ctx.moveTo(0, -83);
    ctx.lineTo(0, -78);
  });
  // El vestido: escote de corazón, talle de avispa y falda con un poco de vuelo.
  forma(rojo, () => {
    ctx.moveTo(-11.8, -91.6);
    ctx.bezierCurveTo(-10.6, -84.6, -4, -86.6, 0, -77.4);
    ctx.bezierCurveTo(4, -86.6, 10.6, -84.6, 11.8, -91.6);
    ctx.bezierCurveTo(16.2, -88, 17, -82, 15.6, -77);
    ctx.bezierCurveTo(14, -72, 8, -70, 7.2, -63.5);
    ctx.bezierCurveTo(7.8, -57.5, 15.4, -54.5, 16.2, -46.5);
    ctx.bezierCurveTo(16.8, -38, 18.4, -33, 20.4, -26);
    ctx.quadraticCurveTo(0, -19.6, -20.4, -26);
    ctx.bezierCurveTo(-18.4, -33, -16.8, -38, -16.2, -46.5);
    ctx.bezierCurveTo(-15.4, -54.5, -7.8, -57.5, -7.2, -63.5);
    ctx.bezierCurveTo(-8, -70, -14, -72, -15.6, -77);
    ctx.bezierCurveTo(-17, -82, -16.2, -88, -11.8, -91.6);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    linea(rojoOscuro, 1.4, () => {
      ctx.moveTo(s * 12, -73.6);
      ctx.quadraticCurveTo(s * 5.6, -70.6, s * 1.4, -75);
    });
    linea(rojoClaro, 1.6, () => {
      ctx.moveTo(s * 12.2, -82.4);
      ctx.quadraticCurveTo(s * 9.2, -83, s * 6.8, -81.4);
    });
  }
  for (const [x, hasta] of [[-6, -9.5], [1.6, 2.4], [8.4, 12.4]] as const) linea(rojoOscuro, 1.5, () => {
    ctx.moveTo(x, -49);
    ctx.quadraticCurveTo(x * 1.05, -38, hasta, -27);
  });
  forma('#ffd75e', () => {
    ctx.moveTo(-7.4, -65.4);
    ctx.quadraticCurveTo(0, -62.6, 7.4, -65.4);
    ctx.lineTo(7.6, -61.8);
    ctx.quadraticCurveTo(0, -59, -7.6, -61.8);
    ctx.closePath();
  }, 1.5);
  // Cuello largo y una cadena fina.
  forma(piel, () => {
    ctx.moveTo(-3.6, -103);
    ctx.lineTo(3.6, -103);
    ctx.lineTo(4.4, -93);
    ctx.lineTo(-4.4, -93);
    ctx.closePath();
  }, 0);
  forma(sombra, () => {
    ctx.moveTo(-3.8, -101);
    ctx.lineTo(3.8, -101);
    ctx.quadraticCurveTo(1.6, -96.4, -3.9, -97);
    ctx.closePath();
  }, 0);
  for (const s of [-1, 1]) linea(TINTA, 1.9, () => {
    ctx.moveTo(s * 3.8, -101);
    ctx.quadraticCurveTo(s * 3.8, -96, s * 6, -94.4);
  });
  linea('#d9a520', 1.3, () => {
    ctx.moveTo(-6, -93);
    ctx.quadraticCurveTo(0, -84, 6, -93);
  });
  oval('#ffd75e', 0, -87.4, 1.6, 1.9, 1.1);
  // Las llaves del coche cuelgan de su aro, hacia fuera, lejos del brazo.
  for (const [color, ancho] of [[TINTA, 3.4], ['#dfe5e8', 1.5]] as const) linea(color, ancho, () => ctx.arc(-44.4, -88.4, 3.6, 0, 2 * Math.PI));
  ctx.save();
  ctx.translate(-44.6, -85);
  ctx.rotate(0.07);
  forma('#e9eef0', () => {
    ctx.moveTo(-1.7, 9);
    ctx.lineTo(-1.7, 19);
    ctx.lineTo(0, 21);
    ctx.lineTo(1.7, 19);
    ctx.lineTo(1.7, 17.6);
    ctx.lineTo(3.4, 16.6);
    ctx.lineTo(1.7, 15.2);
    ctx.lineTo(3.4, 13.6);
    ctx.lineTo(1.7, 12.4);
    ctx.lineTo(1.7, 9);
    ctx.closePath();
  }, 1.4);
  forma('#3a3340', () => ctx.roundRect(-4.4, 0, 8.8, 10.4, [3.6, 3.6, 2.4, 2.4]), 1.6);
  oval('#ffcf3f', 0, 5.4, 1.9, 1.9, 1);
  ctx.restore();
  // La mano cae desde la muñeca: el pulgar por debajo y el índice por encima, que pellizcan el aro, y los otros dedos recogidos.
  const dedo = (ancho: number, puntos: readonly number[]): void => miembro(piel, ancho, puntos, 3);
  dedo(3, [-35.6, -91.6, -38.6, -89.2, -42.2, -90]);
  forma(piel, () => {
    ctx.moveTo(-30.2, -89.2);
    ctx.bezierCurveTo(-29.8, -94.6, -31, -100, -35.6, -100.4);
    ctx.bezierCurveTo(-40.4, -100.6, -41, -96.4, -39.6, -93.6);
    ctx.bezierCurveTo(-38.8, -91.6, -37, -90.4, -36.7, -88.6);
  }, 1.8);
  dedo(3.2, [-36.4, -98.2, -42.6, -99.4, -43.6, -92.6]);
  forma(piel, () => ctx.ellipse(-35.4, -96, 3.5, 3.4, 0, 0, 2 * Math.PI), 0);
  linea(sombra, 1.1, () => {
    ctx.moveTo(-38.4, -95.2);
    ctx.quadraticCurveTo(-36.4, -94.6, -35.6, -95.6);
    ctx.moveTo(-37.4, -92.6);
    ctx.quadraticCurveTo(-35.6, -92.2, -34.8, -93.2);
  });
  // Uñas rojas.
  oval(labios, -43.6, -92.6, 1.05, 1.4, 0, 0.1);
  oval(labios, -42, -90, 1.3, 1, 0, 0.1);
  oval(piel, 15.4, -52, 3.9, 3.7, 1.8);
  // La cabeza, un poco ladeada.
  ctx.save();
  ctx.translate(0, -100);
  ctx.rotate(0.06);
  ctx.translate(0, 100);
  forma(piel, () => {
    ctx.moveTo(-13, -118);
    ctx.bezierCurveTo(-13.6, -106, -7.4, -98.6, 0, -97.4);
    ctx.bezierCurveTo(7.4, -98.6, 13.6, -106, 13, -118);
    ctx.bezierCurveTo(12, -137, -12, -137, -13, -118);
    ctx.closePath();
  });
  for (const s of [-1, 1]) {
    oval('#fbb9ac', s * 8.4, -106.6, 2.6, 1.5, 0);
    // Ojos grandes y claros, con las pestañas hacia arriba.
    oval('#ffffff', s * 5.9, -112.6, 3.7, 3.7, 0);
    oval('#3a9d8c', s * 5.9 + 0.5, -112.4, 2.6, 2.9, 0);
    oval(TINTA, s * 5.9 + 0.5, -112.4, 1.35, 1.7, 0);
    oval('#ffffff', s * 5.9 + 1.4, -113.6, 0.95, 0.95, 0);
    oval('#ffffff', s * 5.9 - 0.5, -111.2, 0.5, 0.5, 0);
    // Párpados un poco caídos: mirada tranquila.
    forma('#f2bfa3', () => {
      ctx.moveTo(s * 2, -113.6);
      ctx.bezierCurveTo(s * 2.6, -117.4, s * 8.8, -118, s * 9.9, -114.2);
      ctx.quadraticCurveTo(s * 6, -116.2, s * 2, -113.6);
      ctx.closePath();
    }, 0);
    linea(TINTA, 1.35, () => {
      ctx.moveTo(s * 2.3, -113.5);
      ctx.quadraticCurveTo(s * 6, -116.3, s * 9.9, -114);
      ctx.lineTo(s * 11.5, -115.6);
    });
    linea(oroOscuro, 1.2, () => {
      const alza = s > 0 ? -1.3 : 0;
      ctx.moveTo(s * 3.2, -120.8 + alza);
      ctx.quadraticCurveTo(s * 7.2, -122.8 + alza, s * 10.8, -119.6 + alza);
    });
  }
  linea(sombra, 1.3, () => {
    ctx.moveTo(0.3, -108.2);
    ctx.quadraticCurveTo(1.5, -106.6, -0.2, -106.2);
  });
  // Sonrisa coqueta: labios llenos, y un lado que sube más.
  forma(labios, () => {
    ctx.moveTo(-3.6, -103.6);
    ctx.quadraticCurveTo(-1.5, -104.7, 0.1, -103.9);
    ctx.quadraticCurveTo(1.8, -104.9, 4.4, -104.6);
    ctx.quadraticCurveTo(2.8, -100.6, 0.3, -100.8);
    ctx.quadraticCurveTo(-2, -101, -3.6, -103.6);
    ctx.closePath();
  }, 0);
  linea('#a31838', 0.9, () => {
    ctx.moveTo(-4, -103.9);
    ctx.quadraticCurveTo(0.6, -101.8, 5.2, -105.2);
  });
  oval(TINTA, -6, -101.2, 0.55, 0.55, 0);
  // El pelo por delante: raya a un lado, flequillo y ondas que se abren en los hombros.
  forma(oro, () => {
    ctx.moveTo(-5, -131);
    ctx.bezierCurveTo(-7, -124, -12.6, -122.6, -13.2, -113);
    ctx.bezierCurveTo(-13.6, -107, -10.6, -102, -12.8, -96.6);
    ctx.bezierCurveTo(-14.6, -91.6, -12, -88.6, -14, -84.6);
    ctx.bezierCurveTo(-18, -82.4, -25, -83.6, -27.6, -89);
    ctx.bezierCurveTo(-23.6, -91, -28, -98, -24.4, -104);
    ctx.bezierCurveTo(-21.4, -109.6, -25.4, -116, -21.6, -125);
    ctx.bezierCurveTo(-17.4, -138.4, -8.6, -142, 2, -142);
    ctx.bezierCurveTo(14.6, -142, 22.6, -134, 22, -122);
    ctx.bezierCurveTo(21.6, -114.6, 27, -110.6, 24.8, -102.6);
    ctx.bezierCurveTo(23.2, -96.6, 28.6, -93, 29.6, -87);
    ctx.bezierCurveTo(25, -82, 17.6, -82.6, 14.6, -86);
    ctx.bezierCurveTo(16, -91, 11.6, -95, 13.2, -101);
    ctx.bezierCurveTo(14.6, -106, 13.8, -109, 13.6, -112);
    ctx.bezierCurveTo(12.8, -121.6, 7.6, -128, -5, -131);
    ctx.closePath();
  });
  linea(oroClaro, 2.4, () => {
    ctx.moveTo(-11.6, -129.6);
    ctx.quadraticCurveTo(-5, -137.4, 5, -136.6);
  });
  linea(oroOscuro, 1.4, () => {
    ctx.moveTo(1, -131.6);
    ctx.bezierCurveTo(11, -129, 16.6, -121, 16.6, -111);
  });
  for (const s of [-1, 1]) linea(oroOscuro, 1.4, () => {
    ctx.moveTo(s * 18, -117);
    ctx.bezierCurveTo(s * 16.4, -109, s * 21.6, -105, s * 18.6, -98);
    ctx.quadraticCurveTo(s * 17, -93, s * 20.6, -87.6);
  });
  ctx.restore();
  ctx.restore();
}
