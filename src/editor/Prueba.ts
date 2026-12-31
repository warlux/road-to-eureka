// Prueba del nivel sin salir del editor (plan, T7.5): el juego se abre en un marco encima, y el editor espera debajo tal como estaba.
import { elemento } from '../juego/dom.ts';
import { CLAVE_PREFERENCIAS } from '../juego/preferencias.ts';
import type { AlEditor, APrueba, Copia } from '../juego/prueba.ts';
import { CLAVE_SONIDO } from '../sonido/opciones.ts';
import type { Nivel } from '../nucleo/nivel.ts';

/** Las opciones del jugador, para que la prueba suene y se vea como su juego. Solo se leen. */
function opcionesDelJugador(): Copia {
  try {
    return Object.fromEntries([CLAVE_SONIDO, CLAVE_PREFERENCIAS].flatMap((clave) => {
      const texto = localStorage.getItem(clave);
      return texto === null ? [] : [[clave, texto]];
    }));
  } catch {
    return {}; // sin permiso: las de fábrica
  }
}

export class Prueba {
  readonly raiz = elemento('section', 'prueba');
  readonly #texto = elemento('p');
  readonly #alCerrar: () => void;
  readonly #alCompletar: () => void;
  #marco: HTMLIFrameElement | null = null;
  #nivel: Nivel | null = null;
  /** Lo que se cambió en las opciones de la última prueba vale para la siguiente. */
  #copia: Copia | null = null;

  constructor(alCerrar: () => void, alCompletar: () => void) {
    this.#alCerrar = alCerrar;
    this.#alCompletar = alCompletar;
    this.raiz.hidden = true;
    this.raiz.setAttribute('aria-label', 'Prueba del nivel');
    const volver = elemento('button', '', 'Volver al editor · F5');
    volver.type = 'button';
    volver.addEventListener('click', () => this.cerrar());
    const barra = elemento('header');
    barra.append(this.#texto, volver);
    this.raiz.append(barra);
    window.addEventListener('message', (e: MessageEvent<AlEditor>) => {
      if (this.#marco && e.source === this.#marco.contentWindow && e.origin === location.origin) this.#oir(e.data);
    });
  }

  get abierta(): boolean {
    return this.#marco !== null;
  }

  /** `texto`: qué se prueba, para la barra. */
  abrir(nivel: Nivel, texto: string): void {
    this.cerrar();
    this.#nivel = nivel;
    this.#texto.className = '';
    this.#texto.textContent = texto;
    this.#marco = elemento('iframe');
    this.#marco.setAttribute('aria-label', 'Nivel en prueba');
    this.#marco.src = new URL('probar.html', document.baseURI).href;
    this.raiz.append(this.#marco);
    this.raiz.hidden = false;
  }

  cerrar(): void {
    if (!this.#marco) return;
    this.#marco.remove();
    this.#marco = null;
    this.#nivel = null;
    this.raiz.hidden = true;
    window.focus();
    this.#alCerrar();
  }

  /** Las teclas van al juego aunque se haya pulsado fuera de él. */
  enfocar(): void {
    this.#marco?.contentWindow?.focus();
  }

  #oir(mensaje: AlEditor): void {
    switch (mensaje.tipo) {
      case 'lista': {
        const orden: APrueba = { tipo: 'empezar', nivel: this.#nivel!, copia: this.#copia ?? opcionesDelJugador() };
        this.#marco!.contentWindow!.postMessage(orden, location.origin);
        this.enfocar();
        break;
      }
      case 'volver':
        this.#copia = mensaje.copia;
        this.cerrar();
        break;
      case 'completado':
        this.#alCompletar();
        break;
      case 'fallo':
        this.#texto.className = 'fallo';
        this.#texto.textContent = `El juego ha fallado con este nivel: ${mensaje.mensaje}`;
        break;
      case 'jugando':
    }
  }
}
