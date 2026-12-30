// Qué parte de la rejilla se ve y a qué tamaño. Sin DOM. Los puntos están en px de la página, desde la esquina del lienzo.
import type { Casilla, Nivel } from '../nucleo/nivel.ts';

export interface Vista {
  /** Punto de la rejilla, en casillas, que cae en la esquina del lienzo. */
  readonly x: number;
  readonly y: number;
  /** Lo que mide una casilla. */
  readonly lado: number;
}

export interface Medidas {
  readonly ancho: number;
  readonly alto: number;
}

export const LADO_MIN = 6;
export const LADO_MAX = 200;
/** Lo que ocupan los números de columna y de fila, arriba y a la izquierda. */
export const REGLA = 24;
/** Hueco alrededor de un nivel que se ve entero: ahí van los botones de los bordes. */
const MARGEN = 52;
/** Un nivel pequeño no se amplía más al ajustarlo a la ventana. */
const LADO_AJUSTADO_MAX = 100;
/** Tamaño de una casilla al 100 %: pistas, flechas y números se leen de un vistazo. */
export const LADO_NORMAL = 64;
/** Separación mínima entre dos números de una regla. */
const HUECO_NUMEROS = 22;

const entre = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Punto de la rejilla, en casillas y con decimales, que hay en un punto del lienzo. */
export const enRejilla = (v: Vista, px: number, py: number): Casilla => ({ x: v.x + px / v.lado, y: v.y + py / v.lado });

export const casillaDe = ({ x, y }: Casilla): Casilla => ({ x: Math.floor(x), y: Math.floor(y) });

/** El centro del lienzo nunca sale del nivel: no se puede perder de vista, y cualquier casilla se puede centrar. */
export function limitar(v: Vista, nivel: Medidas, lienzo: Medidas): Vista {
  const [cx, cy] = [(lienzo.ancho + REGLA) / 2 / v.lado, (lienzo.alto + REGLA) / 2 / v.lado];
  return { x: entre(v.x + cx, 0, nivel.ancho) - cx, y: entre(v.y + cy, 0, nivel.alto) - cy, lado: v.lado };
}

/** Cambia el tamaño sin que se mueva lo que hay en `(px, py)`. */
export function ampliar(v: Vista, factor: number, px: number, py: number): Vista {
  const lado = entre(v.lado * factor, LADO_MIN, LADO_MAX);
  const { x, y } = enRejilla(v, px, py);
  return { x: x - px / lado, y: y - py / lado, lado };
}

/** El nivel entero, centrado y tan grande como quepa. */
export function ajustar(nivel: Medidas, lienzo: Medidas): Vista {
  const [ancho, alto] = [lienzo.ancho - REGLA - 2 * MARGEN, lienzo.alto - REGLA - 2 * MARGEN];
  const lado = entre(Math.floor(Math.min(ancho / nivel.ancho, alto / nivel.alto)), LADO_MIN, LADO_AJUSTADO_MAX);
  return centrar({ x: 0, y: 0, lado }, { x: (nivel.ancho - 1) / 2, y: (nivel.alto - 1) / 2 }, lienzo);
}

/** Pone una casilla en el centro. Si se veía más pequeña que `ladoMin`, la amplía. */
export function centrar(v: Vista, { x, y }: Casilla, lienzo: Medidas, ladoMin = 0): Vista {
  const lado = Math.max(v.lado, ladoMin);
  return { x: x + 0.5 - (lienzo.ancho + REGLA) / 2 / lado, y: y + 0.5 - (lienzo.alto + REGLA) / 2 / lado, lado };
}

