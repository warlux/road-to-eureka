// Ventana con botones encima del juego. Se maneja con el ratón o con el teclado (plan, T4.4).
import { elemento } from './dom.ts';

export interface Opcion {
  readonly texto: string;
  /** Sin ella, el botón se ve desactivado. */
  readonly accion?: () => void;
  /** Aclaración junto al texto. */
  readonly nota?: string;
  /** Un valor que se cambia con izquierda y derecha, o con sus botones «−» y «+». Con aceptar, sube. */
  readonly valor?: { readonly texto: () => string; readonly cambiar: (pasos: -1 | 1) => void };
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
  readonly #valores = new Map<HTMLButtonElement, { readonly mover: (pasos: -1 | 1) => void; readonly mostrar: () => void }>();
  #abierto = 0;
  readonly #alSonar: (que: 'menuMover' | 'menuAceptar') => void;

  /** `alSonar`: se llama al pasar de una opción a otra y al aceptar. */
  constructor(donde: HTMLElement, alSonar: (que: 'menuMover' | 'menuAceptar') => void) {
    this.#alSonar = alSonar;
    this.#velo.hidden = true;
    donde.append(this.#velo);
    window.addEventListener('keydown', (e) => this.#tecla(e));
  }

  abrir({ titulo, clase, lineas = [], opciones }: DatosMenu): void {
    const ventana = elemento('div', `menu ${clase}`);
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', titulo);
    this.#valores.clear();
    const botones = opciones.map(({ texto, accion, nota, valor }) => {
      const boton = elemento('button', '', texto);
      boton.type = 'button';
      if (nota) boton.append(elemento('small', '', nota));
      if (valor) this.#conValor(boton, valor);
      else if (accion) {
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
    this.#botones = botones.filter((b) => !b.disabled);
    this.#botones[0]?.focus();
    this.#abierto = performance.now();
  }

  cerrar(): void {
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#botones = [];
  }

  #conValor(boton: HTMLButtonElement, { texto, cambiar }: NonNullable<Opcion['valor']>): void {
    const grupo = elemento('span', 'valor-menu');
    const actual = elemento('span');
    const mostrar = (): void => void (actual.textContent = texto());
    mostrar();
    const mover = (pasos: -1 | 1): void => {
      cambiar(pasos);
      mostrar();
      this.#alSonar('menuMover');
    };
    const signo = (cual: string, pasos: -1 | 1): HTMLElement => {
      const s = elemento('span', 'signo', cual);
      s.addEventListener('click', (e) => {
        e.stopPropagation();
        mover(pasos);
      });
      return s;
    };
    grupo.append(signo('−', -1), actual, signo('+', 1));
    boton.append(grupo);
    boton.addEventListener('click', () => mover(1));
    this.#valores.set(boton, { mover, mostrar });
  }

  /** Lo que enseñan sus opciones ha cambiado desde fuera. */
  refrescar(): void {
    for (const { mostrar } of this.#valores.values()) mostrar();
  }

  #tecla(e: KeyboardEvent): void {
    if (!this.#botones.length || e.altKey || e.ctrlKey || e.metaKey) return;
    const elegido = this.#botones.indexOf(document.activeElement as HTMLButtonElement);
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
