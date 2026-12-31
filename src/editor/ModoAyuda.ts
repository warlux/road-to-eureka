// Modo de ayuda (plan, T7.12): se pulsa cualquier cosa y, en vez de hacerla, el editor cuenta para qué sirve.
// Una capa transparente encima de todo recoge el ratón, y el teclado se atiende antes que nadie: así nada llega al editor.
import { elemento } from '../juego/dom.ts';
import { FRANJA, MANDOS, type Ayuda, type AyudaCasilla, type Mando } from './ayuda.ts';

const TEXTOS = new WeakMap<Element, Ayuda>();

/** Apunta para qué sirve algo. Todos los mandos del editor pasan por aquí: lo vigila `pruebas/ayuda.test.ts`. */
export function explicado<T extends HTMLElement>(que: T, ayuda: Mando | Ayuda): T {
  TEXTOS.set(que, typeof ayuda === 'string' ? MANDOS[ayuda] : ayuda);
  que.dataset.ayuda = '';
  return que;
}

/** Rectángulo en la página. */
export interface Caja {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Algo del tablero: una casilla, las reglas o el fondo. */
export interface EnTablero {
  readonly ayuda: Ayuda | AyudaCasilla;
  readonly caja: Caja | null;
}

export interface OyentesAyuda {
  /** El tablero, y lo que hay en él en un punto de la página. */
  readonly tablero: HTMLElement;
  readonly enTablero: (x: number, y: number) => EnTablero;
  /** Con las flechas del teclado: la casilla de al lado de la última, traída a la vista. */
  readonly pasear: (dx: number, dy: number) => EnTablero;
  /** Mueve la vista del tablero. */
  readonly rueda: (e: WheelEvent) => void;
  /** Lo pulsado solo cambia lo que se ve, como una pestaña: hace falta para llegar a lo que tapa. */
  readonly mirar: (que: HTMLElement) => void;
  readonly tutorial: () => void;
  readonly alCambiar: (puesto: boolean) => void;
}

/** Está dentro de algo que ya lo explica, como un campo en su etiqueta. */
const repetido = (n: HTMLElement): boolean => TEXTOS.get(n) === TEXTOS.get(n.parentElement!.closest('[data-ayuda]') ?? document.body);

const FLECHAS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const MARGEN = 10;

export class ModoAyuda {
  /** Va encima de lo que se explica, dentro de la ventana. */
  readonly franja = elemento('div', 'franja-ayuda');
  readonly #capa = elemento('div', 'capa-ayuda');
  readonly #anillo = elemento('div', 'anillo-ayuda');
  readonly #globo = elemento('div', 'globo-ayuda');
  readonly #ventana: HTMLElement;
  readonly #boton: HTMLElement;
  readonly #oyentes: OyentesAyuda;
  readonly #mandos: readonly HTMLButtonElement[];
  #puesto = false;
  /** Lo que se señala con el teclado o se está explicando. */
  #cual: HTMLElement | null = null;
  #foco: HTMLElement | null = null;