/** Al abrir un nivel: entero, si así se lee bien, o a tamaño normal alrededor de `foco`, sin enseñar de más por fuera. */
export function alAbrir(nivel: Medidas, lienzo: Medidas, foco: Casilla): Vista {
  const entero = ajustar(nivel, lienzo);
  if (entero.lado >= LADO_NORMAL) return entero;
  const v = centrar({ x: 0, y: 0, lado: LADO_NORMAL }, foco, lienzo);
  const eje = (desde: number, cuantas: number, px: number): number => {
    const caben = (px - REGLA - 2 * MARGEN) / LADO_NORMAL;
    const hueco = (REGLA + MARGEN) / LADO_NORMAL;
    if (cuantas <= caben) return (cuantas - (px + REGLA) / LADO_NORMAL) / 2;
    return entre(desde, -hueco, cuantas - px / LADO_NORMAL + MARGEN / LADO_NORMAL);
  };
  return { x: eje(v.x, nivel.ancho, lienzo.ancho), y: eje(v.y, nivel.alto, lienzo.alto), lado: LADO_NORMAL };
}

/** Barra de desplazamiento de un eje: dónde empieza y cuánto ocupa el tirador, de 0 a 1. `null` si el nivel cabe. */
export function barra(desde: number, cuantas: number, px: number, lado: number): { readonly inicio: number; readonly parte: number } | null {
  const visible = (px - REGLA) / lado;
  if (cuantas <= visible) return null;
  // El centro puede llegar a los dos bordes: se recorre el nivel y media ventana por cada lado.
  const total = cuantas + visible;
  return { inicio: (desde + REGLA / lado + visible / 2) / total, parte: visible / total };
}

/** Lo contrario: dónde queda la vista con el tirador en `inicio`. */
export function desdeBarra(inicio: number, cuantas: number, px: number, lado: number): number {
  const visible = (px - REGLA) / lado;
  return inicio * (cuantas + visible) - REGLA / lado - visible / 2;
}

/** Cada cuántas casillas lleva número la regla: 1, 2, 5, 10, 20… */
export function pasoRegla(lado: number): number {
  for (let decena = 1; ; decena *= 10) {
    for (const n of [1, 2, 5]) if (n * decena * lado >= HUECO_NUMEROS) return n * decena;
  }
}

/** Casillas por las que pasa la recta entre dos puntos de la rejilla, en orden. Cada una toca a la anterior por un lado, así que un arrastre rápido no deja huecos. */
export function casillasEntre(a: Casilla, b: Casilla): Casilla[] {
  let { x, y } = casillaDe(a);
  const fin = casillaDe(b);
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  // Parte de la recta que falta hasta la próxima línea de cada eje.
  let tx = dx ? ((sx > 0 ? x + 1 : x) - a.x) / dx : Infinity;
  let ty = dy ? ((sy > 0 ? y + 1 : y) - a.y) / dy : Infinity;
  const casillas = [{ x, y }];
  for (let quedan = Math.abs(fin.x - x) + Math.abs(fin.y - y); quedan > 0; quedan--) {
    if (x !== fin.x && (tx <= ty || y === fin.y)) {
      x += sx;
      tx += 1 / Math.abs(dx);
    } else {
      y += sy;
      ty += 1 / Math.abs(dy);
    }
    casillas.push({ x, y });
  }
  return casillas;
}

/** «Ir a»: admite `6,19`, `(6, 19)` y `6 19`. */
export function leerCasilla(texto: string): Casilla | null {
  const partes = /^\s*\(?\s*(\d{1,6})\s*[\s,;]\s*(\d{1,6})\s*\)?\s*$/.exec(texto);
  return partes ? { x: Number(partes[1]), y: Number(partes[2]) } : null;
}

export interface Zona extends Casilla, Medidas {}

/** Rectángulo de casillas entre dos esquinas, sin lo que quede fuera del nivel. */
export function zonaEntre(a: Casilla, b: Casilla, nivel: Pick<Nivel, 'ancho' | 'alto'>): Zona | null {
  const [x0, y0] = [Math.max(0, Math.min(a.x, b.x)), Math.max(0, Math.min(a.y, b.y))];
  const [x1, y1] = [Math.min(nivel.ancho - 1, Math.max(a.x, b.x)), Math.min(nivel.alto - 1, Math.max(a.y, b.y))];
  return x1 >= x0 && y1 >= y0 ? { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 } : null;
}

export const enZona = (z: Zona, { x, y }: Casilla): boolean => x >= z.x && y >= z.y && x < z.x + z.ancho && y < z.y + z.alto;
