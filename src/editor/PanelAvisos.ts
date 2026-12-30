// Panel de validación (plan, T7.5): lo pide, lista los avisos y lleva a sus casillas. Nunca impide nada.
import { elemento } from '../juego/dom.ts';
import type { Aviso } from '../nucleo/analisis.ts';
import { textoCasilla } from '../nucleo/descripcion.ts';
import type { Casilla } from '../nucleo/nivel.ts';

/** Casillas que se nombran en la lista; el resto se cuenta. */
const NOMBRADAS = 4;

export type EstadoValidacion =
  | { readonly tipo: 'nada' }
  | { readonly tipo: 'validando' }
  | { readonly tipo: 'fallo' }
  /** `vieja`: el nivel ha cambiado después. */
  | { readonly tipo: 'hecha'; readonly avisos: readonly Aviso[]; readonly parcial: boolean; readonly vieja: boolean };

export interface OyentesAvisos {
  readonly validar: () => void;
  readonly ocultar: () => void;
  readonly automatico: (si: boolean) => void;
  readonly desarrollo: (si: boolean) => void;
  readonly irA: (casilla: Casilla) => void;
}

export class PanelAvisos {
  readonly caja = elemento('section', 'avisos');
  readonly #oyentes: OyentesAvisos;
  readonly #validar = elemento('button', '', 'Validar nivel');
  readonly #ocultar = elemento('button', 'ocultar', 'Ocultar');
  readonly #resumen = elemento('p', 'resumen');
  readonly #lista = elemento('ul');
  readonly #desarrollo = this.#casilla('Nivel de desarrollo', 'No está pensado para completarse: no se avisa de la meta ni se publica', (si) => this.#oyentes.desarrollo(si));
  readonly #nota = elemento('p', 'nota');
  #avisos: readonly Aviso[] | null = null;
  readonly #filas = new Map<Aviso, HTMLElement>();

  constructor(oyentes: OyentesAvisos) {
    this.#oyentes = oyentes;
    this.caja.setAttribute('aria-label', 'Avisos');
    this.#validar.type = this.#ocultar.type = 'button';
    this.#validar.title = 'Validar nivel (V)';
    this.#ocultar.title = 'Quitar los avisos de la lista y del nivel';
    for (const b of [this.#validar, this.#ocultar]) b.addEventListener('mousedown', (e) => e.preventDefault());
    this.#validar.addEventListener('click', () => oyentes.validar());
    this.#ocultar.addEventListener('click', () => oyentes.ocultar());
    this.#resumen.setAttribute('role', 'status');
    const botones = elemento('div', 'fila');
    botones.append(this.#validar, this.#ocultar);
    const automatico = this.#casilla('Validar al editar', 'Repetir la validación después de cada cambio', oyentes.automatico);
    this.caja.append(botones, automatico.parentElement!, this.#resumen, this.#lista);
  }

  /** Va con los datos del nivel. */
  get desarrollo(): HTMLElement {
    return this.#desarrollo.parentElement!;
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

  mostrar(estado: EstadoValidacion, desarrollo: boolean): void {
    this.#desarrollo.checked = desarrollo;
    const hecha = estado.tipo === 'hecha' ? estado : null;
    this.#ocultar.hidden = !hecha;
    this.#resumen.textContent = hecha ? resumir(hecha) : { nada: '', validando: 'Validando…', fallo: 'No se ha podido validar. Vuelve a intentarlo.' }[estado.tipo as 'nada'];
    this.#lista.classList.toggle('vieja', hecha?.vieja ?? false);
    this.#lista.hidden = !hecha?.avisos.length;
    if (this.#avisos === (hecha?.avisos ?? null)) return; // la lista no pierde el sitio por el que se iba
    this.#avisos = hecha?.avisos ?? null;
    this.#filas.clear();
    this.#lista.replaceChildren(...(this.#avisos ?? []).map((a) => this.#fila(a)));
    this.#lista.scrollTop = 0;
  }

  /** Cada clic lleva a la siguiente de sus casillas. */
  #fila(aviso: Aviso): HTMLElement {
    const { importancia, mensaje, casillas } = aviso;
    const fila = elemento('li', importancia);
    const boton = elemento('button', '', mensaje);
    boton.type = 'button';
    boton.addEventListener('mousedown', (e) => e.preventDefault());
    if (casillas.length) {
      const donde = elemento('small');
      let i = -1;
      const escribir = (): void => {
        const resto = casillas.length - NOMBRADAS;
        donde.textContent = i < 0
          ? `${casillas.slice(0, NOMBRADAS).map(textoCasilla).join(' ')}${resto > 0 ? ` y ${resto} más` : ''}`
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
    for (const [aviso, fila] of this.#filas) fila.classList.toggle('suyo', avisos.includes(aviso));
    const primera = avisos[0] && this.#filas.get(avisos[0]);
    if (primera) this.#lista.scrollTop = primera.offsetTop - this.#lista.offsetTop;
  }

  #casilla(texto: string, ayuda: string, alCambiar: (si: boolean) => void): HTMLInputElement {
    const etiqueta = elemento('label', 'interruptor');
    const caja = elemento('input');
    caja.type = 'checkbox';
    etiqueta.title = ayuda;
    etiqueta.append(caja, texto);
    caja.addEventListener('change', () => {
      alCambiar(caja.checked);
      caja.blur(); // Espacio y los atajos vuelven a la rejilla
    });
    return caja;
  }
}

function resumir({ avisos, parcial, vieja }: Extract<EstadoValidacion, { tipo: 'hecha' }>): string {
  const importantes = avisos.filter((a) => a.importancia === 'importante').length;
  const leves = avisos.length - importantes;
  const partes = [...(importantes ? [`${importantes} ${importantes === 1 ? 'importante' : 'importantes'}`] : []), ...(leves ? [`${leves} ${leves === 1 ? 'leve' : 'leves'}`] : [])];
  return [
    partes.length ? `Avisos: ${partes.join(' y ')}.` : 'Sin avisos.',
    ...(parcial ? ['Es demasiado grande para mirarlo entero: puede haber más.'] : []),
    ...(vieja ? ['El nivel ha cambiado desde entonces.'] : []),
  ].join(' ');
}
