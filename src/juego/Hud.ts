// Panel de vidas, energía, coraza y dinero, y barra de items (plan, T4.3). HTML sobre el canvas del juego.
import { ESCUDO_ESPERA_MS } from '../nucleo/constantes.ts';
import { ITEMS, SELECTOR, type ItemContable, type ItemId } from '../nucleo/items.ts';
import { REBOSA_CADA_MS } from './ajustes.ts';
import { elemento, icono } from './dom.ts';
import imagenCarro from './imagenes/carro.png';
import imagenCoraza from './imagenes/coraza.png';
import imagenEnergia from './imagenes/energia.png';
import imagenEscudoEncendido from './imagenes/escudoEncendido.png';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { NOMBRES, resumenHud, textoDinero, type ResumenHud } from './resumenHud.ts';

/** Más no caben en el panel: se escriben con un número. */
const VIDAS_EN_FILA = 5;
/** Energía y coraza juntas, con el celular de pie. */
const UNIDADES_EN_LINEA = 4;

export class Hud {
  readonly #vidas = elemento('div', 'fila');
  readonly #energia = elemento('div', 'fila aguante');
  readonly #coraza = elemento('div', 'fila aguante');
  readonly #dinero = elemento('span', 'valor');
  readonly #llantas = elemento('span', 'valor');
  readonly #panel: HTMLElement;
  readonly #barra = elemento('div', 'barra');
  readonly #elegido = elemento('div', 'elegido solo-ayuda');
  #anterior: ResumenHud | null = null;
  #firma = '';
  /** Cuándo parpadeó cada casilla porque no cabía otro. */
  readonly #advertidas = new Map<ItemId, number>();

