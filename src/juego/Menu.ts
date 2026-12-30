// Ventana con botones encima del juego. Se maneja con el ratón o con el teclado (plan, T4.4).
import { elemento } from './dom.ts';

export interface Opcion {
  readonly texto: string;
  /** Sin ella, el botón se ve desactivado. */
  readonly accion?: () => void;
  /** Aclaración junto al texto. */
  readonly nota?: string;
}

export interface DatosMenu {
  readonly titulo: string;
  readonly clase: string;
  readonly lineas?: readonly string[];
  readonly opciones: readonly Opcion[];
}

/** Al abrirse no atiende la tecla de aceptar: quien estaba usando un item no elige una opción sin querer. */
const ESPERA_MS = 400;

export class Menu {
  readonly #velo = elemento('div', 'velo');
  #botones: HTMLButtonElement[] = [];
  #abierto = 0;

  constructor(donde: HTMLElement) {
    this.#velo.hidden = true;
    donde.append(this.#velo);
    window.addEventListener('keydown', (e) => this.#tecla(e));
  }

  abrir({ titulo, clase, lineas = [], opciones }: DatosMenu): void {
    const ventana = elemento('div', `menu ${clase}`);
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', titulo);
    const botones = opciones.map(({ texto, accion, nota }) => {
      const boton = elemento('button', '', texto);
      boton.type = 'button';
      if (nota) boton.append(elemento('small', '', nota));
      if (accion) boton.addEventListener('click', accion);
      else boton.disabled = true;
      // Un solo botón resaltado: el del ratón y el del teclado son el mismo.
      boton.addEventListener('pointerenter', () => boton.focus());
      return boton;
    });
    ventana.append(elemento('h1', '', titulo), ...lineas.map((l) => elemento('p', '', l)), ...botones);
    this.#velo.replaceChildren(ventana);
    this.#velo.hidden = false;
    this.#botones = botones.filter((b) => !b.disabled);
    this.#botones[0]?.focus();
    this.#abierto = performance.now();
  }

  cerrar(): void {
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#botones = [];
  }

  #tecla(e: KeyboardEvent): void {
    if (!this.#botones.length || e.altKey || e.ctrlKey || e.metaKey) return;
    const elegido = this.#botones.indexOf(document.activeElement as HTMLButtonElement);
    const mover = (n: number): void => this.#botones.at((elegido + n) % this.#botones.length)!.focus();
    if (e.code === 'ArrowDown' || e.code === 'KeyS') mover(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') mover(elegido < 0 ? 0 : -1);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (!e.repeat && performance.now() - this.#abierto > ESPERA_MS) this.#botones[Math.max(0, elegido)]!.click();
    } else return;
    e.preventDefault();
  }
}
