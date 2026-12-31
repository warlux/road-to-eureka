// La palanca que sale donde se apoya el pulgar (plan, 5.27). La misma en un nivel y en el mapa del mundo. Escribe en `Teclas`, como el
// teclado: el juego no sabe con qué se conduce.
import type { Lado } from '../nucleo/pistas.ts';
import { elemento } from './dom.ts';
import { ladosDe, PALANCA, seguir } from './palanca.ts';
import type { Teclas } from './teclas.ts';

export class Volante {
  /** Donde vale apoyar el pulgar. Su sitio y su tamaño los da la hoja de estilo. */
  readonly raiz = elemento('div', 'zona-palanca');
  readonly #base = elemento('div', 'volante');
  readonly #pomo = elemento('div', 'pomo');
  readonly #teclas: Teclas;
  /** El dedo que lleva la palanca, y dónde está su centro en la ventana. No depende de su zona, que cambia al girar el teléfono. */
  #dedo: { readonly id: number; centro: { x: number; y: number } } | null = null;
  #lados: Lado[] = [];

  constructor(teclas: Teclas) {
    this.#teclas = teclas;
    this.raiz.style.setProperty('--radio', `${PALANCA.radio}px`);
    this.#base.append(this.#pomo);
    this.raiz.append(this.#base);

    this.raiz.addEventListener('pointerdown', (e) => {
      if (this.#dedo || e.pointerType === 'mouse') return;
      e.preventDefault();
      this.raiz.setPointerCapture(e.pointerId);
      this.#dedo = { id: e.pointerId, centro: { x: e.clientX, y: e.clientY } };
      this.#mover(e);
    });
    this.raiz.addEventListener('pointermove', (e) => {
      if (this.#dedo?.id === e.pointerId) this.#mover(e);
    });
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.raiz.addEventListener(tipo, (e) => {
        if (this.#dedo?.id === e.pointerId) this.soltar();
      });
    }
  }

  #mover(e: PointerEvent): void {
    const dedo = this.#dedo!;
    const donde = { x: e.clientX, y: e.clientY };
    dedo.centro = seguir(dedo.centro, donde);
    const [dx, dy] = [donde.x - dedo.centro.x, donde.y - dedo.centro.y];
    this.#lados = ladosDe(dx, dy, this.#lados);
    this.#teclas.dirigir(this.#lados);
    this.#base.classList.add('activa');
    this.#base.style.left = `${dedo.centro.x}px`;
    this.#base.style.top = `${dedo.centro.y}px`;
    this.#pomo.style.transform = `translate(${dx}px, ${dy}px)`;
    for (const l of ['N', 'S', 'E', 'O'] as const) this.#base.classList.toggle(`hacia-${l}`, this.#lados.at(-1) === l);
  }

  /** Vuelve a su sitio, y el carro se para. */
  soltar(): void {
    this.#dedo = null;
    this.#lados = [];
    this.#teclas.dirigir([]);
    this.#base.className = 'volante';
    this.#base.removeAttribute('style');
    this.#pomo.removeAttribute('style');
  }
}
