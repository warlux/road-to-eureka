// Dibuja pistas en un canvas 2D. No depende de Phaser: lo usan el juego, la página de muestra y el editor.
import { MARGEN_PASILLO, PISTA } from '../nucleo/constantes.ts';
import type { Caja } from '../nucleo/geometria.ts';
import { LARGO_TUNEL } from '../nucleo/nivel.ts';
import { BRAZO, type FormaPista, type Lado, type Tablero } from '../nucleo/pistas.ts';
import { ESTILO_V1, type Estilo } from './estilo.ts';

export type EstadoBloque = 'activo' | 'descubierto' | 'oculto';

/** Lo oculto no se dibuja. Un brazo puede tener un estado distinto al del centro (5.3). */
export interface EstadoPista {
  readonly centro: EstadoBloque;
  readonly brazos: Readonly<Record<Lado, EstadoBloque>>;
}

export const uniforme = (estado: EstadoBloque): EstadoPista => ({
  centro: estado,
  brazos: { N: estado, S: estado, E: estado, O: estado },
});

/**
 * Dónde dibujar, en px del canvas: esquina superior izquierda y tamaño de una pista.
 * Los bordes se ajustan a px enteros, así que las pistas vecinas encajan con cualquier tamaño,
 * siempre que el canvas no tenga una escala propia.
 */
export interface Destino {
  readonly x: number;
  readonly y: number;
  readonly lado: number;
}

type Ctx = CanvasRenderingContext2D;
type Punto = readonly [number, number];

const M = MARGEN_PASILLO;
const F = PISTA - M;
const C = PISTA / 2;

/** Pincel en px de mundo, con el origen en la esquina de la pista. */
class Pincel {
  readonly ctx: Ctx;
  readonly #d: Destino;

  constructor(ctx: Ctx, d: Destino) {
    this.ctx = ctx;
    this.#d = d;
  }

  // El pequeño añadido evita que el error de redondeo decida un empate en x,5.
  #x = (v: number): number => Math.round(this.#d.x + (v * this.#d.lado) / PISTA + 1e-6);
  #y = (v: number): number => Math.round(this.#d.y + (v * this.#d.lado) / PISTA + 1e-6);

