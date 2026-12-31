// Cómo está el nivel (plan, T7.10): una línea siempre al día y, al abrirla, la lista de avisos. Nunca impide nada.
import { elemento } from '../juego/dom.ts';
import type { Aviso } from '../nucleo/analisis.ts';
import { textoCasilla } from '../nucleo/descripcion.ts';
import type { Casilla } from '../nucleo/nivel.ts';
import type { EstadoNivel } from './estadoNivel.ts';

/** Casillas que se nombran en la lista; el resto se cuenta. */
const NOMBRADAS = 4;
const SIGNO: Readonly<Record<EstadoNivel['tono'], string>> = { bien: '✓', falta: '…', avisos: '!', mirando: '' };

export interface OyentesAvisos {
  readonly desarrollo: (si: boolean) => void;
  readonly irA: (casilla: Casilla) => void;
}

export class PanelAvisos {
  readonly caja = elemento('section', 'avisos');
  readonly #oyentes: OyentesAvisos;
  /** La línea que lo resume, y abre y cierra la lista. */
  readonly linea = elemento('button', 'estado-nivel');
  readonly #signo = elemento('i');
  readonly #texto = elemento('span');
  readonly #lista = elemento('ul');
  #desarrollo!: HTMLInputElement;
  readonly #nota = elemento('p', 'nota');
  #avisos: readonly Aviso[] = [];
  #abierta = false;
  readonly #filas = new Map<Aviso, HTMLElement>();

  constructor(oyentes: OyentesAvisos) {
    this.#oyentes = oyentes;
    this.caja.setAttribute('aria-label', 'Cómo está el nivel');
    this.linea.type = 'button';
    this.linea.setAttribute('aria-live', 'polite');
    this.linea.addEventListener('mousedown', (e) => e.preventDefault());
    this.linea.addEventListener('click', () => this.alternar());
    this.linea.append(this.#signo, this.#texto);
    this.caja.append(this.linea, this.#lista);
    this.#abrir(false);
  }

  /** Va con los datos del nivel. */
  get desarrollo(): HTMLElement {
    const etiqueta = elemento('label', 'interruptor');
    this.#desarrollo = elemento('input');
    this.#desarrollo.type = 'checkbox';
    etiqueta.title = 'No está pensado para completarse: no se avisa de la meta ni se publica';
    etiqueta.append(this.#desarrollo, 'Nivel de desarrollo');
    this.#desarrollo.addEventListener('change', () => {
      this.#oyentes.desarrollo(this.#desarrollo.checked);
      this.#desarrollo.blur(); // Espacio y los atajos vuelven a la rejilla
    });
    return etiqueta;
  }

  /** Va en la barra de abajo. */
  get nota(): HTMLElement {
    return this.#nota;
  }

  /** Si lo que se está haciendo está a salvo. */
  anotar(texto: string, mal: boolean): void {
    this.#nota.textContent = texto;
    this.#nota.classList.toggle('mal', mal);
  }

  /** Abre o cierra la lista. Sin nada que enseñar, no hace nada. */
  alternar(): void {
    this.#abrir(!this.#abierta);
  }

  #abrir(si: boolean): void {
    this.#abierta = si;
    const hay = this.#avisos.length > 0;
    this.#lista.hidden = !si || !hay;
    this.linea.classList.toggle('con-lista', hay);
    if (hay) this.linea.setAttribute('aria-expanded', String(si));
    else this.linea.removeAttribute('aria-expanded');
    this.linea.title = hay ? `${si ? 'Cerrar' : 'Ver'} la lista (V)` : '';
  }

  mostrar({ tono, texto, avisos }: EstadoNivel, desarrollo: boolean): void {
    if (this.#desarrollo) this.#desarrollo.checked = desarrollo;
    this.linea.dataset.tono = tono;
    this.#signo.textContent = SIGNO[tono];
    if (this.#texto.textContent !== texto) this.#texto.textContent = texto;
    if (this.#avisos === avisos || (!avisos.length && !this.#avisos.length)) return; // la lista no pierde el sitio por el que se iba
    // Otro análisis con lo mismo: tampoco.
    const igual = JSON.stringify(avisos) === JSON.stringify(this.#avisos);
    if (igual) return;
    this.#avisos = avisos;
    this.#filas.clear();
    this.#lista.replaceChildren(...avisos.map((a) => this.#fila(a, tono)));
    this.#lista.scrollTop = 0;
    this.#abrir(this.#abierta);
  }

  /** Cada clic lleva a la siguiente de sus casillas. */
  #fila(aviso: Aviso, tono: EstadoNivel['tono']): HTMLElement {
    const { mensaje, casillas } = aviso;
    const fila = elemento('li', tono === 'falta' ? 'falta' : '');
    const boton = elemento('button', '', mensaje);
    boton.type = 'button';
    boton.addEventListener('mousedown', (e) => e.preventDefault());
    if (casillas.length) {
      const donde = elemento('small');
      let i = -1;
      const escribir = (): void => {
        const resto = casillas.length - NOMBRADAS;
        donde.textContent = i < 0
          ? `${casillas.slice(0, NOMBRADAS).map(textoCasilla).join(', ')}${resto > 0 ? ` y ${resto} más` : ''}`
          : `${textoCasilla(casillas[i]!)}${casillas.length > 1 ? ` · ${i + 1} de ${casillas.length}, otro clic para la siguiente` : ''}`;
      };
      escribir();
      boton.append(donde);
      boton.title = 'Ir a la casilla';
      boton.addEventListener('click', () => {
        i = (i + 1) % casillas.length;
        escribir();
        this.#oyentes.irA(casillas[i]!);
      });
    } else boton.disabled = true;
    fila.append(boton);
    this.#filas.set(aviso, fila);
    return fila;
  }

  /** Destaca los que le tocan a lo seleccionado, y enseña el primero. */
  destacar(avisos: readonly Aviso[]): void {
    const suyos = new Set(avisos.map((a) => a.mensaje));
    let primera: HTMLElement | undefined;
    for (const [aviso, fila] of this.#filas) {
      const suyo = suyos.has(aviso.mensaje);
      fila.classList.toggle('suyo', suyo);
      if (suyo) primera ??= fila;
    }
    if (primera) this.#lista.scrollTop = primera.offsetTop - this.#lista.offsetTop;
  }
}
