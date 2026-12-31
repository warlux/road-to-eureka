// Ventana con botones encima del juego. Se maneja con el ratón o con el teclado (plan, T4.4).
import { elemento } from './dom.ts';
import imagenCarro from './imagenes/carro.png';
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
  /** Otra línea, más pequeña, debajo del texto. */
  readonly detalle?: string;
  readonly icono?: IconoMenu;
  /** `principal`: lo que casi todos querrán. `peligro`: se pierde algo. */
  readonly tono?: 'principal' | 'peligro';
  /** Barra que se arrastra, o se mueve con izquierda y derecha. No es un botón: aceptar no hace nada en ella. */
  readonly barra?: Barra;
  /** Sí o no. Tampoco es un botón: cambia con aceptar, con izquierda y derecha o con un clic. */
  readonly interruptor?: Interruptor;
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
  /** A la izquierda pasa una carretera, con un brazo hacia cada opción, y un carro va hasta la elegida. */
  readonly carretera?: boolean;
}

/** Lo que tarda el carro de una opción a otra, en ms, por lejos que esté. */
const VIAJE_MS = 230;

/** Al abrirse no atiende la tecla de aceptar: quien estaba usando un item no elige una opción sin querer. */
const ESPERA_MS = 400;

type Sonidos = 'menuMover' | 'menuAceptar' | 'menuVolver';

export class Menu {
  readonly #velo = elemento('div', 'velo');
  /** Lo que se puede elegir: botones y barras. */
  #botones: HTMLElement[] = [];
  readonly #valores = new Map<HTMLElement, { readonly mover: (pasos: -1 | 1) => void; readonly mostrar: () => void }>();
  #abierto = 0;
  /** El carro de la carretera y la opción a la que va. */
  #carro: HTMLElement | null = null;
  #destino: HTMLElement | null = null;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Al cambiar de tamaño, el carro sigue en su opción. */
  readonly #medidas = new ResizeObserver(() => this.#llevar(false));
  readonly #alSonar: (que: Sonidos) => void;

  /** `alSonar`: se llama al pasar de una opción a otra, al aceptar y al volver. */
  constructor(donde: HTMLElement, alSonar: (que: Sonidos) => void) {
    this.#alSonar = alSonar;
    this.#velo.hidden = true;
    donde.append(this.#velo);
    window.addEventListener('keydown', (e) => this.#tecla(e));
    this.#velo.addEventListener('focusin', (e) => {
      if (!this.#carro || !(e.target instanceof HTMLButtonElement)) return;
      const antes = this.#destino;
      this.#destino = e.target;
      this.#llevar(antes !== null && antes !== e.target);
    });
  }

  abrir({ titulo, clase, lineas = [], contenido, opciones, elegida, carretera = false }: DatosMenu): void {
    const ventana = elemento('div', `menu ${clase}`);
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', titulo);
    this.#valores.clear();
    const botones = opciones.map(({ texto, accion, nota, detalle, icono, tono, barra, interruptor, eleccion, vuelve }) => {
      if (barra) return this.#crearBarra(texto, barra);
      if (interruptor) return this.#crearInterruptor(texto, interruptor);
      if (eleccion) return this.#crearEleccion(texto, eleccion);
      const boton = elemento('button', tono ?? '');
      const rotulo = elemento('span', 'texto-boton', texto);
      if (detalle) rotulo.append(elemento('em', '', detalle));
      boton.type = 'button';
      boton.append(...(icono ? [iconoMenu(icono)] : []), rotulo);
      if (nota) boton.append(elemento('small', '', nota));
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
    this.#medidas.disconnect();
    this.#destino = this.#carro = null;
    if (carretera) {
      const via = elemento('div', 'via');
      this.#carro = elemento('i', 'carro-menu');
      this.#carro.style.backgroundImage = `url("${imagenCarro}")`;
      ventana.classList.add('con-via');
      ventana.prepend(via, this.#carro);
    }
    this.#velo.replaceChildren(ventana);
    this.#velo.hidden = false;
    this.#botones = botones.filter((b) => !(b instanceof HTMLButtonElement && b.disabled));
    const primero = this.#botones[Math.max(0, opciones.filter((o) => o.accion ?? o.barra ?? o.interruptor ?? o.eleccion).findIndex((o) => o.texto === elegida))];
    // Sin esperar al aviso del foco, que no llega si la ventana del navegador no está delante.
    this.#destino = primero ?? null;
    primero?.focus();
    this.#abierto = performance.now();
    if (carretera) this.#medidas.observe(ventana);
  }

  /** Pone el carro ante su opción. Conduciendo, va por la carretera mirando hacia donde va y, al llegar, gira hacia ella. */
  #llevar(conduciendo: boolean): void {
    const [carro, destino] = [this.#carro, this.#destino];
    if (!carro || !destino) return;
    const desde = Number.parseFloat(carro.style.top) + new DOMMatrix(getComputedStyle(carro).transform).m42;
    const hasta = destino.offsetTop + destino.offsetHeight / 2;
    carro.getAnimations().forEach((a) => a.cancel());
    carro.style.top = `${hasta}px`;
    if (!conduciendo || this.#movimientoReducido.matches) return;
    const falta = desde - hasta;
    const mira = falta > 0 ? 0 : 180;
    // En reposo asoma por el brazo; para moverse, vuelve primero al centro de la carretera.
    const paso = (y: number, x: string, giro: number): Keyframe => ({ transform: `translateY(${y}px) translateX(${x}) rotate(${giro}deg)` });
    carro.animate([{ ...paso(falta, '-0.6875rem', mira) }, { ...paso(0, '-0.6875rem', mira), offset: 0.72 }, { ...paso(0, '0rem', 90) }], { duration: VIAJE_MS, easing: 'ease-out' });
  }

  get abierto(): boolean {
    return !this.#velo.hidden;
  }

  cerrar(): void {
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#medidas.disconnect();
    this.#destino = this.#carro = null;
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
