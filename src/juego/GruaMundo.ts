// La grúa que trae el carro por el mapa tras un GAME OVER (etapa 2, 3.7). Por dónde va lo dice `remolque.ts`.
import type * as Phaser from 'phaser';
import { GRUA, pintarGrua } from '../pintor/grua.ts';
import { CAPA, COLOR, DETALLE, type DecoradoMundo, type Imagen } from './DecoradoMundo.ts';
import type { Remolque } from './remolque.ts';

export class GruaMundo {
  readonly #grua: Imagen;
  /** El cable y el destello de su luz. */
  readonly #cable: Phaser.GameObjects.Graphics;

  constructor(decorado: DecoradoMundo) {
    this.#cable = decorado.capa(CAPA.cable);
    this.#grua = decorado.dibujo('grua', GRUA.ancho, GRUA.alto, pintarGrua).setDepth(CAPA.grua);
  }

  /** `remolque`: `null` cuando ya se ha ido. `t`: ms desde que se ve el mapa. */
  pintar(e: number, t: number, remolque: Remolque | null): void {
    const g = this.#cable.clear();
    this.#grua.setVisible(remolque !== null);
    if (!remolque) return;
    const { x, y, angulo, alfa } = remolque.grua;
    this.#grua.setPosition(x * e, y * e).setScale(e / DETALLE).setRotation(angulo).setAlpha(alfa);
    /** Punto a `d` px por delante de una pieza, y a `lado` a su derecha. */
    const desde = (p: { readonly x: number; readonly y: number }, a: number, d: number, lado = 0): [number, number] => [(p.x + Math.sin(a) * d + Math.cos(a) * lado) * e, (p.y - Math.cos(a) * d + Math.sin(a) * lado) * e];
    if (!remolque.entregado) {
      const punta = desde({ x, y }, angulo, -GRUA.punta);
      for (const [ancho, color] of [[3.4, COLOR.oscuro], [1.5, 0xcfd6da]] as const) {
        g.lineStyle(ancho * e, color);
        for (const lado of [-9, 9]) g.lineBetween(...punta, ...desde(remolque.carro, remolque.carro.angulo, 31, lado));
      }
    }
    const brillo = 0.16 + 0.12 * Math.sin(t / 130);
    for (const radio of [22, 13]) g.fillStyle(0xffb02e, brillo * alfa).fillCircle(...desde({ x, y }, angulo, GRUA.luz - 7), radio * e);
  }
}