  /** `alTocar`: se ha tocado la casilla número `i`, desde 0. */
  constructor(donde: HTMLElement, alTocar: (i: number) => void) {
    // En la barra y no en cada casilla, que se vuelven a crear con cada cambio.
    this.#barra.addEventListener('pointerdown', (e) => {
      const casilla = (e.target as HTMLElement).closest('.casilla');
      if (!casilla) return;
      e.preventDefault();
      alTocar([...this.#barra.children].indexOf(casilla));
    });
    const conIcono = (ruta: string, valor: HTMLElement): HTMLElement => {
      const fila = elemento('div', 'fila');
      fila.append(icono(ruta), valor);
      return fila;
    };
    this.#panel = elemento('div', 'panel estado');
    this.#panel.append(
      this.#vidas,
      this.#energia,
      this.#coraza,
      conIcono(IMAGENES_ITEMS.moneda, this.#dinero),
      conIcono(IMAGENES_ITEMS.llanta, this.#llantas),
    );
    const abajo = elemento('div', 'panel items');
    abajo.append(this.#elegido, this.#barra);
    // En una pantalla ancha, los dos forman una columna en el marco.
    const marcadores = elemento('div', 'marcadores');
    marcadores.append(this.#panel, abajo);
    donde.append(marcadores);
  }

  /** Donde se ve cuánto se tiene de `item`. */
  destino(item: ItemId): HTMLElement {
    if (ITEMS[item].efecto.tipo === 'dinero') return this.#dinero.previousElementSibling as HTMLElement;
    if (ITEMS[item].efecto.tipo === 'hallazgo') return this.#barra; // se guarda con lo demás, pero no tiene marcador
    if (item === 'reparacion') return this.#energia;
    if (item === 'llanta') return this.#llantas.previousElementSibling as HTMLElement;
    const casilla = this.#barra.children[SELECTOR.indexOf(item === 'llaveFantasma' ? 'llaveN' : (item as ItemContable))]!;
    return (casilla.querySelector(item === 'llaveFantasma' ? '.icono.segunda' : '.icono') ?? casilla) as HTMLElement;
  }

  /** Destello en la casilla de lo que acaba de llegar. */
  iluminar(item: ItemId): void {
    if (ITEMS[item].efecto.tipo === 'hallazgo') return;
    const donde = this.destino(item);
    if (donde === this.#energia) return destello(donde, 'sube');
    destello((donde.closest('.casilla') ?? donde.nextElementSibling) as HTMLElement, donde.closest('.casilla') ? 'llega' : 'sube');
  }

  /** El ladrón arranca algo de su casilla. */
  perder(item: ItemId): void {
    const donde = this.destino(item);
    destello((donde.closest('.casilla') ?? donde.closest('.fila')) as HTMLElement, 'roban');
  }

  /** No cabe otro: su casilla parpadea, si no lo ha hecho hace nada. */
  advertir(item: ItemId): void {
    const ahora = performance.now();
    if (ahora - (this.#advertidas.get(item) ?? -Infinity) < REBOSA_CADA_MS) return;
    this.#advertidas.set(item, ahora);
    destello(this.destino(item).closest('.casilla') as HTMLElement, 'rebosa');
  }

  /** Lo que falta para poder encender otro escudo, en ms. */
  recargar(falta: number): void {
    const estaba = this.#barra.classList.contains('recargando');
    mostrarRecarga(this.#barra, falta);
    if (estaba && !falta) destello(this.destino('escudo').closest('.casilla') as HTMLElement, 'recargada');
  }

  /** Se ha querido encender sin poder. */
  bloqueado(): void {
    destello(this.destino('escudo').closest('.casilla') as HTMLElement, 'bloqueada');
  }

  /** Empieza otra partida: lo que cambie respecto a la anterior no es una novedad. */
  olvidar(): void {
    this.#anterior = null;
  }

  /** Solo toca la página si algo ha cambiado. */
  mostrar(estado: Parameters<typeof resumenHud>[0]): void {
    const r = resumenHud(estado);
    const firma = JSON.stringify(r);
    if (firma === this.#firma) return;
    this.#firma = firma;

    const repetir = (n: number, ruta: string, clase: string): HTMLElement[] => Array.from({ length: n }, () => icono(ruta, clase));
    this.#vidas.title = `Vidas: ${r.vidas}`;
    const carros = r.vidas > VIDAS_EN_FILA ? [icono(imagenCarro, 'carro'), elemento('span', 'valor', `× ${r.vidas}`)] : repetir(r.vidas, imagenCarro, 'carro');
    this.#vidas.replaceChildren(...(r.vidas ? carros : [elemento('span', 'ultima', 'Última vida')]));
    if (r.muriendo) this.#vidas.lastElementChild!.classList.add('perdida');
    // Muchas no caben en una línea con el celular de pie: allí, una y su número.
    this.#panel.classList.toggle('muchas', r.energiaMax + r.corazaMax > UNIDADES_EN_LINEA);
    const unidades = (fila: HTMLElement, nombre: string, ruta: string, hay: number, caben: number): void => {
      fila.title = `${nombre}: ${hay} de ${caben}`;
      fila.replaceChildren(...repetir(hay, ruta, 'unidad'), ...repetir(caben - hay, ruta, 'unidad vacia'), elemento('span', 'valor cuantas', String(hay)));
    };
    unidades(this.#energia, 'Energía', imagenEnergia, r.energia, r.energiaMax);
    unidades(this.#coraza, 'Coraza', imagenCoraza, r.coraza, r.corazaMax);
    this.#coraza.hidden = r.corazaMax === 0;
    this.#dinero.textContent = textoDinero(r.dinero);
    this.#llantas.textContent = `× ${r.llantas}`;
    this.#llantas.classList.toggle('falta', r.cojo);
    this.#llantas.parentElement!.title = r.cojo ? 'Te faltan llantas y vas más lento' : 'Llantas';

    this.#barra.replaceChildren(
      ...r.items.map(({ item, cantidad, lleno }, i) => {
        const encendido = item === 'escudo' && r.escudoActivo;
        const casilla = elemento('div', 'casilla');
        casilla.classList.toggle('activa', item === r.elegido);
        casilla.classList.toggle('sin', cantidad === 0 && !encendido);
        casilla.classList.toggle('encendido', encendido);
        casilla.title = lleno ? `${NOMBRES[item]}: no caben más` : NOMBRES[item];
        casilla.append(elemento('span', 'numero solo-ayuda', String(i + 1)));
        if (item === 'llaveN' && r.fantasmas !== null) {
          partirCasilla(casilla, cantidad, r.fantasmas);
          return casilla;
        }
        casilla.append(icono(encendido ? imagenEscudoEncendido : IMAGENES_ITEMS[item]), ...(cantidad ? [cuenta(cantidad, lleno)] : []), ...(item === 'escudo' ? [elemento('i', 'recarga')] : []));
        return casilla;
      }),
    );
    this.#elegido.replaceChildren(...rotulo(r));

    if (this.#anterior) this.#avisar(this.#anterior, r);
    this.#anterior = r;
  }

  /** Destello en lo que se pierde. Lo que se gana avisa al llegar volando: `iluminar`. */
  #avisar(antes: ResumenHud, r: ResumenHud): void {
    if (r.energia < antes.energia) destello(this.#panel, 'golpe');
    else if (r.coraza < antes.coraza) destello(this.#panel, 'abolla');
    if (r.dinero < antes.dinero) destello(this.#dinero, 'baja');
    if (r.llantas < antes.llantas) destello(this.#llantas, 'baja');
  }
}

/** El número de una casilla. Al tope va en dorado, y lo dice. */
function cuenta(cantidad: number, lleno: boolean): HTMLElement {
  const numero = elemento('span', `cantidad${lleno ? ' tope' : ''}`, String(cantidad));
  if (lleno) numero.append(elemento('small', '', 'máx'));
  return numero;
}

const casillasLlenas = (r: ResumenHud): number => r.items.filter(({ item, cantidad }) => cantidad || (item === 'llaveN' && r.fantasmas)).length;

/** La casilla de llaves cuando ya se conocen las dos: la normal arriba y la fantasma abajo. */
function partirCasilla(casilla: HTMLElement, normales: number, fantasmas: number): void {
  casilla.classList.add('partida');
  casilla.classList.remove('sin');
  casilla.title = `${NOMBRES.llaveN} × ${normales} · ${NOMBRES.llaveFantasma} × ${fantasmas}`;
  for (const [item, cantidad, clase] of [['llaveN', normales, ''], ['llaveFantasma', fantasmas, ' segunda']] as const) {
    casilla.append(
      icono(IMAGENES_ITEMS[item], `${cantidad ? '' : 'vacia'}${clase}`.trim()),
      elemento('span', `cantidad${clase}`, String(cantidad)),
    );
  }
}

function tecla(nombre: string, que: string): HTMLElement {
  const span = elemento('span', 'ayuda');
  span.append(elemento('kbd', '', nombre), ` ${que}`);
  return span;
}

/** Nombre del item elegido y sus teclas. Con la bolsa vacía no hay nada que decir. */
function rotulo(r: ResumenHud): HTMLElement[] {
  if (!r.elegido) return casillasLlenas(r) ? [tecla('Q', 'elegir')] : [];
  const { cantidad } = r.items.find((i) => i.item === r.elegido)!;
  const nombre = r.elegido === 'llaveN' && r.fantasmas !== null ? 'Llaves' : `${NOMBRES[r.elegido]} × ${cantidad}`;
  return [elemento('strong', '', nombre), ...ayudas(r, cantidad)];
}

/** Las teclas, junto al item elegido. */
function ayudas(r: ResumenHud, cantidad: number): HTMLElement[] {
  // Con uno encendido no se puede usar otro.
  return [...(cantidad && !(r.elegido === 'escudo' && r.escudoActivo) ? [tecla('Espacio', r.elegido === 'escudo' ? 'encender' : 'usar')] : []), ...(casillasLlenas(r) > 1 ? [tecla('Q', 'cambiar')] : [])];
}

/** La sombra que se retira en redondo, como las agujas de un reloj. La dibuja `.recarga`, dentro de `donde`. */
export function mostrarRecarga(donde: HTMLElement, falta: number): void {
  donde.classList.toggle('recargando', falta > 0);
  if (!falta) return;
  donde.style.setProperty('--recarga', (falta / ESCUDO_ESPERA_MS).toFixed(3));
}

function destello(donde: HTMLElement, clase: string): void {
  donde.classList.remove('golpe', 'abolla', 'sube', 'baja', 'llega', 'roban', 'rebosa', 'recargada', 'bloqueada');
  void donde.offsetWidth; // para que la animación empiece otra vez
  donde.classList.add(clase);
}