  /** `boton`: el que lo pone y lo quita. */
  constructor(ventana: HTMLElement, boton: HTMLElement, oyentes: OyentesAyuda) {
    this.#ventana = ventana;
    this.#boton = boton;
    this.#oyentes = oyentes;
    const mando = (texto: string, accion: () => void): HTMLButtonElement => {
      const b = elemento('button', '', texto);
      b.type = 'button';
      b.addEventListener('click', accion);
      return b;
    };
    this.#mandos = [mando(FRANJA.tutorial, () => {
      this.quitar();
      oyentes.tutorial();
    }), mando(FRANJA.salir, () => this.quitar())];
    this.franja.append(elemento('span', '', FRANJA.texto), ...this.#mandos);
    this.franja.setAttribute('role', 'status');
    this.franja.hidden = true;
    this.#capa.tabIndex = -1;
    this.#capa.setAttribute('role', 'application');
    this.#capa.setAttribute('aria-label', 'Ayuda: con Tabulador se pasa de una cosa a otra, y con las flechas, de casilla en casilla');
    this.#globo.setAttribute('role', 'status');

    this.#capa.addEventListener('pointermove', (e) => this.#senalar(e.clientX, e.clientY));
    this.#capa.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.button === 0) this.#pulsar(e.clientX, e.clientY);
    });
    this.#capa.addEventListener('contextmenu', (e) => e.preventDefault());
    this.#capa.addEventListener('wheel', (e) => this.#rueda(e), { passive: false });
    window.addEventListener('keydown', (e) => this.#tecla(e), { capture: true });
    window.addEventListener('resize', () => this.#callar());
    // Si se va el foco con el teclado del navegador, al volver sigue aquí.
    window.addEventListener('focus', () => {
      if (this.#puesto) this.#capa.focus({ preventScroll: true });
    });
  }

  get puesto(): boolean {
    return this.#puesto;
  }

  alternar(): void {
    if (this.#puesto) this.quitar();
    else this.poner();
  }

  poner(): void {
    if (this.#puesto) return;
    const { activeElement } = document;
    this.#foco = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
    this.#foco?.blur(); // lo que se estuviera escribiendo entra antes de empezar
    this.#puesto = true;
    this.#oyentes.alCambiar(true);
    this.franja.hidden = false;
    this.#boton.setAttribute('aria-pressed', 'true');
    this.#callar();
    this.#ventana.after(this.#capa, this.#anillo, this.#globo);
    this.#capa.focus({ preventScroll: true });
  }

  quitar(): void {
    if (!this.#puesto) return;
    this.#puesto = false;
    this.#cual = null;
    for (const n of [this.#capa, this.#anillo, this.#globo]) n.remove();
    this.franja.hidden = true;
    this.#boton.setAttribute('aria-pressed', 'false');
    this.#oyentes.alCambiar(false);
    if (this.#foco?.isConnected) this.#foco.focus({ preventScroll: true });
    this.#foco = null;
  }

  /** Lo que se explicaba puede ya no estar. */
  revisar(): void {
    if (this.#puesto && this.#cual && !this.#cual.isConnected) this.#callar();
  }

  /** El tablero se ha movido: lo señalado en él ya no está ahí. */
  vistaMovida(): void {
    if (this.#puesto && this.#cual === this.#oyentes.tablero) this.#callar();
  }

  #callar(): void {
    this.#cual = null;
    this.#globo.hidden = this.#anillo.hidden = true;
  }

  // ---------- Ratón ----------

  /** Lo que hay debajo de la capa. */
  #debajo(x: number, y: number): Element | null {
    this.#capa.style.pointerEvents = 'none';
    const que = document.elementFromPoint(x, y);
    this.#capa.style.pointerEvents = '';
    return que;
  }

  #enPunto(x: number, y: number): { readonly que: HTMLElement; readonly en: EnTablero } | null {
    const que = this.#debajo(x, y)?.closest<HTMLElement>('[data-ayuda]');
    if (!que || !this.#ventana.contains(que)) return null;
    return { que, en: que === this.#oyentes.tablero ? this.#oyentes.enTablero(x, y) : { ayuda: TEXTOS.get(que)!, caja: que.getBoundingClientRect() } };
  }

  #senalar(x: number, y: number): void {
    if (!this.#globo.hidden) return; // el anillo se queda en lo que se está explicando
    const hay = this.#enPunto(x, y);
    this.#cual = hay?.que ?? null;
    this.#rodear(hay?.en.caja ?? null);
  }

  #pulsar(x: number, y: number): void {
    const hay = this.#enPunto(x, y);
    if (hay?.que === this.#boton) return this.quitar();
    if (!hay) return this.#callar();
    this.#oyentes.mirar(hay.que);
    this.#explicar(hay.que, hay.en, { left: x, top: y, width: 0, height: 0 });
  }

  #rueda(e: WheelEvent): void {
    e.preventDefault();
    this.#callar();
    const que = this.#debajo(e.clientX, e.clientY);
    if (que && this.#oyentes.tablero.contains(que)) return this.#oyentes.rueda(e);
    for (let n = que; n && n !== this.#ventana; n = n.parentElement) {
      if (n.scrollHeight <= n.clientHeight || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
      n.scrollTop += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      return;
    }
  }

  // ---------- Teclado ----------

  #tecla(e: KeyboardEvent): void {
    if (!this.#puesto) return;
    e.stopImmediatePropagation();
    const control = e.ctrlKey || e.metaKey;
    if (e.key === 'F5' || (control && ['s', 'z', 'y'].includes(e.key.toLowerCase()))) return e.preventDefault(); // el navegador recargaría o guardaría la página
    if (control || e.altKey) return;
    if (e.key === 'Escape' || e.key === '?') {
      e.preventDefault();
      return this.quitar();
    }
    const enFranja = this.#mandos.some((b) => b === document.activeElement);
    if (e.key === 'Tab') {
      e.preventDefault();
      return this.#pasar(e.shiftKey ? -1 : 1);
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (enFranja) return; // lo pulsa
      e.preventDefault();
      if (!this.#cual) return;
      if (this.#cual === this.#boton) return this.quitar();
      this.#oyentes.mirar(this.#cual);
      return;
    }
    const paso = FLECHAS[e.key];
    if (!paso) return;
    e.preventDefault();
    if (this.#cual === this.#oyentes.tablero) this.#explicar(this.#cual, this.#oyentes.pasear(...paso));
    else if (this.#cual) this.#pasar(paso[0] + paso[1]);
  }

  /** De una cosa a la siguiente, también las que no se pueden pulsar ahora. */
  #pasar(sentido: number): void {
    const todas = [...this.#mandos, ...[...this.#ventana.querySelectorAll<HTMLElement>('[data-ayuda]')].filter((n) => n.checkVisibility({ visibilityProperty: true }) && !repetido(n))];
    const antes = todas.indexOf(this.#mandos.find((b) => b === document.activeElement) ?? this.#cual!);
    const cual = todas[antes < 0 ? (sentido > 0 ? 0 : todas.length - 1) : (antes + sentido + todas.length) % todas.length]!;
    if (cual instanceof HTMLButtonElement && this.#mandos.includes(cual)) {
      this.#callar();
      return cual.focus();
    }
    this.#capa.focus({ preventScroll: true });
    if (!this.#oyentes.tablero.contains(cual)) cual.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // el tablero se movería por debajo de sus reglas
    this.#explicar(cual, { ayuda: TEXTOS.get(cual)!, caja: cual.getBoundingClientRect() });
  }

  // ---------- Globo ----------

  #rodear(caja: Caja | null): void {
    this.#anillo.hidden = !caja;
    if (caja) Object.assign(this.#anillo.style, { left: `${caja.left - 4}px`, top: `${caja.top - 4}px`, width: `${caja.width + 8}px`, height: `${caja.height + 8}px` });
  }

  /** `punto`: dónde se ha pulsado. Junto a él va el globo si lo explicado es muy grande. */
  #explicar(cual: HTMLElement, { ayuda, caja }: EnTablero, punto: Caja | null = null): void {
    this.#cual = cual;
    this.#rodear(caja);
    const { nombre, texto, tecla } = ayuda;
    const titulo = elemento('h3', '', nombre);
    if (tecla) titulo.append(' ', elemento('kbd', '', tecla));
    const partes: Node[] = [titulo];
    if ('donde' in ayuda) partes.push(elemento('small', '', ayuda.donde));
    partes.push(elemento('p', '', texto));
    if ('ademas' in ayuda) {
      for (const otra of ayuda.ademas) {
        const parrafo = elemento('p', 'ademas');
        parrafo.append(elemento('strong', '', `${otra.nombre}. `), otra.texto);
        partes.push(parrafo);
      }
    }
    this.#globo.replaceChildren(...partes);
    this.#globo.hidden = false;
    const grande = caja && caja.width > window.innerWidth / 3 && caja.height > window.innerHeight / 3;
    this.#colocar(caja && !grande ? caja : (punto ?? { left: window.innerWidth / 2, top: window.innerHeight / 3, width: 0, height: 0 }));
  }

  /** Debajo; si no cabe, encima; y si tampoco, al lado. */
  #colocar({ left, top, width, height }: Caja): void {
    const { offsetWidth: w, offsetHeight: h } = this.#globo;
    const [ancho, alto] = [window.innerWidth, window.innerHeight];
    const entre = (n: number, max: number): number => Math.max(MARGEN, Math.min(max - MARGEN, n));
    let [x, y] = [entre(left + width / 2 - w / 2, ancho - w), top + height + MARGEN + 2];
    if (y + h > alto - MARGEN) {
      y = top - h - MARGEN - 2;
      if (y < MARGEN) {
        y = entre(top + height / 2 - h / 2, alto - h);
        x = left + width + MARGEN + w < ancho ? left + width + MARGEN : entre(left - w - MARGEN, ancho - w);
      }
    }
    Object.assign(this.#globo.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
  }
}
