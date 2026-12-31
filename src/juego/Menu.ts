// Ventana con botones encima del juego. Se maneja con el ratón o con el teclado (plan, T4.4).
import { ayudaTecla, elemento } from './dom.ts';
import { iconoMenu, type IconoMenu } from './iconosMenu.ts';

export interface Barra {
  readonly texto: () => string;
  /** Cuánto está llena, de 0 a 1. */
  readonly fraccion: () => number;
  readonly mover: (pasos: -1 | 1) => void;
  readonly poner: (fraccion: number) => void;
}

export interface Interruptor {
  readonly encendido: () => boolean;
  readonly cambiar: () => void;
  /** Aclaración debajo. */
  readonly nota?: string;
}

/** Una de varias posibilidades. */
export interface Eleccion {
  readonly opciones: readonly string[];
  readonly cual: () => number;
  readonly elegir: (i: number) => void;
  readonly nota?: string;
}

export interface Opcion {
  readonly texto: string;
  /** Sin ella, el botón se ve desactivado. */
  readonly accion?: () => void;
  /** Aclaración junto al texto. */
  readonly nota?: string;
  /** La que hace lo mismo. Se ve solo con las ayudas encendidas. */
  readonly tecla?: string;
  /** Otra línea, más pequeña, debajo del texto. */
  readonly detalle?: string;
  readonly icono?: IconoMenu;
  /** `principal`: lo que casi todos querrán. `peligro`: se pierde algo. */
  readonly tono?: 'principal' | 'peligro';
  /** Barra que se arrastra, o se mueve con izquierda y derecha. No es un botón: aceptar no hace nada en ella. */
  readonly barra?: Barra;
  /** Sí o no. Tampoco es un botón: cambia con aceptar, con izquierda y derecha o con un clic. */
  readonly interruptor?: Interruptor;
  /** Para la hoja de estilo. Solo en un interruptor. */
  readonly clase?: string;
  readonly eleccion?: Eleccion;
  /** Vuelve atrás: suena distinto. */
  readonly vuelve?: boolean;
}

export interface DatosMenu {
  readonly titulo: string;
  readonly clase: string;
  readonly lineas?: readonly string[];
  /** Entre las líneas y las opciones. */
  readonly contenido?: HTMLElement;
  readonly opciones: readonly Opcion[];
  /** Texto de la opción que sale elegida. Sin él, la primera. */
  readonly elegida?: string;
}

/** Al abrirse no atiende la tecla de aceptar: quien estaba usando un item no elige una opción sin querer. */
const ESPERA_MS = 400;

type Sonidos = 'menuMover' | 'menuAceptar' | 'menuVolver';

export class Menu {
  readonly #velo = elemento('div', 'velo');
  /** Lo que se puede elegir: botones y barras. */
  #botones: HTMLElement[] = [];
  readonly #valores = new Map<HTMLElement, { readonly mover: (pasos: -1 | 1) => void; readonly mostrar: () => void }>();
  #abierto = 0;
  readonly #alSonar: (que: Sonidos) => void;

