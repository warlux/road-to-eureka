// Compuertas de la arena de un jefe (plan, 5.14). Abiertas se ven sus postes, su carril y sus luces: se sospecha algo.
import type * as Phaser from 'phaser';
import { GROSOR_COMPUERTA, MARGEN_PASILLO, PASILLO, PISTA } from '../nucleo/constantes.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { compuertaCerrada, type Laberinto } from '../nucleo/sim/laberinto.ts';
import type { Lado } from '../nucleo/pistas.ts';
import { COMPUERTA_VISTA } from './ajustes.ts';
import { estadoBloque } from './vision.ts';

const { hoja, raya, canto, poste, luz } = COMPUERTA_VISTA;
/** Lo que mide un poste a lo largo del borde, en px de mundo. */
const POSTE = 8;
const RAYAS = 5;

export class CapaCompuertas {
  readonly #laberinto: Laberinto;
  readonly #dibujo: Phaser.GameObjects.Graphics;
  /** Cuánto se ha cerrado cada una, de 0 a 1. */
  readonly #cierre: number[];

  constructor(escena: Phaser.Scene, laberinto: Laberinto, capa: number) {
    this.#laberinto = laberinto;
    this.#dibujo = escena.add.graphics().setDepth(capa);
    this.#cierre = laberinto.compuertas.map(() => 0);
  }

  limpiar(): void {
    this.#cierre.fill(0);
  }

  pintar(estado: SoloLectura<EstadoSim>, lado: number, delta: number): void {
    this.#dibujo.clear();
    this.#laberinto.compuertas.forEach(({ pista, lado: l }, i) => {
      const cerrada = compuertaCerrada(estado, pista, l);
      const paso = delta / (cerrada ? COMPUERTA_VISTA.cierraMs : COMPUERTA_VISTA.abreMs);
      this.#cierre[i] = Math.min(1, Math.max(0, this.#cierre[i]! + (cerrada ? paso : -paso)));
      const p = this.#laberinto.pistas[pista]!;
      if (estadoBloque(estado, p.bloque) === 'oculto') return;
      const vencida = !estado.jefes.some((j) => this.#laberinto.pistas[j.casa]!.bloque === p.bloque);
      this.#una(p.x, p.y, l, this.#cierre[i]!, cerrada ? luz.cerrada : vencida ? luz.vencida : luz.abierta, lado / PISTA);
    });
  }

  /** `t`: de abierta, 0, a cerrada, 1. */
  #una(px: number, py: number, l: Lado, t: number, colorLuz: number, e: number): void {
    const g = this.#dibujo;
    const horizontal = l === 'N' || l === 'S';
    /** `a`: a lo largo del borde; `b`: hacia dentro de la pista. En px de mundo. */
    const aPx = (a: number, b: number): [number, number] => {
      const v = l === 'N' || l === 'O' ? b : PISTA - b;
      const [x, y] = horizontal ? [a, v] : [v, a];
      return [(px * PISTA + x) * e, (py * PISTA + y) * e];
    };
    const caja = (a: number, b: number, largo: number, grosor: number, color: number, alfa = 1): void => {
      if (largo <= 0) return;
      const [x0, y0] = aPx(a, b);
      const [x1, y1] = aPx(a + largo, b + grosor);
      g.fillStyle(color, alfa).fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    };
    const fin = MARGEN_PASILLO + PASILLO;
    // Carril en el suelo.
    caja(MARGEN_PASILLO, 1.8, PASILLO, GROSOR_COMPUERTA - 3.6, canto, 0.4);
    // Dos hojas que salen de los postes. Caen deprisa al final.
    const largo = (PASILLO / 2) * t * t;
    for (const s of [0, 1]) {
      const a = s ? fin - largo : MARGEN_PASILLO;
      caja(a, 0, largo, GROSOR_COMPUERTA, canto);
      caja(a, 0.9, largo, GROSOR_COMPUERTA - 1.8, hoja);
      for (let i = 0; i < RAYAS; i++) {
        const ancho = PASILLO / 2 / RAYAS;
        const desde = s ? fin - (i + 1) * ancho + ancho * 0.25 : MARGEN_PASILLO + i * ancho + ancho * 0.25;
        const [r0, r1] = [Math.max(a, desde), Math.min(a + largo, desde + ancho * 0.5)];
        caja(r0, 0.9, r1 - r0, GROSOR_COMPUERTA - 1.8, raya);
      }
      const inicio = s ? fin - 2 : MARGEN_PASILLO - POSTE + 2;
      caja(inicio, -1, POSTE, GROSOR_COMPUERTA + 4, canto);
      caja(inicio + 1.2, 0.2, POSTE - 2.4, GROSOR_COMPUERTA + 1.6, poste);
      const [x, y] = aPx(inicio + POSTE / 2, (GROSOR_COMPUERTA + 2) / 2);
      g.fillStyle(colorLuz, 0.35).fillCircle(x, y, 3.6 * e).fillStyle(colorLuz).fillCircle(x, y, 1.9 * e);
    }
  }
}
