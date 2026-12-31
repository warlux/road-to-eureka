// El tutorial en pantalla (plan, T7.11 y T7.12): una tarjeta con lo que toca y un anillo donde hay que pulsar. No tapa ni bloquea nada.
import { elemento } from '../juego/dom.ts';
import { explicado } from './ModoAyuda.ts';
import { PASOS, pasoActual, type Momento, type Senal } from './tutorial.ts';

const VISTO = 'editor:tutorial';
/** Cada cuánto se mira cómo va, en ms. */
const CADA_MS = 200;

export interface OyentesTutor {
  readonly momento: () => Momento;
  /** Se está probando el nivel: no hay nada que enseñar encima. */
  readonly probando: () => boolean;
  /** El mando o la pieza que se señala. Las casillas las pinta la rejilla. */
  readonly donde: (s: Exclude<Senal, { casillas: unknown }>) => HTMLElement | undefined;
  readonly probar: () => HTMLElement;
  readonly guiar: (casillas: Extract<Senal, { casillas: unknown }>['casillas']) => void;
  readonly saltar: () => void;
  readonly terminar: () => void;
}

/** La primera vez se ofrece. Sin permiso para recordarlo, se ofrece siempre. */
export function primeraVez(): boolean {
  try {
    return localStorage.getItem(VISTO) === null;
  } catch {
    return true;
  }
}

export function recordarVisto(): void {
  try {
    localStorage.setItem(VISTO, 'si');
  } catch {
    // Bloqueado.
  }
}

export class Tutor {
  readonly tarjeta = explicado(elemento('section', 'tutor'), 'tutor');
  readonly #anillos = [elemento('div', 'anillo-tutor'), elemento('div', 'anillo-tutor')];
  readonly #puntos = PASOS.map(() => elemento('i'));
  readonly #titulo = elemento('h3');
  readonly #texto = elemento('p');
  /** Lo que se puede hacer si apetece: aparte, y con otro anillo, para que no parezca lo que toca. */
  readonly #sugerencia = elemento('p', 'sugerencia');
  readonly #anilloSugerencia = elemento('div', 'anillo-tutor sugerido');
  readonly #oyentes: OyentesTutor;
  readonly #reloj: number;
  #paso = -1;
  /** Lo que ya se señalaba: si es otro y no se ve entero, se trae a la vista una vez. */
  #senalados: readonly HTMLElement[] = [];

  constructor(donde: HTMLElement, oyentes: OyentesTutor) {
    this.#oyentes = oyentes;
    this.tarjeta.setAttribute('aria-label', 'Tutorial');
    this.tarjeta.setAttribute('aria-live', 'polite');
    const progreso = elemento('div', 'progreso');
    progreso.append(...this.#puntos);
    const saltar = explicado(elemento('button', '', 'Saltar el tutorial'), 'saltarTutorial');
    saltar.type = 'button';
    saltar.addEventListener('mousedown', (e) => e.preventDefault());
    saltar.addEventListener('click', oyentes.saltar);
    this.tarjeta.append(progreso, this.#titulo, this.#texto, this.#sugerencia, saltar);
    donde.append(this.tarjeta);
    document.querySelector('#editor')!.append(...this.#anillos, this.#anilloSugerencia);
    this.#reloj = setInterval(() => this.#mirar(), CADA_MS);
    this.#mirar();
  }

  quitar(): void {
    clearInterval(this.#reloj);
    this.tarjeta.remove();
    for (const anillo of [...this.#anillos, this.#anilloSugerencia]) anillo.remove();
    this.#oyentes.guiar([]);
  }

  #mirar(): void {
    const probando = this.#oyentes.probando();
    const momento = this.#oyentes.momento();
    const i = pasoActual(momento);
    if (i === PASOS.length) {
      if (!probando) this.#oyentes.terminar();
      return;
    }
    const paso = PASOS[i]!;
    if (i !== this.#paso) {
      this.#paso = i;
      this.#titulo.textContent = paso.titulo;
      this.#puntos.forEach((p, n) => (p.className = n < i ? 'hecho' : n === i ? 'ahora' : ''));
      // Un saltito: se nota que se ha avanzado.
      this.tarjeta.classList.remove('nuevo');
      void this.tarjeta.offsetWidth;
      this.tarjeta.classList.add('nuevo');
    }
    const texto = paso.texto(momento);
    if (this.#texto.textContent !== texto) this.#texto.textContent = texto;
    const sugerencia = (!momento.probado && paso.sugerencia) || '';
    if (this.#sugerencia.textContent !== sugerencia) this.#sugerencia.textContent = sugerencia;
    this.#sugerencia.hidden = !sugerencia;
    const senales = probando ? [] : paso.senales(momento);
    this.#oyentes.guiar(senales.flatMap((s) => ('casillas' in s ? s.casillas : [])));
    const mandos = senales.flatMap((s) => ('casillas' in s ? [] : (this.#oyentes.donde(s) ?? [])));
    for (const mando of mandos) if (!this.#senalados.includes(mando)) mando.scrollIntoView({ block: 'nearest' });
    this.#senalados = mandos;
    this.#anillos.forEach((anillo, n) => rodear(anillo, mandos[n]));
    rodear(this.#anilloSugerencia, sugerencia && !probando ? this.#oyentes.probar() : undefined);
  }
}

function rodear(anillo: HTMLElement, mando: HTMLElement | undefined): void {
  anillo.hidden = !mando;
  if (!mando) return;
  const { left, top, width, height } = mando.getBoundingClientRect();
  Object.assign(anillo.style, { left: `${left - 6}px`, top: `${top - 6}px`, width: `${width + 12}px`, height: `${height + 12}px` });
}
