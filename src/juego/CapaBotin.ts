// Lo que se lleva el ladrón (plan, T5.7): sale de los marcadores, con su cantidad, y acaba en su boca. Es el viaje contrario al de lo
// que se consigue (`CapaAvisos`). HTML; lo mueve cada fotograma, así que se detiene con la pausa.
import { ROBO } from './ajustes.ts';
import { elemento, icono } from './dom.ts';
import { IMAGENES_ITEMS, type DibujoItem } from './imagenesItems.ts';
import { llegaEn, saleEn, type Pieza } from './robo.ts';

interface Punto {
  readonly x: number;
  readonly y: number;
}

interface Ficha {
  readonly raiz: HTMLElement;
  readonly dibujo: HTMLElement;
  readonly texto: HTMLElement | null;
  readonly pieza: Pieza;
  /** Su marcador, en px de la página. */
  desde: Punto | null;
}

const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Parte de su viaje en la que aún se está desprendiendo de su sitio. */
const ARRANCA = 0.3;

export class CapaBotin {
  readonly raiz = elemento('div', 'avisos');
  readonly #destino: (item: DibujoItem) => HTMLElement;
  readonly #alSalir: (item: DibujoItem) => void;
  #fichas: Ficha[] = [];
  #t = 0;

  /** `destino`: el marcador de cada item. `alSalir`: se llama cuando la primera pieza de cada clase sale del suyo. */
  constructor(destino: (item: DibujoItem) => HTMLElement, alSalir: (item: DibujoItem) => void) {
    this.#destino = destino;
    this.#alSalir = alSalir;
  }

  limpiar(): void {
    this.#fichas = [];
    this.raiz.replaceChildren();
  }

  robado(piezas: readonly Pieza[]): void {
    this.limpiar();
    this.#t = 0;
    this.#fichas = piezas.map((pieza) => {
      const raiz = elemento('div', 'aviso botin');
      const dibujo = icono(IMAGENES_ITEMS[pieza.item], 'grande');
      const texto = pieza.texto ? elemento('div', 'texto', pieza.texto) : null;
      raiz.append(dibujo, ...(texto ? [texto] : []));
      raiz.hidden = true;
      this.raiz.append(raiz);
      return { raiz, dibujo, texto, pieza, desde: null };
    });
  }

  /** `boca`: la del ladrón. `lado`: tamaño de una casilla. En px de la página. `escala`: la de los marcadores. */
  pintar(delta: number, boca: Punto | null, lado: number, escala: number): void {
    if (!this.#fichas.length) return;
    this.#t += delta;
    const total = this.#fichas.length;
    if (!boca || this.#t >= llegaEn(total - 1, total)) return this.limpiar();
    this.#fichas.forEach((f, n) => {
      const v = (this.#t - saleEn(n, total)) / ROBO.vuelaMs;
      f.raiz.hidden = v < 0 || v >= 1;
      if (f.raiz.hidden) return;
      if (!f.desde) {
        const caja = this.#destino(f.pieza.item).getBoundingClientRect();
        const marco = this.raiz.getBoundingClientRect();
        f.desde = { x: caja.x + caja.width / 2 - marco.x, y: caja.y + caja.height / 2 - marco.y };
        if (f.pieza.texto) this.#alSalir(f.pieza.item);
      }
      const { desde } = f;
      // Se resiste un momento en su sitio y sale disparada, en curva.
      const s = Math.max(0, (v - ARRANCA) / (1 - ARRANCA)) ** 2;
      const [dx, dy] = [boca.x - desde.x, boca.y - desde.y];
      const comba = Math.sin(Math.PI * s) * 0.16 * (n % 2 ? 1 : -1);
      const tira = Math.min(1, v / ARRANCA);
      const x = mezcla(desde.x, boca.x, s) - dy * comba + (s ? 0 : Math.sin(v * 90) * 2.5 * tira);
      const y = mezcla(desde.y, boca.y, s) + dx * comba;
      const tamano = mezcla(mezcla(0.8, 1.5, tira) * escala, (0.5 * lado) / 100, s) * (1 - 0.55 * Math.max(0, (s - 0.75) / 0.25));
      f.raiz.style.transform = `translate(${x}px, ${y}px)`;
      f.dibujo.style.transform = `translate(-50%, -50%) scale(${tamano}) rotate(${s * 300 * (n % 2 ? 1 : -1)}deg)`;
      if (!f.texto) return;
      f.texto.style.transform = `translate(-50%, ${26 * tamano}px)`;
      f.texto.style.opacity = String(Math.min(1, 3 * tira) * (1 - Math.max(0, (s - 0.8) / 0.2)));
    });
  }
}
