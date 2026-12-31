// Cómo se dibuja una tecla cuando se juega con el dedo (plan, 5.27): en su lugar, el mando que hace lo mismo.
import { SELECTOR } from '../nucleo/items.ts';
import { elemento, icono } from './dom.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';

export interface Trozo {
  readonly texto: string;
  readonly tecla: boolean;
}

/** `palanca`: las cuatro flechas seguidas. `usar`: el botón. Un número: la casilla de ese objeto. */
export type Signo = 'palanca' | 'usar' | (typeof SELECTOR)[number];

const FLECHAS = ['←', '↑', '↓', '→'];

/** Lo mismo que `trozos`, con los signos de los mandos donde había teclas. Una flecha sola no es una tecla: dice hacia dónde. */
export function conSignos(trozos: readonly Trozo[]): (Trozo | Signo)[] {
  const salida: (Trozo | Signo)[] = [];
  for (let i = 0; i < trozos.length; i++) {
    // Las cuatro, con lo que las separe.
    const siete = trozos.slice(i, i + 7);
    const flechas = siete.filter((t) => t.tecla && FLECHAS.includes(t.texto));
    if (flechas.length === 4 && siete[0]!.tecla && siete.every((t) => t.tecla || !t.texto.trim())) {
      salida.push('palanca');
      i += 6;
      continue;
    }
    const t = trozos[i]!;
    const item = t.tecla ? SELECTOR[Number(t.texto) - 1] : undefined;
    salida.push(t.tecla && t.texto === 'Espacio' ? 'usar' : (item ?? t));
  }
  return salida;
}

export function dibujarSigno(signo: Signo): HTMLElement {
  if (signo === 'palanca' || signo === 'usar') return elemento('span', `signo ${signo === 'usar' ? 'signo-usar' : 'signo-palanca'}`);
  const casilla = elemento('span', 'signo signo-objeto');
  casilla.append(icono(IMAGENES_ITEMS[signo]));
  return casilla;
}
