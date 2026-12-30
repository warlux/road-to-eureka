// Ventana con botones encima del juego. Se maneja con el ratón o con el teclado (plan, T4.4).
import { elemento } from './dom.ts';

export interface Barra {
  readonly texto: () => string;
  /** Cuánto está llena, de 0 a 1. */
  readonly fraccion: () => number;
  readonly mover: (pasos: -1 | 1) => void;
  readonly poner: (fraccion: number) => void;
}

export interface Opcion {
  readonly texto: string;
  /** Sin ella, el botón se ve desactivado. */
  readonly accion?: () => void;
  /** Aclaración junto al texto. */
  readonly nota?: string;
  /** Barra que se arrastra, o se mueve con izquierda y derecha. No es un botón: aceptar no hace nada en ella. */
  readonly barra?: Barra;
}

export interface DatosMenu {
  readonly titulo: string;
  readonly clase: string;
  readonly lineas?: readonly string[];
  readonly opciones: readonly Opcion[];
  /** Texto de la opción que sale elegida. Sin él, la primera. */
  readonly elegida?: string;
}

/** Al abrirse no atiende la tecla de aceptar: quien estaba usando un item no elige una opción sin querer. */
const ESPERA_MS = 400;

export class Menu {
  readonly #velo = elemento('div', 'velo');
  /** Lo que se puede elegir: botones y barras. */
  #botones: HTMLElement[] = [];
  readonly #valores = new Map<HTMLElement, { readonly mover: (pasos: -1 | 1) => void; readonly mostrar: () => void }>();
  #abierto = 0;
  readonly #alSonar: (que: 'menuMover' | 'menuAceptar') => void;

  /** `alSonar`: se llama al pasar de una opción a otra y al aceptar. */
  constructor(donde: HTMLElement, alSonar: (que: 'menuMover' | 'menuAceptar') => void) {
    this.#alSonar = alSonar;
    this.#velo.hidden = true;
    donde.append(this.#velo);
    window.addEventListener('keydown', (e) => this.#tecla(e));
  }

  abrir({ titulo, clase, lineas = [], opciones, elegida }: DatosMenu): void {
    const ventana = elemento('div', `menu ${clase}`);
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', titulo);
    this.#valores.clear();
    const botones = opciones.map(({ texto, accion, nota, barra }) => {
      if (barra) return this.#crearBarra(texto, barra);
      const boton = elemento('button', '', texto);
      boton.type = 'button';
      if (nota) boton.append(elemento('small', '', nota));
      if (accion) {
        boton.addEventListener('click', () => {
          this.#alSonar('menuAceptar');
          accion();
        });
      } else boton.disabled = true;
      // Un solo botón resaltado: el del ratón y el del teclado son el mismo.
      boton.addEventListener('pointerenter', () => {
        if (document.activeElement !== boton && !boton.disabled) this.#alSonar('menuMover');
        boton.focus();
      });
      return boton;
    });
    ventana.append(elemento('h1', '', titulo), ...lineas.map((l) => elemento('p', '', l)), ...botones);
    this.#velo.replaceChildren(ventana);
    this.#velo.hidden = false;
    this.#botones = botones.filter((b) => !(b instanceof HTMLButtonElement && b.disabled));
    this.#botones[Math.max(0, opciones.filter((o) => o.accion ?? o.barra).findIndex((o) => o.texto === elegida))]?.focus();
    this.#abierto = performance.now();
  }

  cerrar(): void {
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#botones = [];
  }

  #crearBarra(texto: string, { texto: valor, fraccion, mover, poner }: Barra): HTMLElement {
    const fila = elemento('div', 'barra-menu');
    const actual = elemento('span', 'cifra');
    const carril = elemento('div', 'carril');
    const lleno = elemento('div', 'lleno');
    carril.append(lleno);
    fila.append(elemento('span', '', texto), actual, carril);
    fila.tabIndex = 0;
    fila.setAttribute('role', 'slider');
    fila.setAttribute('aria-label', texto);
    const mostrar = (): void => {
      actual.textContent = valor();
      lleno.style.width = `${fraccion() * 100}%`;
      fila.setAttribute('aria-valuenow', String(Math.round(fraccion() * 100)));
      fila.setAttribute('aria-valuetext', valor());
    };
    mostrar();
    /** Suena solo si ha cambiado: arrastrar no debe ser una ráfaga. */
    const cambiar = (hacer: () => void): void => {
      const antes = valor();
      hacer();
      mostrar();
      if (valor() !== antes) this.#alSonar('menuMover');
    };
    const segun = (e: PointerEvent): void => {
      const { left, width } = carril.getBoundingClientRect();
      cambiar(() => poner(Math.min(1, Math.max(0, (e.clientX - left) / width))));
    };
    carril.addEventListener('pointerdown', (e) => {
      carril.setPointerCapture(e.pointerId);
      segun(e);
    });
    carril.addEventListener('pointermove', (e) => {
      if (carril.hasPointerCapture(e.pointerId)) segun(e);
    });
    this.#valores.set(fila, { mover: (pasos) => cambiar(() => mover(pasos)), mostrar });
    return fila;
  }

  /** Lo que enseñan sus opciones ha cambiado desde fuera. */
  refrescar(): void {
    for (const { mostrar } of this.#valores.values()) mostrar();
  }

  #tecla(e: KeyboardEvent): void {
    if (!this.#botones.length || e.altKey || e.ctrlKey || e.metaKey) return;
    const elegido = this.#botones.indexOf(document.activeElement as HTMLElement);
    const mover = (n: number): void => {
      this.#botones.at((elegido + n) % this.#botones.length)!.focus();
      this.#alSonar('menuMover');
    };
    const cambiar = this.#valores.get(this.#botones[elegido]!)?.mover;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') mover(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') mover(elegido < 0 ? 0 : -1);
    else if (cambiar && (e.code === 'ArrowLeft' || e.code === 'KeyA')) cambiar(-1);
    else if (cambiar && (e.code === 'ArrowRight' || e.code === 'KeyD')) cambiar(1);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (!e.repeat && performance.now() - this.#abierto > ESPERA_MS) this.#botones[Math.max(0, elegido)]!.click();
    } else return;
    e.preventDefault();
  }
}
