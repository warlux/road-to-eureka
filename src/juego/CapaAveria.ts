// El coche averiado tras una explosión (plan, 5.9): cae de la sacudida, arde un poco y humea mientras el círculo se cierra. Todo sale de los ms que
// lleva, así que se detiene con la pausa.
import type * as Phaser from 'phaser';
import { LADO_AVERIADO, pintarAveriado } from '../pintor/averiado.ts';
import { crearManchas, ruido, Sellos } from './Sellos.ts';

/** Px de su textura por px de mundo. */
const DETALLE = 8;
/** Dónde arde, en casillas desde su centro. */
const FUEGOS = [[-0.01, -0.015, 1], [0.075, 0.05, 0.7], [-0.045, 0.07, 0.55]] as const;
/** Lo que tarda en caer al suelo, lo que arde y cada cuánto sale una bocanada de humo y cuánto dura. */
const TIEMPO = { caeMs: 190, ardeMs: 2100, bocanadaMs: 95, humoMs: 1250 } as const;

export class CapaAveria {
  readonly #escena: Phaser.Scene;
  readonly #imagen: Phaser.GameObjects.Image;
  readonly #sellos: Sellos;
  readonly #capa: number;

  constructor(escena: Phaser.Scene, capa: number) {
    crearManchas(escena);
    this.#escena = escena;
    this.#capa = capa;
    this.#imagen = escena.add.image(0, 0, '__DEFAULT').setDepth(capa).setVisible(false);
    this.#sellos = new Sellos(escena);
  }

  limpiar(): void {
    this.#imagen.setVisible(false);
    this.#sellos.limpiar();
  }

  /** `t`: ms desde que estalló. `coche`: la textura del que llevaba. `escala`: px de pantalla por px de mundo. `lado`: los de una casilla. */
  pintar(t: number, coche: string, x: number, y: number, giro: number, escala: number, lado: number, quieto: boolean): void {
    const clave = `averiado-${coche}`;
    if (!this.#escena.textures.exists(clave)) {
      const textura = this.#escena.textures.createCanvas(clave, LADO_AVERIADO * DETALLE, LADO_AVERIADO * DETALLE)!;
      pintarAveriado(textura.getContext(), this.#escena.textures.get(coche).getSourceImage() as HTMLImageElement, DETALLE);
      textura.refresh();
    }
    // Salta con la explosión y cae torcido.
    const cae = quieto ? 1 : Math.min(1, t / TIEMPO.caeMs);
    const alto = Math.sin(Math.PI * Math.min(1, cae * 0.9 + 0.1)) * 0.28;
    this.#imagen.setTexture(clave).setVisible(true).setPosition(x, y - alto * 0.3 * lado).setScale((escala / DETALLE) * (1 + alto)).setRotation(giro + 0.22 * cae);

    this.#sellos.empezar();
    const capa = this.#capa + 0.1;
    for (let i = 0; i * TIEMPO.bocanadaMs < t; i++) {
      const v = (t - i * TIEMPO.bocanadaMs) / TIEMPO.humoMs;
      if (v >= 1) continue;
      const [dx, dy] = [(ruido(i, 3) - 0.5) * 0.1, (ruido(i, 8) - 0.5) * 0.08];
      this.#sellos.poner(capa, i % 2 ? 'humo0' : 'humo1', x + (dx + (ruido(i, 5) - 0.35) * 0.22 * v) * lado, y + (dy - 0.05 - 0.5 * v) * lado, (0.045 + 0.16 * v) * lado, {
        color: 0x3b3430, alfa: 0.5 * Math.min(1, v * 6) * (1 - v), giro: ruido(i, 9) * 6 + v,
      });
    }
    const queda = Math.max(0, 1 - t / TIEMPO.ardeMs);
    for (const [n, [dx, dy, parte]] of FUEGOS.entries()) {
      // Lenguas que crecen y se encogen sin prisa, no un parpadeo.
      const late = quieto ? 1 : 0.85 + 0.15 * Math.sin(t / 95 + n * 2.1);
      const r = 0.06 * parte * late * Math.sqrt(queda) * lado;
      this.#sellos.poner(capa + 0.05, 'llama0', x + dx * lado, y + dy * lado, 1.5 * r, { color: 0xe2480f, alfa: 0.9 * queda, giro: n });
      this.#sellos.poner(capa + 0.05, 'llama1', x + dx * lado, y + (dy - 0.012) * lado, r, { color: 0xff9a24, alfa: queda, giro: -n });
      this.#sellos.poner(capa + 0.05, 'suave', x + dx * lado, y + (dy - 0.01) * lado, 0.75 * r, { color: 0xfff0a0, alfa: queda });
    }
    this.#sellos.terminar();
  }
}
