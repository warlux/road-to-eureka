// Modo jefe en la interfaz (plan, 5.14): su vida arriba, la guía hacia él y la cuenta del arma que va a aparecer.
import { FASES_JEFE, JEFE_VIDA, pasos } from '../nucleo/constantes.ts';
import type { EstadoSim, Evento, SoloLectura } from '../nucleo/sim/estado.ts';
import { muerto } from '../nucleo/sim/danio.ts';
import { faseDe, invulnerable } from '../nucleo/sim/jefe.ts';
import { AVISO_ATAQUE, GUIA_JEFE } from './ajustes.ts';
import { elemento, icono } from './dom.ts';
import { colocarGuia, fueraDeVista, type Punto, type Rect } from './guia.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import imagenJefe from './imagenes/jefe.png';

interface Ficha {
  readonly barra: HTMLElement;
  readonly tramos: readonly HTMLElement[];
  readonly guia: HTMLElement;
  vida: number;
}

export interface Vista {
  readonly area: Rect;
  /** Centro de cada jefe, por su `casa`, y mitad de su lado. */
  readonly jefes: ReadonlyMap<number, Punto>;
  readonly medio: number;
  /** Tamaño de los marcadores respecto al normal. */
  readonly escala: number;
}

/** Vuelve a empezar la animación de `clase`. */
function animar(donde: HTMLElement, clase: string): void {
  donde.classList.remove(clase);
  void donde.offsetWidth;
  donde.classList.add(clase);
}

export class PanelJefe {
  readonly raiz = elemento('div', 'modo-jefe');
  readonly #barras = elemento('div', 'vidas-jefe');
  readonly #cuenta = elemento('div', 'cuenta');
  readonly #alerta = elemento('div', 'alerta');
  readonly #fichas = new Map<number, Ficha>();
  #arma = '';

  constructor() {
    this.#cuenta.hidden = true;
    this.raiz.append(this.#alerta, this.#barras, this.#cuenta);
  }

  limpiar(): void {
    for (const { barra, guia } of this.#fichas.values()) {
      barra.remove();
      guia.remove();
    }
    this.#fichas.clear();
    this.#cuenta.hidden = true;
    this.#cuenta.classList.remove('lista');
    this.#barras.classList.remove('dentro');
    this.#alerta.classList.remove('suena');
  }

  /** `marcadores`: lo que la guía no puede tapar. Se pide solo si hace falta. */
  mostrar(estado: SoloLectura<EstadoSim>, eventos: readonly Evento[], parado: boolean, vista: Vista, marcadores: () => Rect[]): void {
    this.raiz.classList.toggle('quieto', parado);
    const activos = estado.jefes.filter((j) => j.modo !== 'dormido');
    // Con todos dormidos las barras suben con lo último que decían; con uno derrotado, vacía.
    for (const [casa, ficha] of this.#fichas) {
      if (estado.jefes.some((j) => j.casa === casa)) continue;
      this.#ponerVida(ficha, 0);
      ficha.guia.hidden = true;
    }
    if (activos.length) {
      for (const [casa, { barra, guia }] of this.#fichas) {
        if (activos.some((j) => j.casa === casa)) continue;
        barra.remove();
        guia.remove();
        this.#fichas.delete(casa);
      }
    }
    for (const e of eventos) {
      if (e.tipo === 'jefeDespierta' && e.primera) animar(this.#alerta, 'suena');
      if (e.tipo === 'armaAparece') animar(this.#cuenta, 'lista');
    }

    const rects = activos.some(({ casa }) => fueraDeVista(vista.area, vista.jefes.get(casa)!, vista.medio)) ? marcadores() : [];
    for (const jefe of estado.jefes) {
      let ficha = this.#fichas.get(jefe.casa);
      const activo = jefe.modo !== 'dormido';
      if (!ficha && !activo) continue;
      ficha ??= this.#crear(jefe.casa, jefe.vida);
      this.#ponerVida(ficha, jefe.vida);
      ficha.barra.dataset.fase = String(faseDe(jefe));
      ficha.barra.classList.toggle('protegido', invulnerable(jefe, estado.paso));
      const p = vista.jefes.get(jefe.casa)!;
      const lejos = activo && !estado.fin && !muerto(estado) && fueraDeVista(vista.area, p, vista.medio);
      ficha.guia.dataset.fase = String(faseDe(jefe));
      ficha.guia.hidden = !lejos;
      if (!lejos) continue;
      const { x, y, angulo } = colocarGuia(vista.area, p, (GUIA_JEFE.radio + GUIA_JEFE.flecha) * vista.escala, rects);
      ficha.guia.style.transform = `translate(${x}px, ${y}px)`;
      ficha.guia.style.setProperty('--angulo', `${angulo}rad`);
      // Lo mismo que el brillo de su cañón cuando se le ve.
      const cerca = (en: number): boolean => jefe.modo === 'despierto' && en - estado.paso <= pasos(AVISO_ATAQUE.ms) && en >= estado.paso;
      ficha.guia.classList.toggle('laser', cerca(jefe.laserEn));
      ficha.guia.classList.toggle('fuego', cerca(jefe.bolaFuegoEn));
    }
    this.#barras.classList.toggle('dentro', activos.length > 0 && !estado.fin);
    if (estado.fin) this.#alerta.classList.remove('suena');
    this.#contar(estado);
  }

  #contar({ rearme, paso }: SoloLectura<EstadoSim>): void {
    if (!rearme) {
      // Completa, la despide su animación; cancelada, desaparece ya.
      if (!this.#cuenta.classList.contains('lista')) this.#cuenta.hidden = true;
      return;
    }
    if (this.#arma !== rearme.arma || !this.#cuenta.firstChild) {
      this.#arma = rearme.arma;
      this.#cuenta.replaceChildren(icono(IMAGENES_ITEMS[rearme.arma]));
    }
    this.#cuenta.hidden = false;
    this.#cuenta.classList.remove('lista');
    const lleno = Math.min(1, (paso - rearme.desde) / (rearme.apareceEn - rearme.desde));
    this.#cuenta.style.setProperty('--lleno', `${(100 * lleno).toFixed(1)}%`);
  }

  #ponerVida(ficha: Ficha, vida: number): void {
    if (ficha.vida === vida) return;
    const cambia = vida < ficha.vida;
    ficha.vida = vida;
    ficha.tramos.forEach((tramo, i) => tramo.classList.toggle('vacio', i >= vida));
    if (!cambia) return;
    animar(ficha.barra, 'golpeada');
    // El ritmo ha cambiado: toda la barra lo acusa.
    if (FASES_JEFE.some(({ hasta }) => hasta < 1 && vida === Math.floor(hasta * JEFE_VIDA))) animar(ficha.barra, 'enfurece');
  }

  #crear(casa: number, vida: number): Ficha {
    const barra = elemento('div', 'vida-jefe');
    const tramos = Array.from({ length: JEFE_VIDA }, () => elemento('span', 'tramo'));
    const carril = elemento('div', 'tramos');
    carril.append(...tramos);
    barra.append(icono(imagenJefe, 'jefe'), carril);
    this.#barras.append(barra);
    const guia = elemento('div', 'guia');
    guia.append(elemento('div', 'flecha'), elemento('div', 'aro'), icono(imagenJefe, 'jefe'));
    guia.hidden = true;
    this.raiz.append(guia);
    const ficha: Ficha = { barra, tramos, guia, vida: JEFE_VIDA };
    this.#fichas.set(casa, ficha);
    tramos.forEach((tramo, i) => tramo.classList.toggle('vacio', i >= vida));
    ficha.vida = vida;
    return ficha;
  }
}
