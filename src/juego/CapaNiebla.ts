// Lo que se ve al atravesar el borde hacia un bloque sin descubrir (plan, 5.9): un humo tenue bajo el carro, para que no
// parezca flotar. Sin el carro ahí no hay nada: solo el degradado con el que acaba la pista, que lo pinta la escena.
//
// Nunca dibuja nada de lo que hay detrás, y en cuanto se descubre pasa por debajo de las pistas: la nueva sale entera.
import type * as Phaser from 'phaser';
import { CARRO, MARGEN_PASILLO, PISTA } from '../nucleo/constantes.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { EN_PRUEBA, NIEBLA } from './ajustes.ts';
import { salidasConNiebla, trasFlecha } from './vision.ts';

interface Nube {
  /** Px de mundo desde donde acaba el camino hacia fuera, y a lo ancho. */
  readonly a: number;
  readonly b: number;
  /** Radio en cada sentido. */
  readonly ra: number;
  readonly rb: number;
  readonly alfa: number;
}

/** Banco bajo y ancho a caballo del borde: tapa la costura entre lo conocido y lo que no. */
const BANCO: readonly Nube[] = [
  { a: -1, b: 0, ra: 13, rb: 27, alfa: 1 },
  { a: 4, b: -17, ra: 11, rb: 18, alfa: 0.9 },
  { a: 3, b: 17, ra: 11, rb: 18, alfa: 0.9 },
  { a: -7, b: -9, ra: 9, rb: 16, alfa: 0.7 },
  { a: -6, b: 11, ra: 9, rb: 15, alfa: 0.7 },
  { a: 9, b: 1, ra: 10, rb: 20, alfa: 0.7 },
];
/** El banco se ve algo más que el humo anterior, con la misma fuerza en el panel. */
const FUERZA_BANCO = 1.45;

/** Humo anterior: queda sobre todo más allá del borde. */
const NUBES: readonly Nube[] = [
  { a: 3, b: 0, ra: 24, rb: 24, alfa: 1 },
  { a: 12, b: -13, ra: 20, rb: 20, alfa: 0.9 },
  { a: 13, b: 14, ra: 19, rb: 19, alfa: 0.9 },
  { a: 25, b: 2, ra: 19, rb: 19, alfa: 0.75 },
  { a: 2, b: -22, ra: 13, rb: 13, alfa: 0.6 },
  { a: 3, b: 22, ra: 13, rb: 13, alfa: 0.6 },
];

interface Salida {
  /** Casilla oculta a la que lleva, y lado por el que se sale hacia ella. */
  readonly x: number;
  readonly y: number;
  readonly lado: Lado;
  /** Px de la casilla oculta que ya se ven: el brazo de una flecha. */
  readonly visto: number;
  readonly nubes: readonly Phaser.GameObjects.Image[];
  /** De 0 a 1: cuánto se ve. */
  presencia: number;
  /** Se ha descubierto lo que había detrás. */
  abierta: boolean;
}

const suave = (t: number): number => t * t * (3 - 2 * t);

/** `true` si el carro está cruzando el final del camino. `x`, `y`: su centro respecto al del borde de la casilla oculta, en casillas. */
export function atraviesa(x: number, y: number, lado: Lado, visto: number): boolean {
  const [dx, dy] = VECINO[lado];
  const avance = (x * dx + y * dy) * PISTA - visto;
  const desvio = Math.abs(x * dy - y * dx) * PISTA;
  return avance + CARRO / 2 > -NIEBLA.antes && avance < PISTA / 2 && desvio < MARGEN_PASILLO;
}

export class CapaNiebla {
  readonly #escena: Phaser.Scene;
  readonly #laberinto: Laberinto;
  /** `bajo`: por debajo de las pistas. `sobre`: por encima de ellas, pero no de items ni carro. */
  readonly #capas: { readonly bajo: number; readonly sobre: number };
  readonly #salidas = new Map<string, Salida>();
  readonly #quieta = window.matchMedia('(prefers-reduced-motion: reduce)');
  #t = 0;

  constructor(escena: Phaser.Scene, laberinto: Laberinto, capas: { readonly bajo: number; readonly sobre: number }) {
    this.#escena = escena;
    this.#laberinto = laberinto;
    this.#capas = capas;
    if (!escena.textures.exists('nube')) crearTexturaNube(escena);
  }

