// Mensajes cortos que suben desde el carro (plan, 5.17): qué dicen, cuánto duran y cómo conviven. Sin DOM ni Phaser.
import type { ItemContable } from '../nucleo/items.ts';
import type { Evento, NoAbre } from '../nucleo/sim/estado.ts';
import { MENSAJE } from './ajustes.ts';
import { textoDinero } from './resumenHud.ts';

export interface Texto {
  readonly lineas: readonly string[];
  /** Algo que se ha perdido va en rojo. */
  readonly pierde: boolean;
  /** `libra`: algo de lo que se ha librado, en celeste, como el escudo. `leve`: más pequeño y en naranja, porque solo acompaña a otra señal. */
  readonly tono?: 'libra' | 'leve';
  /** Ms que tienen que pasar para decirlo otra vez. */
  readonly cada?: number;
}

const POR_QUE: Readonly<Record<NoAbre, string>> = {
  sinTunel: 'Necesitas un túnel',
  fueraDeLaBoca: 'Entra en la boca del túnel',
  tunelAbierto: 'Ya está abierto',
  otraLlave: 'Esta llave no abre aquí',
};

const UNIDADES: Readonly<Record<ItemContable, readonly [string, string]>> = {
  salto: ['salto', 'saltos'],
  escudo: ['escudo', 'escudos'],
  sierra: ['sierra', 'sierras'],
  tnt: ['TNT', 'TNT'],
  llanta: ['llanta', 'llantas'],
  llaveN: ['llave', 'llaves'],
  llaveFantasma: ['llave fantasma', 'llaves fantasma'],
};
/** Más objetos distintos no caben en una línea. */
const POR_LINEA = 2;

const menosDinero = (n: number): string => `−${textoDinero(n)} monedas`;

/** Lo que se dice de un evento, o `null` si nada. */
export function textoDe(e: Evento): Texto | null {
  if (e.tipo === 'llaveSinUso') return { lineas: [POR_QUE[e.por]], pierde: false };
  if (e.tipo === 'cobrado') return e.dinero ? { lineas: [menosDinero(e.dinero)], pierde: true } : { lineas: ['Sin monedas'], pierde: false };
  if (e.tipo === 'pinchazo') return e.perdidas ? { lineas: [`−${e.perdidas} ${UNIDADES.llanta[e.perdidas === 1 ? 0 : 1]}`, 'Vas más lento'], pierde: true } : { lineas: ['Sin llantas'], pierde: false };
  if (e.tipo === 'resistido') return { lineas: ['Daño evitado'], pierde: false, tono: 'libra' };
  // De qué, lo dice su casilla, que parpadea.
  if (e.tipo === 'noCabe' && e.item === 'reparacion') return { lineas: ['Tu carro está entero'], pierde: false };
  if (e.tipo === 'noCabe') return e.item === 'llanta' ? { lineas: [`Ya llevas ${e.lleva} llantas`], pierde: false } : { lineas: ['Ya no cabe'], pierde: false, tono: 'leve', cada: MENSAJE.noCabeCadaMs };
  if (e.tipo !== 'robado') return null;
  const items = Object.entries(e.items).map(([item, n]) => `−${n} ${UNIDADES[item as ItemContable][n === 1 ? 0 : 1]}`);
  const lineas = e.dinero ? [menosDinero(e.dinero)] : [];
  for (let i = 0; i < items.length; i += POR_LINEA) lineas.push(items.slice(i, i + POR_LINEA).join('  '));
  return lineas.length ? { lineas, pierde: true } : { lineas: ['Nada que robar'], pierde: false };
}

export interface Mensaje extends Texto {
  /** Ms que lleva, negativos mientras espera a salir. */
  t: number;
  /** Líneas que han salido después: lo empujan hacia arriba. */
  empuje: number;
}

export class Mensajes {
  lista: Mensaje[] = [];
  /** Ms que lleva contando, y cuándo se dijo por última vez lo que no se repite enseguida. */
  #reloj = 0;
  readonly #dichos = new Map<string, number>();

  /** Insistir en lo mismo no lo repite: el que ya está se queda un poco más. `espera`: ms hasta que se vea. */
  agregar({ cada = 0, ...texto }: Texto, espera = 0): void {
    const que = texto.lineas.join();
    if (this.#reloj - (this.#dichos.get(que) ?? -Infinity) < cada) return;
    if (cada) this.#dichos.set(que, this.#reloj);
    const ultimo = this.lista.at(-1);
    if (ultimo && !texto.pierde && ultimo.lineas.join() === que) {
      ultimo.t = Math.min(ultimo.t, MENSAJE.entraMs);
      return;
    }
    for (const m of this.lista) m.empuje += texto.lineas.length;
    this.lista.push({ ...texto, t: -espera, empuje: 0 });
  }

  avanzar(delta: number): void {
    this.#reloj += delta;
    for (const m of this.lista) m.t += delta;
    this.lista = this.lista.filter((m) => m.t < MENSAJE.ms);
  }

  limpiar(): void {
    this.lista = [];
    this.#dichos.clear();
  }
}
