// Niebla en las salidas hacia bloques sin descubrir (plan, 5.9). Solo decide cómo se ve: dónde la hay lo dice `salidasConNiebla`.
//
// Va por debajo de las pistas, así que nunca tapa nada conocido, y todas son iguales: no dice qué hay detrás.
import type * as Phaser from 'phaser';
import { PISTA } from '../nucleo/constantes.ts';
import { OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { GIRO, pintarPista, uniforme, type EstadoBloque } from '../pintor/pintor.ts';
import { NIEBLA } from './ajustes.ts';
import type { Texturas } from './CapaItems.ts';
import { estadoPista, salidasConNiebla } from './vision.ts';

/**
 * Nubes de cada salida, de atrás adelante, en px de mundo: `a` desde el borde hacia fuera, `b` a lo ancho y radio.
 * Las oscuras del fondo se tragan el césped: así se entiende que ahí hay algo y no se sabe qué.
 */
const NUBES = [
  { a: 58, b: -9, r: 40, alfa: 0.75, oscura: true },
  { a: 50, b: 12, r: 34, alfa: 0.75, oscura: true },
  { a: 72, b: -16, r: 26, alfa: 0.45, oscura: false },
  { a: 70, b: 18, r: 27, alfa: 0.5, oscura: false },
  { a: 50, b: -25, r: 24, alfa: 0.75, oscura: false },
  { a: 47, b: 26, r: 23, alfa: 0.75, oscura: false },
  { a: 46, b: 1, r: 25, alfa: 0.7, oscura: false },
  { a: 29, b: -21, r: 17, alfa: 0.55, oscura: false },
  { a: 31, b: 20, r: 18, alfa: 0.55, oscura: false },
] as const;

interface Salida {
  /** Casilla oculta a la que lleva, y lado por el que se sale hacia ella. */
  readonly x: number;
  readonly y: number;
  readonly lado: Lado;
  readonly camino: Phaser.GameObjects.Image;
  readonly nubes: readonly Phaser.GameObjects.Image[];
  /** Ms desde que se descubrió lo que había detrás. `null` mientras siga oculto. */
  disipando: number | null;
}

const suave = (t: number): number => t * t * (3 - 2 * t);
const entre01 = (t: number): number => Math.min(1, Math.max(0, t));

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

  /** Pone niebla en las salidas de ahora y empieza a disipar la de las que ya no lo son. `lado`: tamaño de una casilla, en px. */
  actualizar(estado: SoloLectura<EstadoSim>, lado: number): void {
    const { pistas, en } = this.#laberinto;
    const vistas = new Set<string>();
    if (lado !== this.#lado) for (const [clave, s] of this.#salidas) if (s.disipando !== null) this.#quitar(clave); // su textura es de otro tamaño
    this.#lado = lado;
    for (const { x, y, lado: l, destino } of salidasConNiebla(this.#laberinto, estado)) {
      const [dx, dy] = VECINO[l];
      const clave = `${x},${y},${l}`;
      vistas.add(clave);
      let s = this.#salidas.get(clave);
      if (!s) {
        const imagen = (textura: string): Phaser.GameObjects.Image => this.#escena.add.image(0, 0, textura).setDepth(this.#capas.bajo);
        const camino = imagen('__DEFAULT').setOrigin(0).setDepth(this.#capas.bajo - 0.1);
        const nubes = NUBES.map(({ oscura }, i) => imagen('nube').setTint(oscura ? NIEBLA.fondo : NIEBLA.color).setRotation(i * 2.1));
        s = { x: x + dx, y: y + dy, lado: l, camino, nubes, disipando: null };
        this.#salidas.set(clave, s);
      }
      const brazo = estadoPista(pistas, en, estado, en(x, y)!).brazos[l];
      const { flechas } = pistas[destino]!;
      s.camino.setTexture(this.#camino(brazo, l, flechas.includes(OPUESTO[l]))).setPosition(s.x * lado, s.y * lado);
    }
    for (const [clave, s] of this.#salidas) if (!vistas.has(clave)) s.disipando ??= 0;
  }

  /** `carro`: su centro, en casillas. */
  pintar(carro: { readonly x: number; readonly y: number }, lado: number, delta: number): void {
    this.#t += this.#quieta.matches ? 0 : delta;
    for (const [clave, s] of this.#salidas) {
      if (s.disipando !== null) s.disipando += delta;
      const ido = suave(entre01((s.disipando ?? 0) / NIEBLA.disiparMs));
      if (ido === 1) {
        this.#quitar(clave);
        continue;
      }
      const [dx, dy] = VECINO[s.lado];
      /** Centro del borde por el que se sale, en casillas. */
      const [bx, by] = [s.x + 0.5 - dx / 2, s.y + 0.5 - dy / 2];
      const distancia = Math.hypot(carro.x - bx, carro.y - by) * PISTA;
      const abierta = suave(entre01(1 - distancia / NIEBLA.cerca));
      s.camino.setAlpha(1 - ido);
      s.nubes.forEach((nube, i) => {
        const n = NUBES[i]!;
        // Cada nube va a su aire: ciclos algo distintos para que el conjunto no se repita.
        const fase = (2 * Math.PI * this.#t) / (NIEBLA.cicloMs * (1 + 0.13 * i)) + i * 1.7 + (s.x * 7 + s.y * 3);
        const aparta = abierta * NIEBLA.abre + ido * 22;
        const a = n.a + aparta + Math.sin(fase) * NIEBLA.vaiven;
        const b = n.b * (1 + aparta / 30) + Math.cos(fase * 0.8) * NIEBLA.vaiven;
        nube
          .setPosition((bx + (a * dx - b * dy) / PISTA) * lado, (by + (a * dy + b * dx) / PISTA) * lado)
          .setDisplaySize((2 * n.r * lado * (1 + 0.5 * ido)) / PISTA, (2 * n.r * lado * (1 + 0.5 * ido)) / PISTA)
          .setAlpha(NIEBLA.opacidad * n.alfa * (1 - 0.3 * abierta) * (1 - ido))
          .setDepth(s.disipando === null ? this.#capas.bajo : this.#capas.sobre);
      });
    }
  }

  #quitar(clave: string): void {
    const s = this.#salidas.get(clave)!;
    for (const imagen of [s.camino, ...s.nubes]) imagen.destroy();
    this.#salidas.delete(clave);
  }

  /** El pasillo que sigue más allá del borde y se pierde. Con flecha, su brazo ya está dibujado y continúa tras él. */
  #camino(estado: EstadoBloque, lado: Lado, conFlecha: boolean): string {
    return this.#texturas(`camino:${estado}:${lado}:${conFlecha}`, 1, (ctx, d) => {
      pintarPista(ctx, { tipo: 'pista', brazos: [OPUESTO[lado], lado], flechas: [] }, uniforme(estado), d);
      const [desde, hasta] = conFlecha ? [30, 30 + NIEBLA.tramoFlecha] : [NIEBLA.entero, NIEBLA.largo];
      ctx.save();
      ctx.scale(d.lado / PISTA, d.lado / PISTA);
      ctx.translate(PISTA / 2, PISTA / 2);
      ctx.rotate(GIRO[lado]);
      // Ahora se sale hacia arriba, desde y = 50.
      const mascara = ctx.createLinearGradient(0, PISTA / 2 - desde, 0, PISTA / 2 - hasta);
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
