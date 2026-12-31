// Qué queda en el suelo de lo que ya ha hecho daño (plan, T5.7). Sale del estado, así que no se pierde al alejarse, pausar, morir
// ni cambiar el tamaño de la ventana. Sin Phaser.
import type { ItemId } from '../nucleo/items.ts';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Resto } from '../pintor/restos.ts';
import { DERROTA, ESTALLIDO, OBSTACULO, PUAS } from './ajustes.ts';
import { estadoBloque } from './vision.ts';

type Fin = 'usado' | 'destruido';

/** `destruido`: lo que deja la sierra. */
const RESTO_DE: Readonly<Partial<Record<ItemId, Readonly<Record<Fin, Resto>>>>> = {
  clavos: { usado: 'agujeros', destruido: 'tocones' },
  bomba: { usado: 'quemadura', destruido: 'bombaRota' },
  muro: { usado: 'cascotes', destruido: 'cascotes' },
  muroGrande: { usado: 'escombros', destruido: 'escombros' },
  // Pagado, sus postes siguen en pie: lo dice `dibujoDe`.
  peaje: { usado: 'cadena', destruido: 'peajeRoto' },
  robaObjetos: { usado: 'jirones', destruido: 'jirones' },
};

/** Resto que se ve en la pista `i`, o `null`. */
export function restoDe(pistas: readonly PistaNivel[], estado: SoloLectura<EstadoSim>, i: number): Resto | null {
  const { bloque, item } = pistas[i]!;
  const fin = estado.itemsGastados[i];
  if (!fin || !item || estadoBloque(estado, bloque) === 'oculto') return null;
  return RESTO_DE[item]?.[fin] ?? null;
}

/** Ms desde que ocurre hasta que el resto aparece: cuando ya ha estallado, caído lo que lo deja. El ladrón va aparte (`robo.ts`). */
export function esperaDe(resto: Resto, destruido: boolean): number {
  if (destruido) return OBSTACULO.romperMs * 0.35;
  if (resto === 'quemadura') return OBSTACULO.verMs;
  if (resto === 'cascotes' || resto === 'escombros') return OBSTACULO.verMs + OBSTACULO.caerMs * 0.55;
  return resto === 'cadena' ? PUAS.sale : 0;
}

/** Quemadura de una TNT, o la de un jefe al caer. En casillas. */
export interface Quemadura {
  readonly x: number;
  readonly y: number;
  readonly radio: number;
  /** Ms desde que se ve, negativos mientras espera, y, si ya sobra, desde que empezó a borrarse. */
  t: number;
  sobra: number | null;
}

/** Las quemaduras que no son de un item. Son pocas a la vez, para no llenar la arena: las más viejas se borran. */
export class Quemaduras {
  lista: Quemadura[] = [];
  static readonly MAX = 5;
  static readonly BORRA_MS = 1500;

  /** La del jefe espera a que vuele en pedazos. */
  agregar(x: number, y: number, de: 'tnt' | 'derrota'): void {
    // Dos en el mismo sitio serían una mancha más negra que las demás.
    for (const q of this.lista) if (Math.hypot(q.x - x, q.y - y) < 0.25) q.sobra ??= 0;
    this.lista.push({ x, y, radio: ESTALLIDO[de] * (de === 'tnt' ? 0.85 : 0.62), t: de === 'tnt' ? 0 : -DERROTA.estallaMs, sobra: null });
    this.lista.filter((q) => q.sobra === null).slice(0, -Quemaduras.MAX).forEach((q) => (q.sobra = 0));
  }

  avanzar(delta: number): void {
    for (const q of this.lista) {
      q.t += delta;
      if (q.sobra !== null) q.sobra += delta;
    }
    this.lista = this.lista.filter((q) => q.sobra === null || q.sobra < Quemaduras.BORRA_MS);
  }
}

/** Cuánto asoma algo que se recoge y vuelve a salir: las púas y la cadena del peaje. De 0, guardado, a 1. */
export class Asomo {
  /** Por pista. */
  readonly #piezas = new Map<number, { fuera: boolean; t: number; espera: number }>();
  /** Ms que tarda en salir y en recogerse. */
  static readonly MS = { sale: PUAS.sale, entra: PUAS.entra } as const;

  /** Apunta cómo está. La primera vez no se anima nada: así estaba. Devuelve `true` si justo ahora empieza a salir. */
  poner(i: number, fuera: boolean, espera: number): boolean {
    const p = this.#piezas.get(i);
    if (!p) this.#piezas.set(i, { fuera, t: Infinity, espera: 0 });
    if (!p || p.fuera === fuera) return false;
    Object.assign(p, { fuera, t: 0, espera });
    return fuera;
  }

  avanzar(delta: number): void {
    for (const p of this.#piezas.values()) p.t += delta;
  }

  /** Pistas en las que algo se está moviendo. */
  get enMarcha(): number[] {
    return [...this.#piezas].filter(([, p]) => p.t < p.espera + (p.fuera ? Asomo.MS.sale : Asomo.MS.entra)).map(([i]) => i);
  }

  /** Al salir se pasa un poco antes de quedarse: por eso puede dar más de 1. */
  de(i: number): number {
    const p = this.#piezas.get(i);
    if (!p) return 1;
    const v = Math.min(1, Math.max(0, (p.t - p.espera) / (p.fuera ? Asomo.MS.sale : Asomo.MS.entra)));
    if (!p.fuera) return 1 - v * v;
    const REBOTE = 2.2;
    return v === 0 ? 0 : 1 + (REBOTE + 1) * (v - 1) ** 3 + REBOTE * (v - 1) ** 2;
  }

  limpiar(): void {
    this.#piezas.clear();
  }
}