  /** `alSonar`: se llama al pasar de una opción a otra, al aceptar y al volver. */
  constructor(donde: HTMLElement, alSonar: (que: Sonidos) => void) {
    this.#alSonar = alSonar;
    this.#velo.hidden = true;
    donde.append(this.#velo);
    window.addEventListener('keydown', (e) => this.#tecla(e));
  }

  abrir({ titulo, clase, lineas = [], contenido, opciones, elegida }: DatosMenu): void {
    const ventana = elemento('div', `menu ${clase}`);
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', titulo);
    this.#valores.clear();
    const botones = opciones.map(({ texto, accion, nota, tecla, detalle, icono, tono, barra, interruptor, clase: propia, eleccion, vuelve }) => {
      if (barra) return this.#crearBarra(texto, barra);
      if (interruptor) {
        const fila = this.#crearInterruptor(texto, interruptor);
        if (propia) fila.classList.add(propia);
        return fila;
      }
      if (eleccion) return this.#crearEleccion(texto, eleccion);
      const boton = elemento('button', tono ?? '');
      const rotulo = elemento('span', 'texto-boton', texto);
      if (detalle) rotulo.append(elemento('em', '', detalle));
      boton.type = 'button';
      boton.append(...(icono ? [iconoMenu(icono)] : []), rotulo);
      if (nota) boton.append(elemento('small', '', nota));
      if (tecla) boton.append(ayudaTecla(tecla));
      if (accion) {
        boton.addEventListener('click', () => {
          this.#alSonar(vuelve ? 'menuVolver' : 'menuAceptar');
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
    const cabecera = elemento('h1');
    cabecera.append(elemento('span', '', titulo));
    ventana.append(cabecera, ...lineas.map((l) => elemento('p', '', l)), ...(contenido ? [contenido] : []), ...botones);
    this.#velo.replaceChildren(ventana);
    this.#velo.hidden = false;
    this.#botones = botones.filter((b) => !(b instanceof HTMLButtonElement && b.disabled));
    this.#botones[Math.max(0, opciones.filter((o) => o.accion ?? o.barra ?? o.interruptor ?? o.eleccion).findIndex((o) => o.texto === elegida))]?.focus();
    this.#abierto = performance.now();
  }

  get abierto(): boolean {
    return !this.#velo.hidden;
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

  /** Fila con un valor a la derecha. Como las barras, se distingue de un botón. */
  #crearAjuste(texto: string, valor: HTMLElement, nota: string): HTMLElement {
    const fila = elemento('div', 'ajuste');
    fila.append(elemento('span', '', texto), valor);
    if (nota) fila.append(elemento('small', '', nota));
    fila.tabIndex = 0;
    fila.setAttribute('aria-label', texto);
    return fila;
  }

  #crearInterruptor(texto: string, { encendido, cambiar, nota = '' }: Interruptor): HTMLElement {
    const estado = elemento('span', 'cifra');
    const valor = elemento('span', 'valor-ajuste');
    valor.append(estado, elemento('i', 'palanca'));
    const fila = this.#crearAjuste(texto, valor, nota);
    fila.setAttribute('role', 'switch');
    const mostrar = (): void => {
      estado.textContent = encendido() ? 'Sí' : 'No';
      fila.setAttribute('aria-checked', String(encendido()));
    };
    const mover = (): void => {
      cambiar();
      mostrar();
      this.#alSonar('menuMover');
    };
    mostrar();
    fila.addEventListener('click', mover);
    // Izquierda apaga y derecha enciende.
    this.#valores.set(fila, { mover: (pasos) => encendido() !== pasos > 0 && mover(), mostrar });
    return fila;
  }

  #crearEleccion(texto: string, { opciones, cual, elegir, nota = '' }: Eleccion): HTMLElement {
    const actual = elemento('span', 'cifra');
    const valor = elemento('span', 'valor-ajuste');
    const fila = this.#crearAjuste(texto, valor, nota);
    fila.setAttribute('role', 'group');
    const mostrar = (): void => {
      actual.textContent = opciones[cual()]!;
      fila.setAttribute('aria-label', `${texto}: ${opciones[cual()]}`);
    };
    const mover = (pasos: -1 | 1): void => {
      if (opciones.length < 2) return;
      elegir((cual() + pasos + opciones.length) % opciones.length);
      mostrar();
      this.#alSonar('menuMover');
    };
    mostrar();
    // Con una sola posibilidad no hay flechas que ofrecer.
    const flecha = (signo: string, pasos: -1 | 1): HTMLElement[] => {
      if (opciones.length < 2) return [];
      const f = elemento('span', 'flecha-ajuste', signo);
      f.addEventListener('click', () => mover(pasos));
      return [f];
    };
    valor.append(...flecha('‹', -1), actual, ...flecha('›', 1));
    this.#valores.set(fila, { mover, mostrar });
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