  limpiar(): void {
    for (const clave of [...this.#salidas.keys()]) this.#quitar(clave);
  }

  /** Prepara las salidas de ahora y empieza a disipar las que ya no lo son. */
  actualizar(estado: SoloLectura<EstadoSim>): void {
    const vistas = new Set<string>();
    for (const salida of salidasConNiebla(this.#laberinto, estado)) {
      const { x, y, lado: l } = salida;
      const [dx, dy] = VECINO[l];
      const clave = `${x},${y},${l}`;
      vistas.add(clave);
      if (this.#salidas.has(clave)) continue;
      const nubes = NUBES.map((_, i) => this.#escena.add.image(0, 0, 'nube').setVisible(false).setTint(NIEBLA.color).setFlip(i % 2 === 1, i % 3 === 1));
      const visto = trasFlecha(this.#laberinto, salida) ? MARGEN_PASILLO : 0;
      this.#salidas.set(clave, { x: x + dx, y: y + dy, lado: l, visto, nubes, presencia: 0, abierta: false });
    }
    for (const [clave, s] of this.#salidas) if (!vistas.has(clave)) s.abierta = true;
  }

  /** `carro`: su centro, en casillas, o `null` si no rueda. */
  pintar(carro: { readonly x: number; readonly y: number } | null, lado: number, delta: number): void {
    this.#t += this.#quieta.matches ? 0 : delta;
    const nuevo = EN_PRUEBA.humoNuevo >= 0.5;
    const forma = nuevo ? BANCO : NUBES;
    const fuerza = EN_PRUEBA.humo * (nuevo ? FUERZA_BANCO : 1);
    for (const [clave, s] of this.#salidas) {
      const [dx, dy] = VECINO[s.lado];
      /** Centro del borde por el que se sale, en casillas. */
      const [bx, by] = [s.x + 0.5 - dx / 2, s.y + 0.5 - dy / 2];
      const cruza = !s.abierta && carro !== null && atraviesa(carro.x - bx, carro.y - by, s.lado, s.visto);
      const ms = cruza ? NIEBLA.entradaMs : s.abierta ? NIEBLA.disiparMs : NIEBLA.salidaMs;
      s.presencia = Math.min(1, Math.max(0, s.presencia + (cruza ? delta : -delta) / ms));
      if (s.abierta && s.presencia === 0) {
        this.#quitar(clave);
        continue;
      }
      const visible = s.presencia > 0;
      const alfa = suave(s.presencia);
      s.nubes.forEach((nube, i) => {
        nube.setVisible(visible);
        if (!visible) return;
        const n = forma[i]!;
        // Cada nube va a su aire: ciclos algo distintos para que el conjunto no se repita.
        const fase = (2 * Math.PI * this.#t) / (NIEBLA.cicloMs * (1 + 0.13 * i)) + i * 1.7 + (s.x * 7 + s.y * 3);
        const aparta = s.abierta ? (1 - alfa) * 18 : 0;
        const a = s.visto + n.a + aparta + (Math.sin(fase) * NIEBLA.vaiven * n.ra) / n.rb;
        const b = n.b * (1 + aparta / 30) + Math.cos(fase * 0.8) * NIEBLA.vaiven;
        nube
          .setPosition((bx + (a * dx - b * dy) / PISTA) * lado, (by + (a * dy + b * dx) / PISTA) * lado)
          .setDisplaySize((2 * (dx ? n.ra : n.rb) * lado) / PISTA, (2 * (dx ? n.rb : n.ra) * lado) / PISTA)
          .setDepth(nuevo && !s.abierta ? this.#capas.sobre : this.#capas.bajo)
          .setAlpha(Math.min(1, fuerza * n.alfa * alfa));
      });
    }
  }

  #quitar(clave: string): void {
    const s = this.#salidas.get(clave)!;
    for (const nube of s.nubes) nube.destroy();
    this.#salidas.delete(clave);
  }
}

/** Mancha blanca de borde difuso y algo irregular. */
function crearTexturaNube(escena: Phaser.Scene): void {
  const LADO = 128;
  const textura = escena.textures.createCanvas('nube', LADO, LADO)!;
  const ctx = textura.getContext();
  for (const [x, y, r] of [[64, 64, 62], [48, 54, 40], [80, 58, 38], [62, 84, 38]] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#ffffff99');
    g.addColorStop(0.5, '#ffffff55');
    g.addColorStop(1, '#ffffff00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LADO, LADO);
  }
  textura.refresh();
}
