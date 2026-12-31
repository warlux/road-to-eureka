// Lo que comparten las tres propuestas de portada (plan, T8.5): letras, carro y manejo del menú. Provisional: se borra al elegir.
import { GLIFOS } from '../pintor/pintor.ts';

export type Ctx = CanvasRenderingContext2D;
export interface Caja {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const fila7 = (t: string): string[] => t.split(' ');
/** El alfabeto del rótulo EUREKA, completo: 7 de alto y trazo de 1. */
const LETRAS: Readonly<Record<string, readonly string[]>> = {
  ...GLIFOS,
  B: fila7('###. #..# #..# ###. #..# #..# ###.'),
  C: fila7('.### #... #... #... #... #... .###'),
  F: fila7('#### #... #... ###. #... #... #...'),
  G: fila7('.### #... #... #.## #..# #..# .###'),
  H: fila7('#..# #..# #..# #### #..# #..# #..#'),
  I: fila7('### .#. .#. .#. .#. .#. ###'),
  J: fila7('...# ...# ...# ...# ...# #..# .##.'),
  L: fila7('#... #... #... #... #... #... ####'),
  M: fila7('#...# ##.## #.#.# #.#.# #...# #...# #...#'),
  N: fila7('#..# ##.# ##.# #.## #.## #..# #..#'),
  Ñ: fila7('#### .... #..# ##.# #.## #..# #..#'),
  P: fila7('###. #..# #..# ###. #... #... #...'),
  Q: fila7('.##. #..# #..# #..# #..# #.## .###'),
  S: fila7('.### #... #... .##. ...# ...# ###.'),
  V: fila7('#...# #...# #...# #...# .#.#. .#.#. ..#..'),
  W: fila7('#...# #...# #...# #.#.# #.#.# ##.## #...#'),
  X: fila7('#..# #..# .##. .##. .##. #..# #..#'),
  Y: fila7('#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'),
  Z: fila7('#### ...# ..#. .##. .#.. #... ####'),
  0: fila7('.##. #..# #..# #..# #..# #..# .##.'),
  1: fila7('.#. ##. .#. .#. .#. .#. ###'),
  2: fila7('.##. #..# ...# ..#. .#.. #... ####'),
  3: fila7('###. ...# ...# .##. ...# ...# ###.'),
  4: fila7('#..# #..# #..# #### ...# ...# ...#'),
  5: fila7('#### #... ###. ...# ...# #..# .##.'),
  6: fila7('.##. #... #... ###. #..# #..# .##.'),
  7: fila7('#### ...# ...# ..#. ..#. .#.. .#..'),
  8: fila7('.##. #..# #..# .##. #..# #..# .##.'),
  9: fila7('.##. #..# #..# .### ...# ...# .##.'),
  '.': fila7('. . . . . . #'),
  ':': fila7('. . # . . # .'),
  '%': fila7('#..# ...# ..#. .##. .#.. #... #..#'),
  '-': fila7('... ... ... ### ... ... ...'),
  '·': fila7('. . . # . . .'),
  '<': fila7('..# ..# .#. #.. .#. ..# ..#'),
  '>': fila7('#.. #.. .#. ..# .#. #.. #..'),
};
const SIN_TILDE: Readonly<Record<string, string>> = { Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U' };
const glifo = (l: string): readonly string[] => LETRAS[SIN_TILDE[l] ?? l] ?? LETRAS['-']!;

export const puntos = glifo;

/** Lo que ocupa un texto, en unidades. */
export const anchoTexto = (t: string): number => [...t].reduce((n, l) => n + (l === ' ' ? 3 : glifo(l)[0]!.length + 1), -1);

/** Escribe con las letras del juego. `u`: lo que mide cada punto. `grueso`: lo que engorda, para bordes. */
export function escribir(ctx: Ctx, t: string, x: number, y: number, u: number, color: string, grueso = 0): void {
  ctx.fillStyle = color;
  let cx = x;
  for (const l of t) {
    if (l === ' ') {
      cx += 3 * u;
      continue;
    }
    const g = glifo(l);
    g.forEach((fila, j) => {
      for (let k = 0; k < fila.length; k++) {
        if (fila[k] !== '#') continue;
        let n = 1;
        while (fila[k + n] === '#') n++;
        ctx.fillRect(cx + k * u - grueso, y + j * u - grueso, n * u + 2 * grueso, u + 2 * grueso);
        k += n;
      }
    });
    if (SIN_TILDE[l]) ctx.fillRect(cx + (g[0]!.length / 2) * u - grueso, y - 2 * u - grueso, u + 2 * grueso, u + 2 * grueso);
    cx += (g[0]!.length + 1) * u;
  }
}

/** Con borde y, debajo, su canto: como letras de verdad. */
export function rotular(ctx: Ctx, t: string, x: number, y: number, u: number, { color, borde, canto, fondo = 0 }: { color: string; borde: string; canto?: string; fondo?: number }): void {
  escribir(ctx, t, x, y + fondo, u, borde, u * 0.75);
  escribir(ctx, t, x, y, u, borde, u * 0.75);
  if (canto) for (let i = Math.ceil(fondo); i > 0; i--) escribir(ctx, t, x, y + i, u, canto);
  escribir(ctx, t, x, y, u, color);
}

// El carro del icono, visto desde arriba y mirando al norte: 12 × 14.
const CARRO = ['....DDDDDDDD....', '..BBDFDDDDFDBB..', '..BBDDDDDDDDBB..', '..BBDDDDDDDDBB..', '...DDGGGGGGDD...', '...DGGGGGGGGD...', '...DAAAAAAAAD...', '...DACCCCCCAD...', '...DACCCCCCAD...', '...DAAAAAAAAD...', '..BBDGGGGGGDBB..', '..BBDDDDDDDDBB..', '..BBDDDDDDDDBB..', '....AAAAAAAA....'];
const TINTA: Readonly<Record<string, string>> = { A: '#880015', B: '#0b0b0b', C: '#ce0000', D: '#ed1c24', F: '#fff3b0', G: '#bfeaff' };
/** Centrado en (0, 0), que es donde se haya puesto el lienzo. */
export function pintarCarro(ctx: Ctx, u: number): void {
  CARRO.forEach((fila, j) => {
    for (let k = 0; k < fila.length; k++) {
      const c = fila[k]!;
      if (c === '.') continue;
      let n = 1;
      while (fila[k + n] === c) n++;
      ctx.fillStyle = TINTA[c]!;
      ctx.fillRect((k - 8) * u, (j - 7) * u, n * u + 0.4, u + 0.4);
      k += n - 1;
    }
  });
}

export const OPCIONES = ['JUGAR', 'CONTINUAR', 'MIS NIVELES', 'OPCIONES', 'CONTROLES'] as const;
export const AUTOR = 'UN JUEGO DE WARLUX';
export const VERSION = 'VERSIÓN 0.1.0';
export const TECLAS: readonly (readonly [string, string])[] = [['FLECHAS', 'CONDUCIR'], ['ESPACIO', 'USAR LO ELEGIDO'], ['1 A 5', 'ELEGIR'], ['M', 'MAPA'], ['ESC', 'PAUSA']];

export interface EstadoMenu {
  elegida: number;
  panel: 'opciones' | 'controles' | null;
  /** Fila elegida del panel. */
  fila: number;
  volumen: number;
  sacudida: boolean;
  /** Segundos desde que se aceptó una opción que sale de la portada, o `null`. */
  sale: number | null;
}

export interface Escena {
  readonly nombre: string;
  readonly idea: string;
  pintar(t: number, dt: number, menu: EstadoMenu): void;
  /** Dónde está cada opción, en px de la página. */
  zonas(): readonly Caja[];
}

export const sigue = (de: number, a: number, dt: number, prisa: number): number => a + (de - a) * Math.exp(-dt * prisa);
/** Siempre el mismo número para la misma semilla, de 0 a 1. */
export const azar = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Lienzo de píxeles gordos: se dibuja en pequeño y se ve ampliado por un número entero. Devuelve su tamaño y su escala. */
export function pixelar(canvas: HTMLCanvasElement, alto: number): { w: number; h: number; s: number } {
  const s = Math.max(1, Math.round(innerHeight / alto));
  const [w, h] = [Math.ceil(innerWidth / s), Math.ceil(innerHeight / s)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  Object.assign(canvas.style, { width: `${w * s}px`, height: `${h * s}px`, imageRendering: 'pixelated' });
  return { w, h, s };
}

/** El contenido de Opciones o de Controles, dentro de `c`. Cada propuesta pone su marco y sus colores. */
export function pintarFilas(ctx: Ctx, m: EstadoMenu, c: Caja, u: number, col: { titulo: string; texto: string; apagado: string; elegido: string }): void {
  const titulo = m.panel === 'opciones' ? 'OPCIONES' : 'CONTROLES';
  escribir(ctx, titulo, Math.round(c.x + (c.w - anchoTexto(titulo) * u * 1.5) / 2), c.y, u * 1.5, col.titulo);
  const alto = 14 * u;
  let y = c.y + 20 * u;
  const derecha = (t: string, color: string): void => escribir(ctx, t, c.x + c.w - anchoTexto(t) * u, y, u, color);
  if (m.panel === 'opciones') {
    const color = (i: number): string => (m.fila === i ? col.elegido : col.texto);
    escribir(ctx, 'VOLUMEN', c.x, y, u, color(0));
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i < m.volumen ? color(0) : col.apagado;
      ctx.fillRect(c.x + c.w - (10 - i) * 5 * u + u, y + (3 - Math.floor(i / 3)) * u, 4 * u, (4 + Math.floor(i / 3)) * u);
    }
    y += alto;
    escribir(ctx, 'SACUDIDA', c.x, y, u, color(1));
    derecha(m.sacudida ? '< SÍ >' : '< NO >', color(1));
    y += alto;
  } else {
    for (const [tecla, que] of TECLAS) {
      escribir(ctx, tecla, c.x, y, u, col.elegido);
      derecha(que, col.texto);
      y += 11 * u;
    }
    y += 3 * u;
  }
  const volver = m.panel === 'opciones' ? m.fila === 2 : true;
  escribir(ctx, volver ? '> VOLVER' : 'VOLVER', Math.round(c.x + (c.w - anchoTexto('> VOLVER') * u) / 2), y + 2 * u, u, volver ? col.elegido : col.texto);
}
