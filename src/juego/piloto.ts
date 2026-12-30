// Conduce solo por la ruta más corta de un nivel: es quien juega detrás de la portada. Sin DOM ni Phaser.
import { analizar, type PasoRuta } from '../nucleo/analisis.ts';
import { PISTA, ZONA_CENTRAL } from '../nucleo/constantes.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import type { Entrada, EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';

export class Piloto {
  readonly #nivel: Nivel;
  readonly #ruta: readonly PasoRuta[];
  #i = 0;

  constructor(nivel: Nivel) {
    this.#nivel = nivel;
    this.#ruta = analizar(nivel).ruta ?? [];
  }

  /** Entrada para el paso siguiente. Va hacia la casilla que toca y, si no está alineado con el pasillo, también hacia su centro. */
  leer(estado: SoloLectura<EstadoSim>): Entrada {
    const { x, y } = this.#nivel.pistas[estado.actual]!;
    if (estado.paso === 0) this.#i = 0;
    const siguiente = this.#ruta[this.#i + 1];
    if (siguiente?.x === x && siguiente.y === y) this.#i++;
    const a = this.#ruta[this.#i];
    // Pasada la última casilla se sigue de frente.
    const [desde, hasta] = this.#ruta[this.#i + 1] ? [a, this.#ruta[this.#i + 1]] : [this.#ruta[this.#i - 1], a];
    const quieto: Entrada = { dx: 0, dy: 0, mira: null, usarItem: false, siguienteItem: false, elegir: null };
    if (!a || !desde || !hasta) return quieto;
    const lado: Lado = hasta.x > desde.x ? 'E' : hasta.x < desde.x ? 'O' : hasta.y > desde.y ? 'S' : 'N';
    const [dx, dy] = VECINO[lado];
    const { carro } = estado;
    const local = { x: carro.x - a.x * PISTA, y: carro.y - a.y * PISTA };
    const [min, max] = [ZONA_CENTRAL.x, ZONA_CENTRAL.x + ZONA_CENTRAL.w - carro.w];
    const alinear = (v: number): -1 | 0 | 1 => (v < min ? 1 : v > max ? -1 : 0);
    const centrado = alinear(local.x + 1e-6) === 0 && alinear(local.y - 1e-6) === 0;
    return {
      ...quieto,
      dx: dx ? (dx as Entrada['dx']) : alinear(local.x),
      dy: dy ? (dy as Entrada['dy']) : alinear(local.y),
      mira: lado,
      usarItem: a.usarLlave === true && centrado && estado.tunelesAbiertos.length === 0,
      elegir: a.usarLlave ? 'llaveN' : null,
    };
  }
}
