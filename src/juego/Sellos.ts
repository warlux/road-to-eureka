// Fuego, humo, sombras y brillos sin bordes (plan, T5.6). Son unas pocas manchas blancas y difusas, hechas por código, que se
// tiñen y se estampan muchas veces en cada fotograma. Quien estampa no guarda nada: así todo sale del estado.
import * as Phaser from 'phaser';

/**
 * `sombra`: disco lleno que se difumina justo en el canto. `suave`: solo brillo, sin canto. `llama` y `humo`: grumos
 * irregulares. `mancha`: quemadura en el suelo.
 */
export type Mancha = 'sombra' | 'suave' | 'llama0' | 'llama1' | 'llama2' | 'humo0' | 'humo1' | 'mancha';

/** Medio lado de cada textura, en px. */
const R = 64;

/** Siempre el mismo número de 0 a 1 para los mismos datos: el fuego se mueve sin depender del azar. */
export const ruido = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function disco(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, paradas: readonly (readonly [number, number])[]): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [donde, alfa] of paradas) g.addColorStop(donde, `rgba(255, 255, 255, ${alfa})`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/** Un cuerpo central y grumos alrededor. `canto`: dónde empieza a deshacerse cada uno, de 0 a 1. */
function grumos(ctx: CanvasRenderingContext2D, semilla: number, cuantos: number, canto: number, fuerza: number): void {
  disco(ctx, R, R, R * 0.74, [[0, fuerza], [canto, fuerza], [1, 0]]);
  for (let i = 0; i < cuantos; i++) {
    const a = (2 * Math.PI * (i + 0.7 * ruido(semilla, i))) / cuantos;
    const r = R * (0.24 + 0.22 * ruido(i, semilla));
    const d = Math.min(R - r, R * (0.46 + 0.2 * ruido(semilla + i, 5)));
    disco(ctx, R + Math.cos(a) * d, R + Math.sin(a) * d, r, [[0, fuerza], [canto, fuerza * 0.9], [1, 0]]);
  }
}

const PINTAR: Readonly<Record<Mancha, (ctx: CanvasRenderingContext2D) => void>> = {
  sombra: (ctx) => disco(ctx, R, R, R, [[0, 1], [0.72, 0.92], [0.9, 0.55], [1, 0]]),
  suave: (ctx) => disco(ctx, R, R, R, [[0, 1], [0.25, 0.72], [0.55, 0.25], [0.8, 0.06], [1, 0]]),
  llama0: (ctx) => grumos(ctx, 3, 9, 0.55, 1),
  llama1: (ctx) => grumos(ctx, 11, 7, 0.5, 1),
  llama2: (ctx) => grumos(ctx, 29, 11, 0.6, 1),
  humo0: (ctx) => grumos(ctx, 41, 8, 0.15, 0.6),
  humo1: (ctx) => grumos(ctx, 53, 10, 0.1, 0.55),
  mancha: (ctx) => {
    grumos(ctx, 71, 13, 0.3, 0.75);
    // Salpicaduras hacia fuera.
    for (let i = 0; i < 16; i++) {
      const a = 2 * Math.PI * ruido(7, i);
      const d = R * (0.7 + 0.22 * ruido(i, 7));
      disco(ctx, R + Math.cos(a) * d, R + Math.sin(a) * d, R * (0.03 + 0.05 * ruido(i, 19)), [[0, 0.7], [0.5, 0.6], [1, 0]]);
    }
  },
};

export const claveMancha = (mancha: Mancha): string => `mancha-${mancha}`;

export function crearManchas(escena: Phaser.Scene): void {
  for (const mancha of Object.keys(PINTAR) as Mancha[]) {
    if (escena.textures.exists(claveMancha(mancha))) continue;
    const textura = escena.textures.createCanvas(claveMancha(mancha), 2 * R, 2 * R)!;
    PINTAR[mancha](textura.getContext());
    textura.refresh();
  }
}

export interface Estampa {
  readonly color: number;
  readonly alfa: number;
  readonly giro?: number;
  /** Alto respecto al ancho. */
  readonly achatado?: number;
}

export class Sellos {
  readonly #escena: Phaser.Scene;
  readonly #imagenes: Phaser.GameObjects.Image[] = [];
  #usadas = 0;

  constructor(escena: Phaser.Scene) {
    this.#escena = escena;
  }

  empezar(): void {
    this.#usadas = 0;
  }

  /** Centro y radio en px. Con la misma capa, lo último va encima. */
  poner(capa: number, mancha: Mancha, x: number, y: number, radio: number, { color, alfa, giro = 0, achatado = 1 }: Estampa): void {
    if (alfa <= 0.004 || radio <= 0) return;
    let imagen = this.#imagenes[this.#usadas];
    if (!imagen) this.#imagenes.push((imagen = this.#escena.add.image(0, 0, claveMancha(mancha))));
    imagen
      .setTexture(claveMancha(mancha)).setVisible(true).setPosition(x, y).setScale(radio / R, (radio * achatado) / R).setRotation(giro)
      .setTint(color).setAlpha(Math.min(1, alfa)).setDepth(capa + this.#usadas * 1e-5);
    this.#usadas++;
  }

  /** Esconde las que han sobrado del fotograma anterior. */
  terminar(): void {
    for (let i = this.#usadas; i < this.#imagenes.length && this.#imagenes[i]!.visible; i++) this.#imagenes[i]!.setVisible(false);
  }

  limpiar(): void {
    this.empezar();
    this.terminar();
  }
}
