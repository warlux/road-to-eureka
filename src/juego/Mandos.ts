// Los mandos en la pantalla para jugar con el dedo (plan, 5.27): una palanca que sale donde se apoya el pulgar izquierdo y, a la derecha,
// el botón de usar. Escriben en `Teclas`, como el teclado: el juego no sabe con qué se conduce.
import type { Lado } from '../nucleo/pistas.ts';
import { elemento, icono } from './dom.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { ladosDe, PALANCA, seguir } from './palanca.ts';
import type { ResumenHud } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';

export class Mandos {
  readonly raiz = elemento('div', 'mandos');
  readonly #zona = elemento('div', 'zona-palanca');
  readonly #base = elemento('div', 'volante');
  readonly #pomo = elemento('div', 'pomo');
  readonly #usar = elemento('button', 'usar');
  readonly #teclas: Teclas;
  /** El dedo que lleva la palanca, y dónde está su centro. */
  #dedo: { readonly id: number; centro: { x: number; y: number } } | null = null;
  #lados: Lado[] = [];
  #firma = '';

  constructor(teclas: Teclas) {
    this.#teclas = teclas;
    this.raiz.style.setProperty('--radio', `${PALANCA.radio}px`);
    this.#base.append(this.#pomo);
    this.#zona.append(this.#base);
    this.#usar.type = 'button';
    this.#usar.tabIndex = -1;
    this.#usar.setAttribute('aria-label', 'Usar');
    this.raiz.append(this.#zona, this.#usar);

    this.#zona.addEventListener('pointerdown', (e) => {
      if (this.#dedo || e.pointerType === 'mouse') return;
      e.preventDefault();
      this.#zona.setPointerCapture(e.pointerId);
      const { left, top } = this.#zona.getBoundingClientRect();
      this.#dedo = { id: e.pointerId, centro: { x: e.clientX - left, y: e.clientY - top } };
      this.#mover(e);
    });
    this.#zona.addEventListener('pointermove', (e) => {
      if (this.#dedo?.id === e.pointerId) this.#mover(e);
    });
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.#zona.addEventListener(tipo, (e) => {
        if (this.#dedo?.id === e.pointerId) this.soltar();
      });
    }
    this.#usar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.#teclas.toque('Space');
      this.#usar.classList.add('pulsado');
    });
    for (const tipo of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.#usar.addEventListener(tipo, () => this.#usar.classList.remove('pulsado'));
    // Mantener el dedo no abre el menú de «copiar imagen».
    this.raiz.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  #mover(e: PointerEvent): void {
    const dedo = this.#dedo!;
    const { left, top } = this.#zona.getBoundingClientRect();
    const donde = { x: e.clientX - left, y: e.clientY - top };
    dedo.centro = seguir(dedo.centro, donde);
    const [dx, dy] = [donde.x - dedo.centro.x, donde.y - dedo.centro.y];
    this.#lados = ladosDe(dx, dy, this.#lados);
    this.#teclas.dirigir(this.#lados);
    this.#base.classList.add('activa');
    this.#base.style.left = `${dedo.centro.x}px`;
    this.#base.style.top = `${dedo.centro.y}px`;
    this.#pomo.style.transform = `translate(${dx}px, ${dy}px)`;
    for (const l of ['N', 'S', 'E', 'O'] as const) this.#base.classList.toggle(`hacia-${l}`, this.#lados.at(-1) === l);
  }

  /** Vuelve a su sitio, y el carro se para. */
  soltar(): void {
    this.#dedo = null;
    this.#lados = [];
    this.#teclas.dirigir([]);
    this.#base.className = 'volante';
    this.#base.removeAttribute('style');
    this.#pomo.removeAttribute('style');
  }

  /** El botón enseña lo que se va a usar. `saltable`: con él se sigue tras perder una vida. */
  mostrar({ elegido, items, escudoActivo }: ResumenHud, saltable: boolean): void {
    const firma = JSON.stringify([elegido, items, escudoActivo, saltable]);
    if (firma === this.#firma) return;
    this.#firma = firma;
    const cantidad = items.find((i) => i.item === elegido)?.cantidad ?? 0;
    this.#usar.classList.toggle('vacio', !elegido && !saltable);
    this.#usar.classList.toggle('encendido', elegido === 'escudo' && escudoActivo);
    this.#usar.replaceChildren(
      ...(saltable ? [elemento('span', 'seguir', 'Seguir')] : elegido ? [icono(IMAGENES_ITEMS[elegido]), ...(cantidad ? [elemento('span', 'cantidad', String(cantidad))] : [])] : []),
    );
  }
}
