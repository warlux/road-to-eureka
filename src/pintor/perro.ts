// El perro de la casa del inicio (plan, 5.25): un poodle blanco y pequeño. De lado, mirando a la derecha, con el origen en el suelo,
// bajo su barriga.
import type { Ctx } from './casa.ts';

/** Lo que ocupa: `x` es la mitad de su ancho. */
export const PERRO = { x: 36, alto: 54 } as const;

type Punto = readonly [number, number];
interface Postura {
  readonly grupa: Punto;
  readonly pecho: Punto;
  readonly cabeza: Punto;
  /** El pompón de la cola. */
  readonly cola: Punto;
  /** De la cadera o el hombro al pie. Primero, las dos del lado de allá. */
  readonly patas: readonly (readonly [Punto, Punto])[];
}

/** `estira` y `recoge` son los dos tiempos de la carrera; en `juega` y `juegaCola` invita a jugar, agachado de delante, y mueve la cola. */
const JUEGA = {
  grupa: [-12, -26], pecho: [9, -16], cabeza: [18, -27],
  patas: [[[-9, -20], [-7, -3]], [[8, -11], [20, -3.4]], [[-14, -20], [-14, -3]], [[10, -10], [25, -3]]],
} as const;
const POSTURAS = {
  estira: {
    grupa: [-12, -22], pecho: [10, -23.5], cabeza: [20, -35], cola: [-23, -33],
    patas: [[[-11, -17], [-23, -5]], [[9, -17], [20, -5]], [[-13, -17], [-28, -8]], [[11, -18], [26, -9]]],
  },
  recoge: {
    grupa: [-10, -25], pecho: [9, -25], cabeza: [18, -38], cola: [-19, -38],
    patas: [[[-9, -19], [1, -5]], [[8, -19], [-1, -7]], [[-11, -19], [-4, -3.6]], [[10, -19], [5, -4]]],
  },
  juega: { ...JUEGA, cola: [-18, -40] },
  juegaCola: { ...JUEGA, cola: [-12, -41.5] },
} as const satisfies Readonly<Record<string, Postura>>;

export type PosturaPerro = keyof typeof POSTURAS;
export const POSTURAS_PERRO = Object.keys(POSTURAS) as PosturaPerro[];

const [LINEA, PELO, SOMBRA] = ['#4a3d33', '#f4f1e8', '#d6cfc0'];

export function pintarPerro(ctx: Ctx, postura: PosturaPerro): void {
  const { grupa, pecho, cabeza, cola, patas }: Postura = POSTURAS[postura];
  const TRAZO = 1.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const oval = (color: string, x: number, y: number, rx: number, ry = rx, giro = 0): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, giro, 0, 2 * Math.PI);
    ctx.fill();
  };
  const linea = (color: string, ancho: number, trazar: () => void): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.beginPath();
    trazar();
    ctx.stroke();
  };
  /** Bolas de pelo con un solo contorno alrededor de todas. */
  const lana = (color: string, bolas: readonly (readonly [number, number, number])[]): void => {
    for (const [x, y, r] of bolas) oval(LINEA, x, y, r + TRAZO);
    for (const [x, y, r] of bolas) oval(color, x, y, r);
  };
  const pata = (color: string, [[x0, y0], [x1, y1]]: readonly [Punto, Punto]): void => {
    for (const [ancho, c] of [[4.6 + 2 * TRAZO, LINEA], [4.6, color]] as const) linea(c, ancho, () => {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    });
    lana(color, [[x1, y1, 2.9]]); // sus calcetines de lana
  };
  /** Un rizo pequeño en el pelo. */
  const rizo = (x: number, y: number, de: number): void => linea(SOMBRA, 1, () => ctx.arc(x, y, 1.9, de * Math.PI, (de + 1.1) * Math.PI));

  pata(SOMBRA, patas[0]!);
  pata(SOMBRA, patas[1]!);
  // La cola, con su pompón.
  linea(LINEA, 4.4, () => {
    ctx.moveTo(grupa[0] - 5, grupa[1] - 5);
    ctx.lineTo(...cola);
  });
  linea(PELO, 2.2, () => {
    ctx.moveTo(grupa[0] - 5, grupa[1] - 5);
    ctx.lineTo(...cola);
  });
  lana(PELO, [[cola[0], cola[1], 3.9]]);
  pata(PELO, patas[2]!);
  pata(PELO, patas[3]!);
  // El cuerpo, de la grupa al pecho, y el cuello hasta la cabeza.
  const entre = (a: Punto, b: Punto, t: number): Punto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [m1, m2, cuello] = [entre(grupa, pecho, 0.34), entre(grupa, pecho, 0.68), entre(pecho, cabeza, 0.5)];
  lana(PELO, [[grupa[0], grupa[1], 7.6], [m1[0], m1[1] - 0.4, 6.8], [m2[0], m2[1] - 0.6, 7.2], [pecho[0], pecho[1], 8], [cuello[0], cuello[1], 6]]);
  for (const [i, [x, y]] of [grupa, m1, m2, pecho].entries()) {
    rizo(x - 2, y - 2, 0.9 + 0.2 * i);
    rizo(x + 2.4, y + 2.4, 0.1 + 0.25 * i);
  }
  // La cabeza: hocico, copete y una oreja larga que cae.
  const [x, y] = cabeza;
  oval(LINEA, x + 7, y + 2, 5.6 + TRAZO, 3.3 + TRAZO, 0.12);
  oval(PELO, x + 7, y + 2, 5.6, 3.3, 0.12);
  lana(PELO, [[x, y, 6.6], [x - 3, y - 5, 4.4], [x + 1.6, y - 6.4, 4.6], [x + 5, y - 4, 3.6]]);
  oval(PELO, x + 6, y + 1.4, 4.6, 2.6, 0.12);
  oval('#e8938a', x + 8, y + 5, 1.9, 1.6);
  linea(LINEA, 1, () => {
    ctx.moveTo(x + 4, y + 3.8);
    ctx.quadraticCurveTo(x + 8, y + 5.2, x + 11.4, y + 2.6);
  });
  oval(LINEA, x + 12.2, y + 0.2, 1.9, 1.6);
  oval(LINEA, x + 4, y - 1.6, 1.5, 1.7);
  oval('#ffffff', x + 4.5, y - 2.2, 0.55);
  rizo(x - 1, y - 6, 1);
  rizo(x + 3.4, y - 6, 1.1);
  lana('#e6e0d2', [[x - 5, y - 0.5, 3.2], [x - 5.8, y + 4, 3.6], [x - 5.6, y + 8, 3.2]]);
}
