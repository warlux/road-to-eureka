// Dibuja los avisos de lo conseguido (plan, 5.9): suben sobre el carro y vuelan a su casilla del HUD.
// Es HTML por encima de todo menos de los menús. Lo mueve cada fotograma, así que se detiene con la pausa.
import type { ItemId } from '../nucleo/items.ts';
import { AVISO } from './ajustes.ts';
import { aspecto, avance, Avisos, esEspecial, ganancia, textoAviso, type Aviso } from './avisos.ts';
import { elemento, icono } from './dom.ts';
import { IMAGENES_ITEMS, type DibujoItem } from './imagenesItems.ts';

interface Punto {
  readonly x: number;
  readonly y: number;
}

interface Ficha {
  readonly raiz: HTMLElement;
  readonly dibujo: HTMLElement;
  readonly brillo: HTMLElement;
  readonly texto: HTMLElement;
  /** Donde estaba el item al recogerlo. */
  readonly desde: Punto;
}

/** Mitad del dibujo de un item, en casillas. */
const MEDIO_DIBUJO = 0.24;

const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;
const frena = (t: number): number => 1 - (1 - t) ** 3;
const acelera = (t: number): number => t * t * (3 - 2 * t);

export class CapaAvisos {
  readonly raiz = elemento('div', 'avisos');
  readonly #avisos = new Avisos();
  readonly #fichas = new Map<Aviso, Ficha>();
  readonly #destino: (item: ItemId) => HTMLElement;
  readonly #alLlegar: (item: ItemId) => void;
  /** Hasta qué altura sobre el carro llega el que está quieto, en px de la página. */
  ocupa = 0;

  /** `destino`: donde acaba cada item. `alLlegar`: se llama cuando el suyo llega. */
  constructor(destino: (item: ItemId) => HTMLElement, alLlegar: (item: ItemId) => void) {
    this.#destino = destino;
    this.#alLlegar = alLlegar;
  }

  /** `desde`: dónde está el item, en px de la página. Lo que no es una ganancia se ignora. */
  recogido(item: ItemId, desde: Punto): void {
    const cantidad = ganancia(item);
    if (cantidad === null) return;
    const aviso = this.#avisos.agregar(item, cantidad);
    if (this.#fichas.has(aviso)) return;
    const ficha: Ficha = {
      raiz: elemento('div', `aviso${esEspecial(item) ? ' especial' : ''}`),
      dibujo: icono(IMAGENES_ITEMS[item as DibujoItem], 'grande'),
      brillo: elemento('div', 'brillo'),
      texto: elemento('div', 'texto'),
      desde,
    };
    ficha.raiz.append(ficha.brillo, ficha.dibujo, ficha.texto);
    this.raiz.append(ficha.raiz);
    this.#fichas.set(aviso, ficha);
  }

  limpiar(): void {
    this.#avisos.limpiar();
    this.#fichas.clear();
    this.raiz.replaceChildren();
  }

  /** `carro`: su centro. `lado`: tamaño de una casilla. En px de la página. `escala`: la de los marcadores. */
  pintar(delta: number, carro: Punto, lado: number, escala: number): void {
    for (const llegado of this.#avisos.avanzar(delta)) {
      this.#fichas.get(llegado)?.raiz.remove();
      this.#fichas.delete(llegado);
      this.#alLlegar(llegado.item);
    }
    this.ocupa = 0;
    for (const [aviso, ficha] of this.#fichas) this.#colocar(aviso, ficha, carro, lado, escala);
  }

  #colocar(aviso: Aviso, { raiz, dibujo, brillo, texto, desde }: Ficha, carro: Punto, lado: number, marcadores: number): void {
    const t = avance(aviso);
    const contenido = textoAviso(aviso);
    if (texto.textContent !== contenido) texto.textContent = contenido;
    const normal = lado / 100; // el dibujo mide 100 px, como una casilla
    const { ampliacion } = aspecto(aviso.item);
    const grande = normal * ampliacion;
    /** Del centro del dibujo al texto. */
    const alTexto = MEDIO_DIBUJO * lado * ampliacion;
    const arriba = { x: carro.x, y: carro.y - AVISO.separacion * lado - texto.offsetHeight - alTexto };
    let [x, y, escala] = [arriba.x, arriba.y, grande];
    let alfaTexto = 1;
    if (aviso.fase !== 'vuela') this.ocupa = carro.y - arriba.y + alTexto;
    if (aviso.fase === 'sube') {
      const s = frena(t);
      [x, y, escala] = [mezcla(desde.x, arriba.x, s), mezcla(desde.y, arriba.y, s), mezcla(normal, grande, s)];
      alfaTexto = t;
    } else if (aviso.fase === 'vuela') {
      const caja = this.#destino(aviso.item).getBoundingClientRect();
      const marco = this.raiz.getBoundingClientRect();
      const s = acelera(t);
      x = mezcla(arriba.x, caja.x + caja.width / 2 - marco.x, s);
      y = mezcla(arriba.y, caja.y + caja.height / 2 - marco.y, s);
      escala = mezcla(grande, 0.8 * marcadores, s);
      alfaTexto = Math.max(0, 1 - 3 * t);
    }
    // Cada vez que se suma algo, da un pequeño bote.
    const bote = 1 + 0.18 * Math.max(0, 1 - aviso.desdeSuma / AVISO.boteMs);
    raiz.style.transform = `translate(${x}px, ${y}px)`;
    dibujo.style.transform = `translate(-50%, -50%) scale(${escala * bote})`;
    const halo = aviso.fase === 'sube' ? t : aviso.fase === 'vuela' ? Math.max(0, 1 - 2 * t) : 1;
    brillo.style.opacity = String(halo);
    brillo.style.transform = `translate(-50%, -50%) scale(${escala * bote}) rotate(${aviso.desdeSuma * 0.04}deg)`;
    texto.style.opacity = String(alfaTexto);
    texto.style.transform = `translate(-50%, ${alTexto}px) scale(${bote})`;
  }
}
