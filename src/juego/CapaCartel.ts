// El cartel que se está leyendo (plan, 5.23), que lo dice el mecánico (5.25): una tabla de madera que baja colgando desde el borde del área de juego, o que asoma desde
// abajo si arriba estorba. HTML; lo mueve cada fotograma, así que se detiene con la pausa. Qué se lee y cuánto dura está en `carteles.ts`.
import { trozosDeCartel } from '../nucleo/nombre.ts';
import { CARTEL } from './ajustes.ts';
import { hueco, Lectura, sitioDe, type Sitio } from './carteles.ts';
import { conDedo } from './dedo.ts';
import { elemento } from './dom.ts';
import type { EscenaNivel } from './EscenaNivel.ts';
import type { Rect } from './guia.ts';
import { retratoMecanico } from './retrato.ts';
import { conSignos, dibujarSigno } from './signos.ts';

/** Lo que dice un cartel, con sus teclas dibujadas como teclas. Es texto de cualquiera: nunca se interpreta como HTML. */
export const contenidoCartel = (texto: string): Node[] => {
  const trozos = trozosDeCartel(texto);
  return (conDedo() ? conSignos(trozos) : trozos).map((t) => (typeof t === 'string' ? dibujarSigno(t) : t.tecla ? elemento('kbd', '', t.texto) : document.createTextNode(t.texto)));
};

export interface EntornoCartel {
  /** El área de juego y lo que tiene encima, en px de la página. */
  readonly area: Rect;
  readonly estorbos: () => readonly Rect[];
  /** Arriba hay otro anuncio. */
  readonly anuncio: boolean;
}

export class CapaCartel {
  readonly raiz = elemento('div', 'avisos');
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  readonly #lectura = new Lectura();
  #tabla: HTMLElement | null = null;
  /** Dónde ha quedado, y con qué alrededor se calculó. */
  #caja: Rect = { x: 0, y: 0, ancho: 0, alto: 0 };
  #sitio = '';

  constructor() {
    this.raiz.setAttribute('role', 'status');
  }

  limpiar(): void {
    this.#lectura.limpiar();
    this.#quitar();
  }

  /** Devuelve `true` si empieza a verse uno. */
  pintar(delta: number, escena: EscenaNivel, entorno: EntornoCartel): boolean {
    const nuevo = this.#lectura.avanzar(delta, escena.cartel, () => this.#elegirSitio(escena, entorno));
    if (entorno.anuncio) this.#lectura.apartar();
    const { actual } = this.#lectura;
    if (!actual) {
      this.#quitar();
      return false;
    }
    if (nuevo || !this.#tabla?.classList.contains(actual.sitio)) {
      this.#quitar();
      this.#tabla = this.#crear(actual.texto);
      this.#tabla.classList.add(actual.sitio);
      this.raiz.append(this.#tabla);
    }
    // Los marcadores también pueden cambiar mientras se lee: al coger algo, o en el primer fotograma del nivel.
    const estorbos = entorno.estorbos();
    const sitio = JSON.stringify([entorno.area, estorbos]);
    if (sitio !== this.#sitio) {
      this.#sitio = sitio;
      this.#caja = this.#colocar(this.#tabla, actual.sitio, entorno.area, estorbos);
    }
    const quieto = this.#movimientoReducido.matches;
    const entra = Math.min(1, actual.t / CARTEL.entraMs);
    const sale = actual.sale === null ? 0 : actual.sale / CARTEL.saleMs;
    const signo = actual.sitio === 'arriba' ? -1 : 1;
    // Cae, se pasa un poco y se queda meciéndose cada vez menos.
    const baja = 1 + 2.2 * (entra - 1) ** 3 + 1.2 * (entra - 1) ** 2;
    const lejos = quieto ? 0 : signo * (1 - baja + sale ** 2) * (this.#caja.alto * 1.4 + 20);
    const mece = quieto || actual.sitio === 'abajo' ? 0 : 1.6 * Math.exp(-actual.t / 520) * Math.sin(actual.t / 110);
    this.#tabla.style.transform = `translate(${this.#caja.x}px, ${this.#caja.y + lejos}px) rotate(${mece}deg)`;
    this.#tabla.style.opacity = String(Math.min(1, entra * 2) * (1 - sale));
    return nuevo;
  }

  #quitar(): void {
    this.#tabla?.remove();
    this.#tabla = null;
    this.#sitio = ''; // el siguiente se coloca de nuevo
  }

  #crear(texto: string): HTMLElement {
    const tabla = elemento('div', 'cartel');
    const letra = elemento('p');
    letra.append(...contenidoCartel(texto));
    tabla.append(retratoMecanico(), letra);
    return tabla;
  }

  /** Lo mide en los dos sitios antes de elegir. */
  #elegirSitio(escena: EscenaNivel, entorno: EntornoCartel): Sitio {
    const prueba = this.#crear(escena.cartel!.texto);
    prueba.style.visibility = 'hidden';
    this.raiz.append(prueba);
    const estorbos = entorno.estorbos();
    const camino = (s: Sitio): number => escena.caminoBajo(this.#colocar(prueba, s, entorno.area, estorbos), entorno.area);
    const [arriba, abajo] = [camino('arriba'), camino('abajo')];
    prueba.remove();
    const { x, y, previa, mira } = escena.sim.estado.carro;
    return sitioDe(x === previa.x && y === previa.y ? null : mira, { arriba, abajo }, { arriba: entorno.anuncio, abajo: false });
  }

  /** Centrado en el área, sin tocar los marcadores: se estrecha lo que haga falta. */
  #colocar(tabla: HTMLElement, sitio: Sitio, area: Rect, lista: readonly Rect[]): Rect {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const margen = CARTEL.margen * rem;
    const centro = area.x + area.ancho / 2;
    // Abajo, lo que haya en el centro lo empuja hacia arriba.
    const suelo = Math.min(area.y + area.alto, ...lista.filter((e) => e.x < centro && e.x + e.ancho > centro && e.y > area.y + area.alto / 2).map((e) => e.y));
    const maximo = area.ancho * CARTEL.ancho;
    tabla.style.maxWidth = `${maximo}px`;
    let caja: Rect = { x: 0, y: 0, ancho: 0, alto: 0 };
    // Al estrecharse crece, y con más alto puede tocar otra cosa: con dos vueltas basta.
    for (let i = 0; i < 2; i++) {
      const alto = tabla.offsetHeight;
      const y = sitio === 'arriba' ? area.y + margen : suelo - margen - alto;
      const libre = hueco(area, y, alto, lista);
      tabla.style.maxWidth = `${Math.min(maximo, libre.ancho - 2 * margen)}px`;
      const ancho = tabla.offsetWidth;
      const x = Math.min(Math.max(centro - ancho / 2, libre.x + margen), libre.x + libre.ancho - margen - ancho);
      caja = { x, y: sitio === 'arriba' ? y : suelo - margen - tabla.offsetHeight, ancho, alto: tabla.offsetHeight };
    }
    return caja;
  }
}
