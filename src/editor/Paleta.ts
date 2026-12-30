// Las piezas que se pueden poner, en tres pestañas. Se eligen con un clic o se arrastran a la rejilla (plan, 9.1).
import { elemento } from '../juego/dom.ts';
import { CATALOGO, type Pestana, type Pieza } from './catalogo.ts';
import { pintarSello, type Imagenes } from './dibujo.ts';
import { medidas, type Sello } from './sellos.ts';

/** Lo que mide una casilla en la muestra, en px. */
const LADO = 60;
/** Lo que hay que mover el ratón para que un clic sea un arrastre, en px. */
const UMBRAL = 5;

export interface OyentesPaleta {
  readonly elegir: (sello: Sello) => void;
  /** Se está arrastrando la pieza por ese punto de la página. */
  readonly arrastrar: (sello: Sello, x: number, y: number) => void;
  readonly soltar: (sello: Sello, x: number, y: number) => void;
  readonly cancelar: () => void;
}

export class Paleta {
  readonly caja = elemento('section', 'paleta');
  readonly #oyentes: OyentesPaleta;
  readonly #imagenes: Imagenes;
  readonly #piezas = new Map<Sello, HTMLButtonElement>();
  readonly #muestras: (() => void)[] = [];
  #arrastre: { readonly sello: Sello; readonly puntero: number; readonly x: number; readonly y: number; movido: boolean } | null = null;
  /** El clic que llega al soltar un arrastre no elige la pieza. */
  #ignorarClic = false;

  constructor(imagenes: Imagenes, oyentes: OyentesPaleta) {
    this.#imagenes = imagenes;
    this.#oyentes = oyentes;
    const lista = elemento('div', 'pestanas');
    lista.setAttribute('role', 'tablist');
    const paneles = CATALOGO.map((p) => this.#crearPanel(p));
    const botones = CATALOGO.map(({ nombre }, i) => {
      const boton = elemento('button', '', nombre);
      boton.type = 'button';
      boton.setAttribute('role', 'tab');
      boton.addEventListener('mousedown', (e) => e.preventDefault());
      boton.addEventListener('click', () => abrir(i));
      return boton;
    });
    const abrir = (cual: number): void => {
      paneles.forEach((p, i) => (p.hidden = i !== cual));
      botones.forEach((b, i) => b.setAttribute('aria-selected', String(i === cual)));
    };
    lista.append(...botones);
    this.caja.setAttribute('aria-label', 'Piezas');
    this.caja.append(lista, ...paneles);
    abrir(0);
    this.repintar();
  }

  /** Resalta la pieza con la que se está trabajando. */
  marcar(sello: Sello | null): void {
    for (const [s, boton] of this.#piezas) boton.setAttribute('aria-pressed', String(s === sello));
  }

  /** Hay una pieza en el aire. */
  get arrastrando(): boolean {
    return this.#arrastre?.movido ?? false;
  }

  cancelar(): void {
    if (!this.#arrastre) return;
    this.#ignorarClic = this.#arrastre.movido;
    this.#arrastre = null;
    this.#oyentes.cancelar();
  }

  /** Rehace las muestras: al cargar un dibujo. */
  repintar(): void {
    for (const pintar of this.#muestras) pintar();
  }

  #crearPanel({ nombre, piezas }: Pestana): HTMLElement {
    const panel = elemento('div', 'piezas');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', nombre);
    panel.append(...piezas.map((p) => this.#crearPieza(p, nombre !== 'Pistas')));
    return panel;
  }

  #crearPieza({ nombre, sello }: Pieza, conNombre: boolean): HTMLElement {
    const boton = elemento('button', `pieza${medidas(sello).ancho > 1 ? ' larga' : ''}`);
    boton.type = 'button';
    boton.title = nombre;
    boton.setAttribute('aria-label', nombre);
    const muestra = elemento('canvas');
    const { ancho, alto } = medidas(sello);
    boton.append(muestra, ...(conNombre ? [elemento('span', '', nombre)] : []));
    this.#muestras.push(() => {
      const escala = window.devicePixelRatio || 1;
      const lado = LADO * escala;
      Object.assign(muestra, { width: Math.round(ancho * lado), height: Math.round(alto * lado) });
      Object.assign(muestra.style, { width: `${ancho * LADO}px`, height: `${alto * LADO}px` });
      // Los objetos ocupan solo el centro de su dibujo: se amplían para que se distingan.
      const zoom = sello.clase === 'objeto' ? 1.5 : 1;
      const margen = ((1 - zoom) / 2) * lado;
      pintarSello(muestra.getContext('2d')!, sello, this.#imagenes, { x: margen, y: margen, lado: lado * zoom, escala }, { x: 0, y: 0 });
    });

    boton.addEventListener('mousedown', (e) => e.preventDefault()); // no coge el foco: los atajos siguen en la rejilla
    boton.addEventListener('pointerdown', (e) => {
      this.#ignorarClic = false;
      if (e.button !== 0 || this.#arrastre) return;
      this.#arrastre = { sello, puntero: e.pointerId, x: e.clientX, y: e.clientY, movido: false };
      boton.setPointerCapture(e.pointerId);
    });
    boton.addEventListener('pointermove', (e) => {
      const a = this.#arrastre;
      if (a?.puntero !== e.pointerId) return;
      a.movido ||= Math.hypot(e.clientX - a.x, e.clientY - a.y) > UMBRAL;
      if (a.movido) this.#oyentes.arrastrar(sello, e.clientX, e.clientY);
    });
    boton.addEventListener('pointerup', (e) => {
      const a = this.#arrastre;
      if (a?.puntero !== e.pointerId) return;
      this.#arrastre = null;
      this.#ignorarClic = a.movido;
      if (a.movido) this.#oyentes.soltar(sello, e.clientX, e.clientY);
    });
    boton.addEventListener('pointercancel', () => this.cancelar());
    boton.addEventListener('lostpointercapture', () => this.cancelar());
    boton.addEventListener('contextmenu', (e) => e.preventDefault());
    boton.addEventListener('click', () => {
      if (this.#ignorarClic) this.#ignorarClic = false;
      else this.#oyentes.elegir(sello);
    });
    this.#piezas.set(sello, boton);
    return boton;
  }
}
