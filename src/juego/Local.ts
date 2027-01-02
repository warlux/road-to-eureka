// El marco de las tiendas y del taller (etapa 2, sección 5): una sola pantalla para los tres. A un lado, quien atiende y lo que dice; al otro, lo
// que ofrece, con una lista si hay que elegir, y arriba, el dinero. Se maneja con el teclado, con el ratón o con el dedo. Lo que va dentro lo pone cada vista.
import { ayudaTecla, elemento, icono } from './dom.ts';
import { iconoMenu } from './iconosMenu.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { textoDinero } from './resumenHud.ts';
import { retrato, type Quien } from './retrato.ts';

export type Sonidos = 'menuMover' | 'menuAceptar' | 'menuVolver' | 'abrir' | 'cerrar' | 'vacio' | 'comprar' | 'reparar' | 'mejorar' | 'estrenar' | 'destapar' | 'cocheNuevo';

/** Lo que enseña un local ahora mismo. Se vuelve a pedir después de cada cosa que se hace en él. */
export interface Vista {
  readonly titulo: string;
  /** Para la hoja de estilo. */
  readonly clase: string;
  readonly quien: Quien;
  readonly frase: string;
  readonly dinero: number;
  readonly contenido: readonly HTMLElement[];
  /** Entre qué se elige: va a la izquierda, de arriba abajo, y entonces quien atiende está a la derecha. */
  readonly lista?: readonly HTMLElement[];
  /** Con arriba y abajo se hace esto, en vez de ir de un botón a otro. */
  readonly pasar?: (pasos: -1 | 1) => void;
  /** Hay que contestar: no se puede salir sin elegir uno de sus botones. */
  readonly obliga?: boolean;
  /** Ms en los que no se puede pulsar nada, mientras algo se mueve: lo que sale debajo del dedo es otro botón. */
  readonly espera?: number;
}

/** Lo menos que dura una celebración antes de poder saltarla, lo que dura si no se salta y lo que tarda en irse. */
const FIESTA = { minimoMs: 700, duraMs: 4300, saleMs: 520 } as const;

/** Al abrirse no atiende la tecla de aceptar: quien llega pulsándola no compra sin querer. */
const ESPERA_MS = 400;
const LADOS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

/** Un botón de dentro de un local. `clave`: la misma cosa después de volver a pintar, para no perder el sitio. `apagado`: se puede pulsar, y entonces dice por qué no. */
export function botonLocal(clave: string, dentro: readonly (HTMLElement | string)[], accion: () => void, { clase = '', apagado = false, nombre = '' } = {}): HTMLButtonElement {
  const b = elemento('button', `${clase}${apagado ? ' apagado' : ''}`.trim());
  b.type = 'button';
  b.dataset.clave = clave;
  if (nombre) b.setAttribute('aria-label', nombre);
  b.append(...dentro);
  b.addEventListener('click', () => {
    b.focus({ preventScroll: true }); // con el dedo, hay navegadores que no lo hacen
    accion();
  });
  return b;
}

/** Una cantidad de dinero, con su moneda. */
export function precio(cuanto: number, clase = ''): HTMLElement {
  const p = elemento('span', `dinero ${clase}`.trim());
  p.append(icono(IMAGENES_ITEMS.moneda), elemento('b', '', textoDinero(cuanto)));
  return p;
}

export class Local {
  readonly #velo = elemento('div', 'velo');
  readonly #sonar: (que: Sonidos) => void;
  #pintar: (() => Vista) | null = null;
  #vista: Vista | null = null;
  #salir: () => void = () => {};
  /** Cuándo se abrió, y hasta cuándo no se atiende a los botones. */
  #abierto = 0;
  #quietoHasta = 0;
  #fiesta: { readonly caja: HTMLElement; readonly empezo: number; readonly reloj: number } | null = null;

