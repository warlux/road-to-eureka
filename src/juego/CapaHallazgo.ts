// Aviso de que se ha dado con algo oculto (plan, 5.11). HTML sobre el área de juego; la animación está en `interfaz.css`.
//
// Hasta que ocurre, la página no debe decir que existan: por eso ni las clases ni la hoja de estilo usan esa palabra.
import { HALLAZGO } from './ajustes.ts';
import { elemento } from './dom.ts';

/** Una casilla puede tener dos: si se dan a la vez, se anuncian juntos; si llega otro mientras se ve uno, después. */
const texto = (cuantos: number, seguido: boolean): string => (cuantos > 1 ? `¡${cuantos === 2 ? 'Dos' : cuantos} secretos encontrados!` : seguido ? '¡Otro secreto encontrado!' : '¡Secreto encontrado!');

export class CapaHallazgo {
  readonly raiz = elemento('div', 'hallazgos');
  /** Los que esperan a que acabe el anterior. */
  #pendientes = 0;
  /** Ms que lleva el que se ve. */
  #t: number | null = null;

  /** Se ve uno, o está a punto. */
  get ocupado(): boolean {
    return this.#t !== null || this.#pendientes > 0;
  }

  encontrado(): void {
    this.#pendientes++;
  }

  limpiar(): void {
    this.#pendientes = 0;
    this.#t = null;
    this.raiz.replaceChildren();
  }

  /** Sale en el mismo instante, por encima del item que se anuncie sobre el carro. */
  pintar(delta: number): void {
    this.raiz.classList.toggle('quieto', delta === 0);
    let seguido = false;
    if (this.#t !== null) {
      this.#t += delta;
      if (this.#t < HALLAZGO.ms) return;
      this.#t = null;
      seguido = true;
      this.raiz.replaceChildren();
    }
    if (!this.#pendientes) return;
    this.#t = 0;
    this.#mostrar(texto(this.#pendientes, seguido));
    this.#pendientes = 0;
  }

  #mostrar(anuncio: string): void {
    const cartel = elemento('div', 'hallazgo');
    cartel.setAttribute('role', 'status');
    const emblema = elemento('div', 'emblema');
    emblema.append(elemento('span', 'duda', '?'), elemento('span', 'estrella', '★'));
    const rotulo = elemento('div', 'rotulo');
    [...anuncio].forEach((letra, i) => {
      const span = elemento('span', '', letra);
      span.style.setProperty('--i', String(i));
      rotulo.append(span);
    });
    cartel.append(emblema, rotulo);
    this.raiz.style.setProperty('--dura', `${HALLAZGO.ms}ms`);
    this.raiz.replaceChildren(elemento('div', 'resplandor'), cartel);
  }
}
