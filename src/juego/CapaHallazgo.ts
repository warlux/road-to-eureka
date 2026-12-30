// Aviso de que se ha dado con algo oculto (plan, 5.11). HTML sobre el área de juego; la animación está en `interfaz.css`.
//
// Hasta que ocurre, la página no debe decir que existan: por eso ni las clases ni la hoja de estilo usan esa palabra.
import { HALLAZGO } from './ajustes.ts';
import { elemento } from './dom.ts';

const TEXTO = '¡Secreto encontrado!';

export class CapaHallazgo {
  readonly raiz = elemento('div', 'hallazgos');
  /** Los que esperan su turno. */
  #pendientes = 0;
  #espera = 0;
  /** Ms que lleva el que se ve. */
  #t: number | null = null;

  encontrado(): void {
    if (!this.#pendientes) this.#espera = 0;
    this.#pendientes++;
  }

  limpiar(): void {
    this.#pendientes = 0;
    this.#t = null;
    this.raiz.replaceChildren();
  }

  /** `ocupado`: hay un item anunciándose. Va primero (5.11), pero sin hacer esperar para siempre. */
  pintar(delta: number, ocupado: boolean): void {
    this.raiz.classList.toggle('quieto', delta === 0);
    if (this.#t !== null) {
      this.#t += delta;
      if (this.#t < HALLAZGO.ms) return;
      this.#t = null;
      this.raiz.replaceChildren();
    }
    if (!this.#pendientes) return;
    this.#espera += delta;
    if (ocupado && this.#espera < HALLAZGO.esperaMaxMs) return;
    this.#pendientes--;
    this.#espera = 0;
    this.#t = 0;
    this.#mostrar();
  }

  #mostrar(): void {
    const cartel = elemento('div', 'hallazgo');
    cartel.setAttribute('role', 'status');
    const emblema = elemento('div', 'emblema');
    emblema.append(elemento('span', 'duda', '?'), elemento('span', 'estrella', '★'));
    const rotulo = elemento('div', 'rotulo');
    [...TEXTO].forEach((letra, i) => {
      const span = elemento('span', '', letra);
      span.style.setProperty('--i', String(i));
      rotulo.append(span);
    });
    cartel.append(emblema, rotulo);
    this.raiz.style.setProperty('--dura', `${HALLAZGO.ms}ms`);
    this.raiz.replaceChildren(elemento('div', 'resplandor'), cartel);
  }
}
