// Los mandos en la pantalla para jugar con el dedo (plan, 5.27): una palanca que sale donde se apoya el pulgar izquierdo y, a la derecha,
// el botón de usar. Escriben en `Teclas`, como el teclado: el juego no sabe con qué se conduce.
import { elemento, icono } from './dom.ts';
import { mostrarRecarga } from './Hud.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import type { ResumenHud } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';
import { Volante } from './Volante.ts';

export class Mandos {
  readonly raiz = elemento('div', 'mandos');
  readonly #volante: Volante;
  readonly #usar = elemento('button', 'usar');
  readonly #teclas: Teclas;
  #firma = '';

  constructor(teclas: Teclas) {
    this.#teclas = teclas;
    this.#volante = new Volante(teclas);
    this.#usar.type = 'button';
    this.#usar.tabIndex = -1;
    this.#usar.setAttribute('aria-label', 'Usar');
    this.raiz.append(this.#volante.raiz, this.#usar);

    this.#usar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.#teclas.toque('Space');
      this.#usar.classList.add('pulsado');
    });
    for (const tipo of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.#usar.addEventListener(tipo, () => this.#usar.classList.remove('pulsado'));
    // Mantener el dedo no abre el menú de «copiar imagen».
    this.raiz.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Suelta la palanca: el carro se para. */
  soltar(): void {
    this.#volante.soltar();
  }

  /** El botón enseña lo que se va a usar. `saltable`: con él se sigue tras perder una vida. */
  mostrar({ elegido, items, escudoActivo }: ResumenHud, saltable: boolean, recarga: number): void {
    mostrarRecarga(this.#usar, elegido === 'escudo' && !saltable ? recarga : 0);
    const firma = JSON.stringify([elegido, items, escudoActivo, saltable]);
    if (firma === this.#firma) return;
    this.#firma = firma;
    const { cantidad = 0, lleno = false } = items.find((i) => i.item === elegido) ?? {};
    this.#usar.classList.toggle('vacio', !elegido && !saltable);
    this.#usar.classList.toggle('encendido', elegido === 'escudo' && escudoActivo);
    this.#usar.replaceChildren(
      ...(saltable ? [elemento('span', 'seguir', 'Seguir')] : elegido ? [icono(IMAGENES_ITEMS[elegido]), ...(cantidad ? [elemento('span', `cantidad${lleno ? ' tope' : ''}`, String(cantidad))] : []), ...(elegido === 'escudo' ? [elemento('i', 'recarga')] : [])] : []),
    );
  }
}
