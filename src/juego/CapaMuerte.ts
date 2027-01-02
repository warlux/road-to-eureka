// Lo que se ve al morir (plan, 5.9): la escena se oscurece, se cierra en círculo sobre el carro y se abre en el inicio.
// Todo sale de los ms que lleva muerto según la simulación, así que se detiene con la pausa.
import type * as Phaser from 'phaser';
import { MUERTE_MS } from '../nucleo/constantes.ts';
import { MUERTE, VISTA } from './ajustes.ts';

/** Radio con el que el círculo ya no tapa nada, en casillas. */
const ABIERTO = Math.hypot(VISTA.ancho, VISTA.alto) / 2 + 0.3;
const COLOR = 0x05080a;
const PARTES = 72;

/** De 0 a 1 entre `desde` y `hasta`, con principio y final suaves. */
export function tramo(t: number, desde: number, hasta: number): number {
  const v = Math.min(1, Math.max(0, (t - desde) / (hasta - desde)));
  return v * v * (3 - 2 * v);
}

/** Radio del círculo, en casillas, a los `t` ms de morir. */
export function radioIris(t: number): number {
  const { cierraDesde, focoDesde, focoHasta, foco } = MUERTE;
  if (t < focoHasta) return ABIERTO + (foco - ABIERTO) * tramo(t, cierraDesde, focoDesde);
  return foco * (1 - tramo(t, focoHasta, MUERTE_MS));
}

export class CapaMuerte {
  readonly #velo: Phaser.GameObjects.Rectangle;
  readonly #iris: Phaser.GameObjects.Graphics;
  /** Ms desde que reapareció. `null` si ya se ha abierto del todo. */
  #abriendo: number | null = null;

  /** `velo`: por debajo del carro y de sus restos. `iris`: por encima de todo. */
  constructor(escena: Phaser.Scene, capas: { readonly velo: number; readonly iris: number }) {
    this.#velo = escena.add.rectangle(0, 0, 1, 1, COLOR).setOrigin(0).setScrollFactor(0).setDepth(capas.velo);
    this.#iris = escena.add.graphics().setScrollFactor(0).setDepth(capas.iris);
  }

  limpiar(): void {
    this.#abriendo = null;
  }

  reaparecer(): void {
    this.#abriendo = 0;
  }

  /** `t`: ms desde que murió, o `null` si está vivo. `x`, `y`: centro del círculo. `ancho`, `alto`: área de juego. En px. `cerca`: cuánto se ha acercado la vista. */
  pintar(t: number | null, x: number, y: number, ancho: number, alto: number, lado: number, delta: number, cerca = 1): void {
    if (this.#abriendo !== null) this.#abriendo += delta;
    if (this.#abriendo !== null && this.#abriendo >= MUERTE.abreMs) this.#abriendo = null;
    const abierto = this.#abriendo === null ? 1 : tramo(this.#abriendo, 0, MUERTE.abreMs);
    const oscuro = t === null ? 1 - abierto : tramo(t, MUERTE.oscureceDesde, MUERTE.oscureceHasta);
    this.#velo.setVisible(oscuro > 0).setSize(ancho, alto).setAlpha(oscuro * MUERTE.oscuridad);

    // De cerca el círculo también se vería más grande: se encoge, aunque no tanto, y queda encuadrado el coche.
    const radio = ((t === null ? ABIERTO * abierto : radioIris(t)) * lado) / (1 + 0.62 * (cerca - 1));
    this.#iris.clear();
    if (radio >= ABIERTO * lado) return;
    this.#iris.fillStyle(COLOR);
    if (radio < 1) {
      this.#iris.fillRect(0, 0, ancho, alto);
      return;
    }
    // Un aro hasta más allá de las esquinas, en triángulos: Phaser no rellena formas con agujero.
    const fuera = 2 * (ancho + alto);
    const punto = (i: number, r: number): [number, number] => {
      const a = (2 * Math.PI * i) / PARTES;
      return [x + Math.cos(a) * r, y + Math.sin(a) * r];
    };
    for (let i = 0; i < PARTES; i++) {
      const [a, b, c, d] = [punto(i, radio), punto(i + 1, radio), punto(i, fuera), punto(i + 1, fuera)];
      this.#iris.fillTriangle(...a, ...b, ...c).fillTriangle(...b, ...d, ...c);
    }
  }
}
