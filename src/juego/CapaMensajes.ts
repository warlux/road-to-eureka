// Dibuja los mensajes que suben desde el carro (plan, 5.17). HTML; lo mueve cada fotograma, así que se detiene con la pausa.
import type { Evento } from '../nucleo/sim/estado.ts';
import { MENSAJE } from './ajustes.ts';
import { elemento } from './dom.ts';
import { Mensajes, textoDe, type Mensaje } from './mensajes.ts';

const frena = (t: number): number => 1 - (1 - t) ** 3;

export class CapaMensajes {
  readonly raiz = elemento('div', 'avisos');
  readonly #mensajes = new Mensajes();
  readonly #fichas = new Map<Mensaje, { readonly div: HTMLElement; subida: number }>();

  /** `espera`: ms hasta que se vea lo que diga. */
  ocurre(e: Evento, espera = 0): void {
    const texto = textoDe(e);
    if (texto) this.#mensajes.agregar(texto, espera);
  }

  limpiar(): void {
    this.#mensajes.limpiar();
    this.#fichas.clear();
    this.raiz.replaceChildren();
  }

  /** `carro`: su centro. `lado`: tamaño de una casilla. `libre`: a qué altura sobre el carro acaba lo que ya haya ahí. En px de la página. */
  pintar(delta: number, carro: { readonly x: number; readonly y: number }, lado: number, libre: number): void {
    this.#mensajes.avanzar(delta);
    const { lista } = this.#mensajes;
    for (const [m, { div }] of this.#fichas) {
      if (lista.includes(m)) continue;
      div.remove();
      this.#fichas.delete(m);
    }
    for (const m of lista) {
      let ficha = this.#fichas.get(m);
      if (!ficha) {
        const div = elemento('div', `mensaje${m.pierde ? ' pierde' : m.tono ? ` ${m.tono}` : ''}`);
        for (const l of m.lineas) {
          const linea = elemento('span', '', l);
          linea.dataset.texto = l; // el contorno es una copia por detrás
          div.append(linea);
        }
        this.raiz.append(div);
        this.#fichas.set(m, (ficha = { div, subida: 0 }));
      }
      const { div } = ficha;
      const t = Math.max(0, m.t);
      const altoLinea = div.offsetHeight / m.lineas.length;
      // Los que empujan apartan con suavidad.
      ficha.subida += (m.empuje * altoLinea - ficha.subida) * (1 - Math.exp(-delta / 60));
      const y = carro.y - Math.max(MENSAJE.separacion * lado, libre) - MENSAJE.sube * lado * frena(t / MENSAJE.ms) - ficha.subida;
      div.style.transform = `translate(${carro.x}px, ${y}px) translate(-50%, -100%) scale(${0.7 + 0.3 * frena(Math.min(1, t / MENSAJE.entraMs))})`;
      div.style.opacity = String(Math.min(1, t / MENSAJE.entraMs, (MENSAJE.ms - t) / MENSAJE.saleMs));
    }
  }
}
