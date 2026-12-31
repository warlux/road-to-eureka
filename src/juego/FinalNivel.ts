// Final del nivel (plan, 5.18): el premio. Lo encontrado aparece de uno en uno, el dinero sube contando y luego los secretos. Al final, el
// mecánico felicita.
// Va dentro de un `Menu`, que pone el título y el botón. El guion de tiempos está en `final.ts`.
import type { Sonido } from '../sonido/catalogo.ts';
import { FINAL } from './ajustes.ts';
import { elemento, icono } from './dom.ts';
import { columnas, dineroEn, elogio, guion, listaHallados, type DatosFinal, type Guion } from './final.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { NOMBRE_AVISO, textoDinero } from './resumenHud.ts';
import { retratoMecanico } from './retrato.ts';
import { montarRotulo } from './Rotulo.ts';

export class FinalNivel {
  readonly #sonar: (que: Sonido) => void;
  /** Lo que espera su momento, por orden. */
  #pendientes: { readonly en: number; readonly que: HTMLElement; readonly sonido: Sonido }[] = [];
  #datos: DatosFinal | null = null;
  #guion!: Guion;
  #dinero!: HTMLElement;
  #raiz!: HTMLElement;
  #rotulo: HTMLElement | null = null;
  #empezo = 0;
  /** Lo último que ha dicho el mecánico. */
  #dicho = '';
  #tic = 0;

  constructor(sonar: (que: Sonido) => void) {
    this.#sonar = sonar;
  }

  /** Lo que va en la ventana. `ancho`: el del rótulo, en px de la página. */
  abrir(datos: DatosFinal, ancho: number, ahora: number): HTMLElement {
    this.#datos = datos;
    this.#guion = guion(datos);
    this.#empezo = ahora;
    this.#tic = 0;
    this.#raiz = elemento('div', 'premio');
    const rotulo = (this.#rotulo = elemento('div', 'logo una-vez'));
    this.encuadrar(ancho);

    const lista = listaHallados(datos.hallados);
    const objetos = elemento('ul', 'hallados');
    objetos.style.setProperty('--columnas', String(columnas(lista.length)));
    const celdas = lista.map(({ item, cantidad }) => {
      const celda = elemento('li', 'por-ver');
      celda.title = NOMBRE_AVISO[item]!;
      celda.append(icono(IMAGENES_ITEMS[item]), elemento('b', '', `×${cantidad}`));
      return celda;
    });
    objetos.append(...celdas);
    // Con sus dibujos basta: el dinero es una moneda, y los secretos, los rombos con los que se anuncian.
    const cuentas = elemento('div', 'cuentas');
    const cuenta = (nombre: string, ...que: HTMLElement[]): HTMLElement => {
      const c = elemento('span', 'por-ver');
      c.title = nombre;
      c.append(...que);
      cuentas.append(c);
      return c;
    };
    this.#dinero = elemento('b', '', '0');
    const dinero = cuenta('Dinero', icono(IMAGENES_ITEMS.moneda), this.#dinero);
    this.#pendientes = celdas.map((que, i) => ({ que, en: this.#guion.objetos[i]!, sonido: 'hallado' as const }));
    this.#pendientes.push({ que: dinero, en: this.#guion.dinero, sonido: 'contar' });
    const { encontrados, total } = datos.secretos;
    if (total) {
      const marcas = elemento('span', 'marcas');
      marcas.append(...Array.from({ length: total }, (_, i) => elemento('i', i < encontrados ? 'si' : '')));
      this.#pendientes.push({ que: cuenta(`Secretos: ${encontrados} de ${total}`, marcas), en: this.#guion.secretos, sonido: encontrados ? 'sello' : 'contar' });
    }
    this.#dicho = elogio(datos, Math.random(), this.#dicho);
    const mecanico = elemento('div', 'habla-final por-ver');
    mecanico.append(retratoMecanico(), elemento('p', '', this.#dicho));
    this.#pendientes.push({ que: mecanico, en: this.#guion.fin, sonido: 'cartel' });
    this.#raiz.append(rotulo, ...(celdas.length ? [objetos] : []), cuentas, mecanico, confeti());
    return this.#raiz;
  }

  /** La ventana ha cambiado de tamaño. */
  encuadrar(ancho: number): void {
    if (this.#rotulo) montarRotulo(this.#rotulo, ancho, { preludio: false });
  }

  cerrar(): void {
    this.#rotulo = null;
    this.#datos = null;
    this.#pendientes = [];
  }

  /** Ya se ha enseñado todo. */
  terminado(ahora: number): boolean {
    return !this.#datos || ahora - this.#empezo >= this.#guion.fin;
  }

  /** De golpe, y en silencio: el sonido de aceptar ya lo acompaña. */
  completar(ahora: number): void {
    this.#empezo = Math.min(this.#empezo, ahora - this.#guion.fin);
    for (const { que } of this.#pendientes.splice(0)) que.classList.add('visto');
    this.#raiz.classList.add('ya');
    this.avanzar(ahora);
  }

  avanzar(ahora: number): void {
    if (!this.#datos) return;
    const t = ahora - this.#empezo;
    while (this.#pendientes[0] && this.#pendientes[0].en <= t) {
      const { que, sonido } = this.#pendientes.shift()!;
      que.classList.add('visto');
      this.#sonar(sonido);
    }
    const texto = textoDinero(dineroEn(t, this.#guion, this.#datos.dinero));
    if (this.#dinero.textContent === texto) return;
    this.#dinero.textContent = texto;
    if (t < this.#guion.contado && t - this.#tic >= FINAL.ticMs) {
      this.#tic = t;
      this.#sonar('contar');
    }
  }
}

/** Papelitos cuadrados, como los píxeles del rótulo. Caen una vez. */
function confeti(): HTMLElement {
  const lluvia = elemento('div', 'confeti');
  for (let i = 0; i < FINAL.confeti; i++) {
    const p = elemento('i');
    p.style.setProperty('--x', `${Math.random() * 100}%`);
    p.style.setProperty('--gira', `${Math.random() * 900 - 450}deg`);
    p.style.setProperty('--va', `${Math.random() * 16 - 8}%`);
    p.style.animationDelay = `${250 + Math.random() * 1500}ms`;
    p.style.animationDuration = `${1900 + Math.random() * 1500}ms`;
    lluvia.append(p);
  }
  return lluvia;
}
