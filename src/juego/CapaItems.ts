// Dibujo de los items sobre las pistas (plan, T4.1 y 9.2).
import type * as Phaser from 'phaser';
import { ITEMS } from '../nucleo/items.ts';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { CONTORNO_ITEM, DESCUBRIR_MS, ITEM_APAGADO } from './ajustes.ts';
import { IMAGENES_ITEMS, type DibujoItem } from './imagenesItems.ts';
import { estadoBloque } from './vision.ts';

/** Da la clave de una textura de una casilla, creándola con `pintar` si no existe. */
export type Texturas = (clave: string, casillas: number, pintar: (ctx: CanvasRenderingContext2D) => void) => string;

const claveImagen = (dibujo: DibujoItem): string => `item-${dibujo}`;

/** Dibujo que corresponde a la pista `i`, o `null` si no hay nada que ver en ella. */
export function dibujoDe(pistas: readonly PistaNivel[], estado: SoloLectura<EstadoSim>, i: number): DibujoItem | null {
  const { bloque, item } = pistas[i]!;
  const gastado = estado.itemsGastados[i];
  if (!item || gastado === 'destruido' || estadoBloque(estado, bloque) === 'oculto') return null;
  if (gastado && !ITEMS[item].permanente) return null;
  if (item === 'peaje' && gastado) return 'peajePagado';
  return item in IMAGENES_ITEMS ? (item as DibujoItem) : null;
}

/** Imagen ampliada con un contorno oscuro: así se distingue sobre el verde y sobre el amarillo. */
function conContorno(imagen: CanvasImageSource): HTMLCanvasElement {
  const AMPLIACION = 4; // sin suavizar, para que los píxeles sigan nítidos al ajustarla luego a la casilla
  const lienzo = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 100 * AMPLIACION;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    return [canvas, ctx];
  };
  const [silueta, s] = lienzo();
  s.drawImage(imagen, 0, 0, silueta.width, silueta.height);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = CONTORNO_ITEM.color;
  s.fillRect(0, 0, silueta.width, silueta.height);
  const [salida, ctx] = lienzo();
  const r = CONTORNO_ITEM.grosor * AMPLIACION;
  for (let a = 0; a < 16; a++) ctx.drawImage(silueta, r * Math.cos((a * Math.PI) / 8), r * Math.sin((a * Math.PI) / 8));
  ctx.drawImage(imagen, 0, 0, salida.width, salida.height);
  return salida;
}

export class CapaItems {
  readonly #escena: Phaser.Scene;
  readonly #pistas: readonly PistaNivel[];
  readonly #texturas: Texturas;
  readonly #capa: number;
  readonly #imagenes = new Map<number, Phaser.GameObjects.Image>();
  readonly #contornos = new Map<DibujoItem, HTMLCanvasElement>();
  #lado = 0;

  static cargar(escena: Phaser.Scene): void {
    for (const [dibujo, ruta] of Object.entries(IMAGENES_ITEMS)) escena.load.image(claveImagen(dibujo as DibujoItem), ruta);
  }

  constructor(escena: Phaser.Scene, pistas: readonly PistaNivel[], texturas: Texturas, capa: number) {
    this.#escena = escena;
    this.#pistas = pistas;
    this.#texturas = texturas;
    this.#capa = capa;
    pistas.forEach((p, i) => {
      if (p.item && p.item in IMAGENES_ITEMS) this.#imagenes.set(i, this.#nueva(capa).setVisible(false));
    });
  }

  /** Coloca cada item según el estado de su bloque. Con `aparecer`, los nuevos surgen a la vez que su pista. */
  pintar(estado: SoloLectura<EstadoSim>, lado: number, aparecer: boolean): void {
    this.#lado = lado;
    for (const [i, imagen] of this.#imagenes) {
      const p = this.#pistas[i]!;
      const dibujo = dibujoDe(this.#pistas, estado, i);
      const nuevo = aparecer && !imagen.visible;
      imagen.setVisible(dibujo !== null);
      if (!dibujo) continue;
      const encendido = estadoBloque(estado, p.bloque) === 'activo';
      imagen
        .setTexture(this.#textura(dibujo))
        .setPosition((p.x + 0.5) * lado, (p.y + 0.5) * lado)
        .setTint(encendido ? 0xffffff : ITEM_APAGADO.tinte)
        .setAlpha(encendido ? 1 : ITEM_APAGADO.opacidad);
      if (nuevo) this.#escena.tweens.add({ targets: imagen, alpha: { from: 0, to: imagen.alpha }, duration: DESCUBRIR_MS });
    }
  }

  /** El item sube y se desvanece. `x`, `y`: su centro, en casillas. */
  recogido(dibujo: DibujoItem, x: number, y: number): void {
    const imagen = this.#nueva(this.#capa + 0.5, dibujo).setPosition(x * this.#lado, y * this.#lado);
    this.#escena.tweens.add({
      targets: imagen,
      y: imagen.y - 0.35 * this.#lado,
      scale: 1.35,
      alpha: 0,
      ease: 'Quad.easeOut',
      duration: 350,
      onComplete: () => imagen.destroy(),
    });
  }

  /** El item salta en pedazos. */
  roto(dibujo: DibujoItem, x: number, y: number): void {
    const lado = this.#lado;
    const N = 4;
    for (let f = 0; f < N; f++) {
      for (let c = 0; c < N; c++) {
        // Del centro de la casilla: de 10 a 90, donde está el dibujo de todos los obstáculos.
        const trozo = (0.8 * lado) / N;
        const [dx, dy] = [(c - (N - 1) / 2) / N, (f - (N - 1) / 2) / N];
        const imagen = this.#nueva(this.#capa + 0.5, dibujo).setPosition(x * lado, y * lado);
        imagen.setCrop(0.1 * lado + c * trozo, 0.1 * lado + f * trozo, trozo, trozo);
        this.#escena.tweens.add({
          targets: imagen,
          x: imagen.x + dx * lado,
          y: imagen.y + dy * lado,
          alpha: { from: 1, to: 0 },
          ease: 'Quad.easeOut',
          duration: 450,
          onComplete: () => imagen.destroy(),
        });
      }
    }
  }

  #nueva(capa: number, dibujo?: DibujoItem): Phaser.GameObjects.Image {
    return this.#escena.add.image(0, 0, dibujo ? this.#textura(dibujo) : '__DEFAULT').setDepth(capa);
  }

  #textura(dibujo: DibujoItem): string {
    return this.#texturas(claveImagen(dibujo), 1, (ctx) => {
      let contorno = this.#contornos.get(dibujo);
      if (!contorno) {
        contorno = conContorno(this.#escena.textures.get(claveImagen(dibujo)).getSourceImage() as HTMLImageElement);
        this.#contornos.set(dibujo, contorno);
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(contorno, 0, 0, this.#lado, this.#lado);
    });
  }
}
