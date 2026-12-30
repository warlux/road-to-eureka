// Paso de un mundo a otro (plan, 5.15): un círculo se cierra sobre el carro, y se abre ya al otro lado. Solo tapa el área de juego.
import { elemento } from './dom.ts';
import { TRANSICION } from './ajustes.ts';

export interface Punto {
  readonly x: number;
  readonly y: number;
}

export class Transicion {
  readonly #velo = elemento('div', 'transicion');
  readonly #hueco = elemento('div', 'hueco');
  readonly #cartel = elemento('strong');
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #fase: 'nada' | 'cierra' | 'abre' = 'nada';

  constructor(donde: HTMLElement) {
    this.#velo.hidden = true;
    this.#velo.append(this.#hueco, this.#cartel);
    donde.append(this.#velo);
  }

  /** Hasta que empieza a abrirse. Mientras, nada debe moverse. */
  get cerrando(): boolean {
    return this.#fase === 'cierra';
  }

  /** Hasta que ha terminado del todo. Mientras, no se debe poder cambiar otra vez. */
  get enMarcha(): boolean {
    return this.#fase !== 'nada';
  }

  /**
   * Cierra en `desde`, hace el cambio con todo tapado y abre en el punto que este devuelva. Los puntos van en px de la
   * página, respecto al contenedor. `cartel`: lo que se lee mientras está cerrado.
   */
  async pasar(desde: Punto, cambiar: () => Promise<Punto>, cartel = ''): Promise<void> {
    if (this.enMarcha) return;
    this.#fase = 'cierra';
    try {
      this.#velo.hidden = false;
      this.#cartel.textContent = cartel;
      await this.#mover(desde, 'cierra');
      if (cartel) await this.#cartel.animate([{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }], { duration: TRANSICION.cartelMs, fill: 'forwards', easing: 'ease-out' }).finished;
      const hasta = await cambiar();
      this.#fase = 'abre';
      if (cartel) this.#cartel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TRANSICION.cartelSaleMs, fill: 'forwards' });
      await this.#mover(hasta, 'abre');
    } finally {
      this.#velo.hidden = true;
      this.#fase = 'nada';
      for (const a of [this.#velo, this.#hueco, this.#cartel].flatMap((e) => e.getAnimations())) a.cancel();
    }
  }

  async #mover({ x, y }: Punto, que: 'cierra' | 'abre'): Promise<void> {
    const duration = que === 'cierra' ? TRANSICION.cierraMs : TRANSICION.abreMs;
    const direction = que === 'cierra' ? 'reverse' : 'normal';
    if (this.#movimientoReducido.matches) {
      // Sin círculo: solo se funde.
      Object.assign(this.#hueco.style, { width: '0', height: '0' });
      await this.#velo.animate([{ opacity: 1 }, { opacity: 0 }], { duration, direction, fill: 'both' }).finished;
      return;
    }
    const { left, top, width, height } = this.#velo.getBoundingClientRect();
    const base = this.#velo.offsetParent!.getBoundingClientRect();
    const [cx, cy] = [x - (left - base.left), y - (top - base.top)];
    Object.assign(this.#hueco.style, { left: `${cx}px`, top: `${cy}px` });
    // Hasta pasar de la esquina más lejana.
    const d = 2 * Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) + 4;
    await this.#hueco.animate([{ width: '0px', height: '0px' }, { width: `${d}px`, height: `${d}px` }], { duration, direction, fill: 'both', easing: 'cubic-bezier(0.55, 0, 0.75, 0.6)' }).finished;
  }
}
