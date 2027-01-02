// Lo que comparten las piezas del mapa del mundo: en qué capa va cada cosa, sus colores y cómo se dibuja y se coloca lo que hay junto a la
// carretera. Todo en px del mapa; `e`, los de pantalla de cada uno.
import type * as Phaser from 'phaser';
import { NODO } from '../nucleo/overworld.ts';

export const CAPA = { mapa: 0, decorado: 0.5, brillo: 0.55, mecanico: 0.6, humo: 0.7, tramo: 1, nodo: 2, marca: 3, flechas: 4, barrera: 5, carro: 6, grua: 7, cable: 7.5 };
export const COLOR = { oro: 0xffd21f, oscuro: 0x1a1208, rojo: 0xb30d17, blanco: 0xf4f4f4, verde: 0x1f9d3a, gris: 0x39434a, polvo: 0xe9d3a4 };
/** De la esquina de un nodo a su centro. */
export const CENTRO = NODO / 2;
/** Lo que no viene de una imagen se dibuja al doble, para que se vea nítido también en una pantalla grande. */
export const DETALLE = 2;

export type Imagen = Phaser.GameObjects.Image;
export interface Lugar2D {
  readonly x: number;
  readonly y: number;
}

export class DecoradoMundo {
  readonly escena: Phaser.Scene;
  /** La escuela de manejo, las tiendas, la casa de la que se sale y quienes están junto a ellas. */
  readonly #piezas: { readonly imagen: Imagen; readonly x: number; readonly y: number; readonly escala: number }[] = [];

  constructor(escena: Phaser.Scene) {
    this.escena = escena;
  }

  capa(profundidad: number): Phaser.GameObjects.Graphics {
    return this.escena.add.graphics().setDepth(profundidad);
  }

  /** Una imagen dibujada aquí, de esas medidas en px del mapa. */
  dibujo(clave: string, ancho: number, alto: number, pintar: (ctx: CanvasRenderingContext2D) => void): Imagen {
    if (!this.escena.textures.exists(clave)) {
      const textura = this.escena.textures.createCanvas(clave, ancho * DETALLE, alto * DETALLE)!;
      const ctx = textura.getContext();
      ctx.scale(DETALLE, DETALLE);
      pintar(ctx);
      textura.refresh();
    }
    return this.escena.add.image(0, 0, clave);
  }

  /** La deja en su sitio, con esa escala respecto a su dibujo. */
  poner(imagen: Imagen, x: number, y: number, escala = 1): void {
    this.#piezas.push({ imagen, x, y, escala: escala / DETALLE });
  }

  /** Cada fotograma, antes de mover lo que se mueva. */
  colocar(e: number): void {
    for (const { imagen, x, y, escala } of this.#piezas) imagen.setPosition(x * e, y * e).setScale(escala * e);
  }
}
