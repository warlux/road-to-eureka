// Panel de vidas, energía y dinero, y barra de items (plan, T4.3). HTML sobre el canvas del juego.
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { elemento, icono } from './dom.ts';
import imagenCarro from './imagenes/carro.png';
import imagenEnergia from './imagenes/energia.png';
import imagenEscudoEncendido from './imagenes/escudoEncendido.png';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { NOMBRES, resumenHud, textoDinero, type ResumenHud } from './resumenHud.ts';

export class Hud {
  readonly #vidas = elemento('div', 'fila');
  readonly #energia = elemento('div', 'fila');
  readonly #dinero = elemento('span', 'valor');
  readonly #llantas = elemento('span', 'valor');
  readonly #panel: HTMLElement;
  readonly #barra = elemento('div', 'barra');
  readonly #elegido = elemento('div', 'elegido');
  #anterior: ResumenHud | null = null;
  #firma = '';

  constructor(donde: HTMLElement) {
    const conIcono = (ruta: string, valor: HTMLElement): HTMLElement => {
      const fila = elemento('div', 'fila');
      fila.append(icono(ruta), valor);
      return fila;
    };
    this.#panel = elemento('div', 'panel estado');
    this.#panel.append(
      this.#vidas,
      this.#energia,
      conIcono(IMAGENES_ITEMS.moneda, this.#dinero),
      conIcono(IMAGENES_ITEMS.llanta, this.#llantas),
    );
    const abajo = elemento('div', 'panel items');
    abajo.append(this.#elegido, this.#barra);
    donde.append(this.#panel, abajo);
  }

  /** Solo toca la página si algo ha cambiado. */
  mostrar(estado: SoloLectura<EstadoSim>): void {
    const r = resumenHud(estado);
    const firma = JSON.stringify(r);
    if (firma === this.#firma) return;
    this.#firma = firma;

    const repetir = (n: number, ruta: string, clase: string): HTMLElement[] => Array.from({ length: n }, () => icono(ruta, clase));
    this.#vidas.title = `Vidas: ${r.vidas}`;
    this.#vidas.replaceChildren(...(r.vidas ? repetir(r.vidas, imagenCarro, 'carro') : [elemento('span', 'ultima', 'Última vida')]));
    this.#energia.title = `Energía: ${r.energia} de ${r.energiaMax}`;
    this.#energia.replaceChildren(
      ...repetir(r.energia, imagenEnergia, 'energia'),
      ...repetir(r.energiaMax - r.energia, imagenEnergia, 'energia vacia'),
    );
    this.#dinero.textContent = textoDinero(r.dinero);
    this.#llantas.textContent = `× ${r.llantas}`;

    this.#barra.replaceChildren(
      ...r.items.map(({ item, cantidad }) => {
        const encendido = item === 'escudo' && r.escudoActivo;
        const casilla = elemento('div', 'casilla');
        casilla.classList.toggle('activa', item === r.elegido);
        casilla.classList.toggle('sin', cantidad === 0);
        casilla.classList.toggle('encendido', encendido);
        casilla.title = NOMBRES[item];
        casilla.append(icono(encendido ? imagenEscudoEncendido : IMAGENES_ITEMS[item]), elemento('span', 'cantidad', String(cantidad)));
        return casilla;
      }),
    );
    const { cantidad } = r.items.find((i) => i.item === r.elegido)!;
    this.#elegido.replaceChildren(elemento('strong', '', `${NOMBRES[r.elegido]} × ${cantidad}`), ...ayudas(r, cantidad));

    if (this.#anterior) this.#avisar(this.#anterior, r);
    this.#anterior = r;
  }

  /** Destello en lo que ha cambiado. */
  #avisar(antes: ResumenHud, r: ResumenHud): void {
    if (r.energia < antes.energia) destello(this.#panel, 'golpe');
    if (r.dinero !== antes.dinero) destello(this.#dinero, r.dinero > antes.dinero ? 'sube' : 'baja');
    if (r.llantas !== antes.llantas) destello(this.#llantas, r.llantas > antes.llantas ? 'sube' : 'baja');
    r.items.forEach(({ cantidad }, i) => {
      if (cantidad > antes.items[i]!.cantidad) destello(this.#barra.children[i] as HTMLElement, 'sube');
    });
  }
}

/** Las teclas, junto al item elegido. */
function ayudas(r: ResumenHud, cantidad: number): HTMLElement[] {
  const usar = r.elegido === 'escudo' ? (r.escudoActivo ? 'apagar' : 'encender') : 'usar';
  const tecla = (nombre: string, que: string): HTMLElement => {
    const span = elemento('span', 'ayuda');
    span.append(elemento('kbd', '', nombre), ` ${que}`);
    return span;
  };
  return [...(cantidad ? [tecla('Espacio', usar)] : []), tecla('Q', 'cambiar')];
}

function destello(donde: HTMLElement, clase: string): void {
  donde.classList.remove('golpe', 'sube', 'baja');
  void donde.offsetWidth; // para que la animación empiece otra vez
  donde.classList.add(clase);
}