  /** Rectángulo ajustado a px enteros. */
  caja({ x, y, w, h }: Caja, color: string): void {
    const [x0, y0] = [this.#x(x), this.#y(y)];
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x0, y0, this.#x(x + w) - x0, this.#y(y + h) - y0);
  }

  /** Polígono con los vértices ajustados a px enteros. */
  poligono(puntos: readonly Punto[], color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    for (const [x, y] of puntos) this.ctx.lineTo(this.#x(x), this.#y(y));
    this.ctx.fill();
  }

  /** Dibuja en px de mundo, sin ajustar y girado para que el norte de `dibujar` mire a `lado`. Para adornos interiores. */
  hacia(lado: Lado, dibujar: (ctx: Ctx) => void): void {
    const { ctx } = this;
    const escala = this.#d.lado / PISTA;
    ctx.save();
    ctx.translate(this.#d.x, this.#d.y);
    ctx.scale(escala, escala);
    ctx.translate(C, C);
    ctx.rotate(GIRO[lado]);
    ctx.translate(-C, -C);
    dibujar(ctx);
    ctx.restore();
  }
}

/** Giro, en radianes, de un dibujo que mira al norte para que mire a cada lado. */
export const GIRO: Readonly<Record<Lado, number>> = { N: 0, E: Math.PI / 2, S: Math.PI, O: -Math.PI / 2 };

function trazo(ctx: Ctx, puntos: readonly Punto[], color: string, grosor: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.beginPath();
  for (const [x, y] of puntos) ctx.lineTo(x, y);
  ctx.stroke();
}

/** Línea en zigzag horizontal: extremo de una rampa o de un tablero roto. */
const zigzag = (x0: number, x1: number, y: number, alto: number, dientes: number): Punto[] =>
  Array.from({ length: 2 * dientes + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / (2 * dientes), y + (i % 2) * alto]);

/** Galones de una rampa. */
export interface AspectoRampa {
  /** De 0 a 1: cuánto han avanzado hacia el puesto siguiente. En 1 se ven igual que en 0. */
  readonly fase: number;
  /** De 0 a 1. */
  readonly brillo: number;
}
const RAMPA_QUIETA: AspectoRampa = { fase: 0, brillo: 0 };

/** Un extremo de un brazo que se degrada hasta desaparecer. */
export interface Fundido {
  readonly lado: Lado;
  /** `fuera`: el que da a la pista vecina. `dentro`: el que da al centro. */
  readonly extremo: 'fuera' | 'dentro';
  /** En px de mundo. */
  readonly largo: number;
}

/** Pista a ras de suelo. El tablero de un puente y el techo de un túnel van aparte, porque tapan al carro. Los `fundidos` borran lo que hubiera debajo. `cerrados`: brazos que no llevan a ninguna parte, con su borde también al final. */
export function pintarPista(
  ctx: Ctx,
  forma: FormaPista,
  estado: EstadoPista,
  d: Destino,
  estilo: Estilo = ESTILO_V1,
  { rampa = RAMPA_QUIETA, fundidos = [], cerrados = [] }: { readonly rampa?: AspectoRampa; readonly fundidos?: readonly Fundido[]; readonly cerrados?: readonly Lado[] } = {},
): void {
  const p = new Pincel(ctx, d);
  if (forma.tipo === 'abismo' || forma.tipo === 'agua') {
    if (estado.centro !== 'oculto') pintarHueco(p, forma.tipo, estado.centro, estilo);
    return;
  }

  const visibles = forma.brazos.filter((l) => estado.brazos[l] !== 'oculto');
  // Primero todo el borde y encima el pasillo: así las esquinas salen solas y no hay línea entre brazo y centro.
  const g = estilo.borde.grosor;
  const ancho = PISTA - 2 * M + 2 * g;
  if (estado.centro !== 'oculto') p.caja({ x: M - g, y: M - g, w: ancho, h: ancho }, estilo.borde.color);
  for (const l of visibles) {
    const { x, y, w, h } = BRAZO[l];
    const alLargo = l === 'N' || l === 'S';
    p.caja(alLargo ? { x: x - g, y, w: ancho, h } : { x, y: y - g, w, h: ancho }, estilo.borde.color);
  }
  const color = (e: EstadoBloque): string => (e === 'activo' ? estilo.pasillo.activo : estilo.pasillo.descubierto);
  if (estado.centro !== 'oculto') p.caja({ x: M, y: M, w: F - M, h: F - M }, color(estado.centro));
  for (const l of visibles) p.caja(BRAZO[l], color(estado.brazos[l]));
  for (const l of cerrados) {
    if (!visibles.includes(l)) continue;
    const fin = l === 'N' || l === 'O' ? 0 : PISTA - g;
    p.caja(l === 'N' || l === 'S' ? { x: M - g, y: fin, w: ancho, h: g } : { x: fin, y: M - g, w: g, h: ancho }, estilo.borde.color);
  }

  for (const { lado, extremo, largo } of fundidos) if (largo > 0) p.hacia(lado, (c) => fundir(c, extremo, largo, g + 1));
  for (const l of forma.flechas) if (visibles.includes(l)) p.hacia(l, (c) => pintarFlechas(c, estilo));
  if (forma.rampa && estado.centro !== 'oculto') p.hacia(forma.rampa, (c) => pintarRampa(c, estilo, rampa));
}

/** Brazo norte: lo borra poco a poco hacia uno de sus extremos. */
function fundir(ctx: Ctx, extremo: Fundido['extremo'], largo: number, borde: number): void {
  const [vacio, lleno] = extremo === 'fuera' ? [0, largo] : [M, M - largo];
  const mascara = ctx.createLinearGradient(0, vacio, 0, lleno);
  mascara.addColorStop(0, '#000');
  mascara.addColorStop(1, '#0000');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = mascara;
  ctx.fillRect(M - borde, Math.min(vacio, lleno), F - M + 2 * borde, largo);
}

/** Brazo norte: tres flechas hacia el centro y la barrera que impide volver. */
function pintarFlechas(ctx: Ctx, { flecha }: Estilo): void {
  const paso = (F - M) / flecha.rayas;
  ctx.fillStyle = flecha.barrera;
  for (let i = 0; i < flecha.rayas; i++) ctx.fillRect(M + i * paso + paso * 0.15, M - 3, paso * 0.7, 3);
  ctx.fillStyle = flecha.color;
  for (const x of [M + 8, C, F - 8]) {
    ctx.beginPath();
    for (const [dx, y] of [[-1.7, 4], [1.7, 4], [1.7, 13], [5, 13], [0, 23], [-5, 13], [-1.7, 13]] as const) ctx.lineTo(x + dx, y);
    ctx.fill();
  }
}

/** Puestos de los galones y su opacidad. En el primero y en el último no se ven: por ahí entran y salen al avanzar. */
const GALONES = [[62, 0], [46, 1], [32, 1], [21, 1], [12, 1], [5, 0]] as const;

/** Rampa que lanza al norte: galones cada vez más juntos y el borde dentado. */
function pintarRampa(ctx: Ctx, { rampa }: Estilo, { fase, brillo }: AspectoRampa): void {
  GALONES.slice(1).forEach(([hasta, alfaHasta], i) => {
    const [desde, alfaDesde] = GALONES[i]!;
    const y = desde + (hasta - desde) * fase;
    const alfa = alfaDesde + (alfaHasta - alfaDesde) * fase;
    for (const x of [C - 10, C + 10]) {
      const galon: Punto[] = [[x - 6, y + 6], [x, y], [x + 6, y + 6]];
      ctx.globalAlpha = alfa * brillo;
      trazo(ctx, galon, rampa.brillo, rampa.grosor * 2.6);
      ctx.globalAlpha = alfa;
      trazo(ctx, galon, rampa.color, rampa.grosor);
    }
  });
  ctx.globalAlpha = 1;
  trazo(ctx, zigzag(M, F, 1, 3, 8), rampa.color, 2);
}

/** Octógono que une los bordes de los cuatro brazos, reducido a `escala`. `fuera` lo ensancha en las diagonales. */
const octogono = (escala: number, fuera = 0): Punto[] => {
  const [a, b] = [M - fuera, F + fuera];
  const puntos: Punto[] = [[a, 0], [b, 0], [PISTA, a], [PISTA, b], [b, PISTA], [a, PISTA], [0, b], [0, a]];
  return puntos.map(([x, y]) => [C + (x - C) * escala, C + (y - C) * escala]);
};

function pintarHueco(p: Pincel, tipo: 'abismo' | 'agua', estado: EstadoBloque, estilo: Estilo): void {
  if (tipo === 'agua') {
    // Llena la casilla para que varias juntas formen un lago.
    const { fondo, anillos, olas } = estilo.agua;
    const todo = { x: 0, y: 0, w: PISTA, h: PISTA };
    p.caja(todo, fondo);
    anillos.forEach((color, i) => p.poligono(octogono(0.86 - i * 0.24), color));
    p.hacia('N', (ctx) => {
      ctx.strokeStyle = olas;
      ctx.lineWidth = 2;
      for (const [x, y] of [[10, 22], [48, 40], [16, 62], [54, 82]] as const) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 9, y - 7, x + 18, y);
        ctx.quadraticCurveTo(x + 27, y + 7, x + 36, y);
        ctx.stroke();
      }
    });
    if (estado !== 'activo') p.caja(todo, estilo.velo);
    return;
  }
  p.poligono(octogono(1, estilo.borde.grosor), estilo.borde.color);
  p.poligono(octogono(1), estilo.pasillo[estado === 'activo' ? 'activo' : 'descubierto']);
  estilo.abismo.forEach((color, i) => p.poligono(octogono(0.9 - i * 0.14), color));
  if (estado !== 'activo') p.poligono(octogono(0.9), estilo.velo);
}

/** Tablero de un puente. Va encima del carro cuando este circula por el eje inferior, y entero lo tapa (5.4). `estado`: el de su bloque. */
export function pintarTablero(ctx: Ctx, tablero: Tablero, roto: boolean, estado: EstadoBloque, d: Destino, estilo: Estilo = ESTILO_V1): void {
  const p = new Pincel(ctx, d);
  const { color, borde, rotura } = estilo.tablero;
  const [desde, hasta] = [M - estilo.borde.grosor, F + estilo.borde.grosor];
  // En horizontal, `a` recorre el tablero y `b` lo cruza.
  const caja = (a: number, b: number, largo: number, ancho: number, c: string): void =>
    p.caja(tablero === 'H' ? { x: a, y: b, w: largo, h: ancho } : { x: b, y: a, w: ancho, h: largo }, c);

  if (!roto) caja(desde, M, hasta - desde, F - M, estilo.pasillo[estado === 'activo' ? 'activo' : 'descubierto']);
  const TABLAS = 8;
  const paso = (hasta - desde) / TABLAS;
  const quedan = (i: number): boolean => !roto || i === 0 || i === TABLAS - 1;
  for (let i = 0; i < TABLAS; i++) if (quedan(i)) caja(desde + i * paso + paso * 0.2, M, paso * 0.6, F - M, color);
  // Barandas: enteras, o solo los extremos si está roto.
  const tramos = roto ? [[desde, paso], [hasta - paso, paso]] as const : [[desde, hasta - desde]] as const;
  for (const b of [M - 4, F]) {
    for (const [a, largo] of tramos) {
      caja(a, b, largo, 4, borde);
      caja(a, b + 1, largo, 2, color);
    }
  }
  if (!roto) return;
  for (const lado of tablero === 'H' ? (['E', 'O'] as const) : (['N', 'S'] as const)) {
    p.hacia(lado, (c) => trazo(c, zigzag(M, F, desde + paso, 4, 5), rotura, 2));
  }
}

export interface AspectoTunel {
  /** Lleva el rótulo EUREKA. */
  readonly meta: boolean;
  readonly abierto: boolean;
  /** Por ese lado no hay nada: acaba en un muro, sin boca. */
  readonly ciego?: Lado | null;
  /** `H`, de oeste a este, si no se dice. */
  readonly eje?: Tablero;
}

export { LARGO_TUNEL };

/** Letras del rótulo, de 4 × 7 puntos. Las que no están en EUREKA son para el logo (`logo.ts`). */
export const GLIFOS: Readonly<Record<string, readonly string[]>> = {
  E: ['####', '#...', '#...', '###.', '#...', '#...', '####'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '####'],
  R: ['###.', '#..#', '#..#', '###.', '#.#.', '#..#', '#..#'],
  K: ['#..#', '#..#', '#.#.', '##..', '#.#.', '#..#', '#..#'],
  A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  D: ['###.', '#..#', '#..#', '#..#', '#..#', '#..#', '###.'],
  T: ['####', '.##.', '.##.', '.##.', '.##.', '.##.', '.##.'],
};
const LETRAS = [...'EUREKA'].map((l) => GLIFOS[l]!);

/** Techo de las tres pistas de un túnel, desde el centro de la primera al de la tercera. `d` es la primera: la del oeste o la del norte. */
export function pintarTunel(ctx: Ctx, { meta, abierto, ciego = null, eje = 'H' }: AspectoTunel, d: Destino, estilo: Estilo = ESTILO_V1): void {
  if (eje === 'V') return pintarTunelVertical(ctx, { meta, abierto, ciego }, d, estilo);
  const p = new Pincel(ctx, d);
  const { techo, luz, borde, boca, reja, rotulo } = estilo.tunel;
  const [x0, x1] = [F, (LARGO_TUNEL - 1) * PISTA + M];
  const [y0, y1] = [18, PISTA - 18];
  const largo = x1 - x0;
  p.caja({ x: x0, y: y0, w: largo, h: y1 - y0 }, borde);
  p.caja({ x: x0 + 2, y: y0 + 2, w: largo - 4, h: y1 - y0 - 4 }, techo);
  p.caja({ x: x0 + 2, y: y0 + 2, w: largo - 4, h: 7 }, luz);
  // Las bocas quedan en la línea que frena al carro cuando el túnel está cerrado (5.5).
  const BOCA = 10;
  for (const x of [...(ciego === 'O' ? [] : [x0]), ...(ciego === 'E' ? [] : [x1 - BOCA])]) {
    p.caja({ x, y: M - 3, w: BOCA, h: F - M + 6 }, borde);
    p.caja({ x, y: M, w: BOCA, h: F - M }, boca);
    if (abierto) continue;
    for (let y = M + 3; y < F; y += 8) p.caja({ x, y, w: BOCA, h: 3 }, reja);
    p.caja({ x: x + BOCA / 2 - 1.5, y: M, w: 3, h: F - M }, reja);
  }
  if (!meta) return;
  const [w, h] = [4, 5];
  const inicio = (x0 + x1) / 2 - ((LETRAS.length * 5 - 1) * w) / 2;
  LETRAS.forEach((filas, i) =>
    filas.forEach((fila, j) =>
      [...fila].forEach((punto, k) => {
        if (punto === '#') p.caja({ x: inicio + (i * 5 + k) * w, y: 35 + j * h, w, h }, rotulo);
      }),
    ),
  );
}

/** Los puntos de una letra, en px de mundo. */
interface Letra {
  readonly w: number;
  readonly h: number;
  /** Lo que ocupa cada una, con su hueco. */
  readonly paso: number;
}

/**
 * De norte a sur: el mismo techo, girado. Su rótulo no se gira, para leerse sin torcer la cabeza: va letra a letra, de arriba abajo,
 * como el neón de un hotel.
 */
function pintarTunelVertical(ctx: Ctx, { meta, abierto, ciego }: AspectoTunel, d: Destino, estilo: Estilo): void {
  const p = new Pincel(ctx, d);
  const { techo, luz, borde, boca, reja, rotulo } = estilo.tunel;
  const [y0, y1] = [F, (LARGO_TUNEL - 1) * PISTA + M];
  const [x0, x1] = [18, PISTA - 18];
  const largo = y1 - y0;
  p.caja({ x: x0, y: y0, w: x1 - x0, h: largo }, borde);
  p.caja({ x: x0 + 2, y: y0 + 2, w: x1 - x0 - 4, h: largo - 4 }, techo);
  p.caja({ x: x0 + 2, y: y0 + 2, w: 7, h: largo - 4 }, luz);
  const BOCA = 10;
  for (const y of [...(ciego === 'N' ? [] : [y0]), ...(ciego === 'S' ? [] : [y1 - BOCA])]) {
    p.caja({ x: M - 3, y, w: F - M + 6, h: BOCA }, borde);
    p.caja({ x: M, y, w: F - M, h: BOCA }, boca);
    if (abierto) continue;
    for (let x = M + 3; x < F; x += 8) p.caja({ x, y, w: 3, h: BOCA }, reja);
    p.caja({ x: M, y: y + BOCA / 2 - 1.5, w: F - M, h: 3 }, reja);
  }
  if (!meta) return;
  const { w, h, paso }: Letra = { w: 6.5, h: 2.8, paso: 22 };
  const inicio = (y0 + y1) / 2 - ((LETRAS.length - 1) * paso + 7 * h) / 2;
  LETRAS.forEach((filas, i) =>
    filas.forEach((fila, j) =>
      [...fila].forEach((punto, k) => {
        if (punto === '#') p.caja({ x: C - 2 * w + k * w, y: inicio + i * paso + j * h, w, h }, rotulo);
      }),
    ),
  );
}
