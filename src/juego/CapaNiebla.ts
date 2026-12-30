// Lo que se ve al atravesar el borde hacia un bloque sin descubrir (plan, 5.9): el camino sigue un poco más y se pierde en
// un humo tenue. Sin el carro ahí no hay nada: solo el degradado con el que acaba la pista, que lo pinta la escena.
//
// Va por debajo de las pistas, así que nunca tapa nada conocido, y es igual en todos los bordes: no dice qué hay detrás.
import type * as Phaser from 'phaser';
import { CARRO, MARGEN_PASILLO, PISTA } from '../nucleo/constantes.ts';
import { OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { GIRO, pintarPista, uniforme, type EstadoBloque } from '../pintor/pintor.ts';
import { EN_PRUEBA, NIEBLA } from './ajustes.ts';
import type { Texturas } from './CapaItems.ts';
import { estadoPista, salidasConNiebla, trasFlecha } from './vision.ts';

/** Nubes, en px de mundo: `a` desde donde acaba el camino hacia fuera, `b` a lo ancho y radio. */
const NUBES = [
  { a: 52, b: -9, r: 25, alfa: 1 },
  { a: 48, b: 13, r: 24, alfa: 1 },
  { a: 34, b: -22, r: 19, alfa: 0.9 },
  { a: 32, b: 23, r: 18, alfa: 0.9 },
  { a: 35, b: 1, r: 20, alfa: 0.8 },
  { a: 14, b: -23, r: 13, alfa: 0.6 },
  { a: 15, b: 22, r: 14, alfa: 0.6 },
] as const;

interface Salida {
  /** Casilla oculta a la que lleva, y lado por el que se sale hacia ella. */
  readonly x: number;
  readonly y: number;
  readonly lado: Lado;
  /** Px de la casilla oculta que ya se ven: el brazo de una flecha. */
  readonly visto: number;
  /** Tapa el degradado de la pista conocida y sigue por la oculta. */
  readonly camino: readonly [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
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
  readonly #texturas: Texturas;
  /** `bajo`: por debajo de las pistas. `sobre`: mientras se disipa, por encima de ellas. */
  readonly #capas: { readonly bajo: number; readonly sobre: number };
  readonly #salidas = new Map<string, Salida>();
  readonly #quieta = window.matchMedia('(prefers-reduced-motion: reduce)');
  #t = 0;
  #lado = 0;

  constructor(escena: Phaser.Scene, laberinto: Laberinto, texturas: Texturas, capas: { readonly bajo: number; readonly sobre: number }) {
    this.#escena = escena;
    this.#laberinto = laberinto;
    this.#texturas = texturas;
    this.#capas = capas;
    if (!escena.textures.exists('nube')) crearTexturaNube(escena);
  }

  limpiar(): void {
    for (const clave of [...this.#salidas.keys()]) this.#quitar(clave);
  }

  /** Prepara las salidas de ahora y empieza a disipar las que ya no lo son. `lado`: tamaño de una casilla, en px. */
  actualizar(estado: SoloLectura<EstadoSim>, lado: number): void {
    const { pistas, en } = this.#laberinto;
    const vistas = new Set<string>();
    if (lado !== this.#lado) for (const [clave, s] of this.#salidas) if (s.abierta) this.#quitar(clave); // su textura es de otro tamaño
    this.#lado = lado;
    for (const salida of salidasConNiebla(this.#laberinto, estado)) {
      const { x, y, lado: l } = salida;
      const [dx, dy] = VECINO[l];
      const clave = `${x},${y},${l}`;
      vistas.add(clave);
      let s = this.#salidas.get(clave);
      if (!s) {
        const imagen = (textura: string): Phaser.GameObjects.Image => this.#escena.add.image(0, 0, textura).setDepth(this.#capas.bajo).setVisible(false);
        const tramo = () => imagen('__DEFAULT').setOrigin(0).setDepth(this.#capas.bajo - 0.1);
        const nubes = NUBES.map((_, i) => imagen('nube').setTint(NIEBLA.color).setRotation(i * 2.1));
        const visto = trasFlecha(this.#laberinto, salida) ? MARGEN_PASILLO : 0;
        s = { x: x + dx, y: y + dy, lado: l, visto, camino: [tramo(), tramo()], nubes, presencia: 0, abierta: false };
        this.#salidas.set(clave, s);
      }
      const brazo = estadoPista(pistas, en, estado, en(x, y)!).brazos[l];
      s.camino[0].setTexture(this.#final(brazo, l)).setPosition(x * lado, y * lado);
      s.camino[1].setTexture(this.#camino(brazo, l, s.visto)).setPosition(s.x * lado, s.y * lado);
    }
    for (const [clave, s] of this.#salidas) if (!vistas.has(clave)) s.abierta = true;
  }

  /** `carro`: su centro, en casillas, o `null` si no rueda. */
  pintar(carro: { readonly x: number; readonly y: number } | null, lado: number, delta: number): void {
    this.#t += this.#quieta.matches ? 0 : delta;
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
      for (const tramo of s.camino) tramo.setVisible(visible).setAlpha(alfa);
      s.nubes.forEach((nube, i) => {
        nube.setVisible(visible);
        if (!visible) return;
        const n = NUBES[i]!;
        // Cada nube va a su aire: ciclos algo distintos para que el conjunto no se repita.
        const fase = (2 * Math.PI * this.#t) / (NIEBLA.cicloMs * (1 + 0.13 * i)) + i * 1.7 + (s.x * 7 + s.y * 3);
        const aparta = s.abierta ? (1 - alfa) * 18 : 0;
        const a = s.visto + n.a + aparta + Math.sin(fase) * NIEBLA.vaiven;
        const b = n.b * (1 + aparta / 30) + Math.cos(fase * 0.8) * NIEBLA.vaiven;
        nube
          .setPosition((bx + (a * dx - b * dy) / PISTA) * lado, (by + (a * dy + b * dx) / PISTA) * lado)
          .setDisplaySize((2 * n.r * lado) / PISTA, (2 * n.r * lado) / PISTA)
          .setAlpha(EN_PRUEBA.humo * n.alfa * alfa)
          .setDepth(s.abierta ? this.#capas.sobre : this.#capas.bajo);
      });
    }
  }

  #quitar(clave: string): void {
    const s = this.#salidas.get(clave)!;
    for (const imagen of [...s.camino, ...s.nubes]) imagen.destroy();
    this.#salidas.delete(clave);
  }

  /** El brazo de la pista conocida, entero. */
  #final(estado: EstadoBloque, lado: Lado): string {
    return this.#texturas(`final:${estado}:${lado}`, 1, (ctx, d) => {
      pintarPista(ctx, { tipo: 'pista', brazos: [lado], flechas: [] }, { ...uniforme(estado), centro: 'oculto' }, d);
    });
  }

  /** El pasillo que sigue por la casilla oculta y se pierde. */
  #camino(estado: EstadoBloque, lado: Lado, visto: number): string {
    return this.#texturas(`camino:${estado}:${lado}:${visto}`, 1, (ctx, d) => {
      pintarPista(ctx, { tipo: 'pista', brazos: [OPUESTO[lado], lado], flechas: [] }, uniforme(estado), d);
      ctx.save();
      ctx.scale(d.lado / PISTA, d.lado / PISTA);
      ctx.translate(PISTA / 2, PISTA / 2);
      ctx.rotate(GIRO[lado]);
      // Ahora se sale hacia arriba, desde y = 50.
      const mascara = ctx.createLinearGradient(0, PISTA / 2 - visto - NIEBLA.entero, 0, PISTA / 2 - visto - NIEBLA.largo);
      mascara.addColorStop(0, '#000');
      mascara.addColorStop(1, '#0000');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = mascara;
      ctx.fillRect(-PISTA, -PISTA, 2 * PISTA, 2 * PISTA);
      ctx.restore();
    });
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