  constructor(donde: HTMLElement, sonar: (que: Sonidos) => void) {
    this.#sonar = sonar;
    this.#velo.hidden = true;
    donde.append(this.#velo);
    this.#velo.addEventListener('click', (e) => {
      if (this.#fiesta) this.#terminarFiesta();
      else if (performance.now() >= this.#quietoHasta) return;
      e.stopPropagation();
    }, { capture: true });
    window.addEventListener('keydown', (e) => this.#tecla(e));
  }

  get abierto(): boolean {
    return this.#pintar !== null;
  }

  /** `elegido`: la clave del botón que sale elegido. */
  abrir(pintar: () => Vista, salir: () => void, elegido = ''): void {
    this.#pintar = pintar;
    this.#salir = salir;
    this.#abierto = performance.now();
    this.#velo.hidden = false;
    this.#velo.replaceChildren(elemento('div', 'menu local'));
    this.#vista = null;
    this.refrescar(elegido);
    this.#sonar('abrir');
  }

  /** Algo que celebrar: lo tapa todo un momento, y se va solo o al pulsar. */
  celebrar(caja: HTMLElement): void {
    this.#quitarFiesta();
    this.#velo.append(caja);
    this.#fiesta = { caja, empezo: performance.now(), reloj: window.setTimeout(() => this.#terminarFiesta(true), FIESTA.duraMs) };
  }

  #terminarFiesta(ya = false): void {
    const fiesta = this.#fiesta;
    if (!fiesta || fiesta.caja.classList.contains('sale') || (!ya && performance.now() - fiesta.empezo < FIESTA.minimoMs)) return;
    fiesta.caja.classList.add('sale');
    this.#quietoHasta = performance.now() + FIESTA.saleMs + 250; // que lo que se pulse para saltarla no elija nada
    window.clearTimeout(fiesta.reloj);
    window.setTimeout(() => {
      if (this.#fiesta === fiesta) this.#quitarFiesta();
    }, FIESTA.saleMs);
  }

  #quitarFiesta(): void {
    if (!this.#fiesta) return;
    window.clearTimeout(this.#fiesta.reloj);
    this.#fiesta.caja.remove();
    this.#fiesta = null;
  }

  /** Escape: termina lo que se esté celebrando o, si no, sale. */
  atras(): void {
    if (this.#fiesta) this.#terminarFiesta();
    else if (this.#vista?.obliga) this.#sonar('vacio');
    else this.cerrar();
  }

  cerrar(): void {
    if (!this.#pintar) return;
    this.#quitarFiesta();
    this.#pintar = null;
    this.#vista = null;
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#salir();
  }

  /** Vuelve a pedir la vista. La ventana no se quita: solo cambia lo de dentro, y el botón elegido sigue siéndolo. */
  refrescar(elegido = (document.activeElement as HTMLElement | null)?.dataset.clave ?? ''): void {
    if (!this.#pintar) return;
    const antes = this.#vista;
    const vista = (this.#vista = this.#pintar());
    this.#quietoHasta = performance.now() + (vista.espera ?? 0);
    const ventana = this.#velo.firstElementChild as HTMLElement;
    ventana.className = `menu local ${vista.clase}`;
    ventana.setAttribute('role', 'dialog');
    ventana.setAttribute('aria-label', vista.titulo);
    const dinero = precio(vista.dinero, `cartera${antes && antes.dinero !== vista.dinero ? ' cambia' : ''}`);
    const cabecera = elemento('h1');
    cabecera.append(elemento('span', '', vista.titulo), dinero);
    // Quien atiende no se repinta si no dice nada nuevo: si no, volvería a moverse.
    let atiende = ventana.querySelector<HTMLElement>('.atiende');
    if (!atiende || antes?.frase !== vista.frase) {
      atiende = elemento('div', 'atiende habla');
      const bocadillo = elemento('p', 'bocadillo', vista.frase);
      bocadillo.setAttribute('role', 'status');
      atiende.append(retrato(vista.quien), bocadillo);
    }
    const mostrador = elemento('div', 'mostrador');
    mostrador.append(...vista.contenido);
    const salir = botonLocal('salir', [iconoMenu('volver'), elemento('span', 'texto-boton', 'Salir'), ayudaTecla('Esc')], () => {
      this.#sonar('menuVolver');
      this.cerrar();
    }, { clase: 'salir' });
    const cuerpo = elemento('div', `cuerpo${vista.lista ? ' con-lista' : ''}`);
    const lista = elemento('div', 'lista');
    lista.append(...(vista.lista ?? []));
    cuerpo.append(...(vista.lista ? [lista, mostrador, atiende] : [atiende, mostrador]));
    const [bajado, listaBajada] = ['.cuerpo', '.lista'].map((c) => ventana.querySelector(c)?.scrollTop ?? 0) as [number, number];
    ventana.replaceChildren(cabecera, cuerpo, ...(vista.obliga ? [] : [salir]));
    cuerpo.scrollTop = bajado; // en un celular puede estar deslizado
    lista.scrollTop = listaBajada;
    lista.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    const botones = this.#botones();
    for (const b of botones) {
      b.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || document.activeElement === b) return;
        this.#sonar('menuMover');
        b.focus({ preventScroll: true });
      });
    }
    // Al abrir, lo primero que se puede hacer. Si el botón en el que se estaba ya no está, el que se lleva de la lista: pulsarlo otra vez no hace nada.
    const puesto = botones.find((b) => b.hasAttribute('aria-current'));
    const primero = botones.find((b) => mostrador.contains(b) && !b.classList.contains('apagado'));
    (botones.find((b) => b.dataset.clave === elegido) ?? (antes && !vista.obliga ? puesto : primero) ?? puesto ?? primero ?? botones.at(-1))?.focus({ preventScroll: true });
  }

  #botones(): HTMLButtonElement[] {
    return [...this.#velo.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  }

  #tecla(e: KeyboardEvent): void {
    if (!this.#vista || e.altKey || e.ctrlKey || e.metaKey) return;
    const lado = LADOS[e.code];
    if (this.#fiesta) {
      if (!lado && !['Enter', 'NumpadEnter', 'Space'].includes(e.code)) return;
      if (!e.repeat) this.#terminarFiesta();
    } else if (lado) {
      if (lado[1] && this.#vista.pasar) this.#vista.pasar(lado[1] as -1 | 1);
      else this.#mover(lado);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (!e.repeat && performance.now() - this.#abierto > ESPERA_MS) (this.#botones().find((b) => b === document.activeElement) ?? null)?.click();
    } else return;
    e.preventDefault();
  }

  /** Al botón más cercano hacia ese lado: cuenta más lo que se desvía que lo que avanza. */
  #mover([dx, dy]: readonly [number, number]): void {
    const botones = this.#botones();
    const aqui = botones.find((b) => b === document.activeElement);
    if (!aqui) return botones[0]?.focus();
    const centro = (b: HTMLElement): { x: number; y: number } => {
      const { left, top, width, height } = b.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    const a = centro(aqui);
    const cerca = botones.flatMap((b) => {
      const c = centro(b);
      const avanza = (c.x - a.x) * dx + (c.y - a.y) * dy;
      const desvia = Math.abs((c.x - a.x) * dy) + Math.abs((c.y - a.y) * dx);
      return b !== aqui && avanza > 4 && avanza > desvia * 0.35 ? [{ b, lejos: avanza + 2.5 * desvia }] : [];
    }).sort((p, q) => p.lejos - q.lejos)[0];
    if (!cerca) return;
    cerca.b.focus();
    this.#sonar('menuMover');
  }
}
