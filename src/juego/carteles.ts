// Leer un cartel al pasar (plan, 5.23): cuál se ve, cuánto se queda y dónde. Sin DOM ni Phaser.
import type { Lado } from '../nucleo/pistas.ts';
import { trozosDeCartel } from '../nucleo/nombre.ts';
import { CARTEL } from './ajustes.ts';
import type { Rect } from './guia.ts';

/** Lo que se tarda en leerlo sin prisa, en ms. Una tecla se reconoce de un vistazo, tenga las letras que tenga. */
export const leerMs = (texto: string): number =>
  CARTEL.baseMs + CARTEL.porLetraMs * trozosDeCartel(texto).reduce((n, t) => n + (t.tecla ? 3 : [...t.texto].length), 0);

export type Sitio = 'arriba' | 'abajo';

export interface Leido {
  readonly pista: number;
  readonly texto: string;
  sitio: Sitio;
  /** Ms que lleva a la vista. */
  t: number;
  /** Ms que lleva yéndose, o `null`. */
  sale: number | null;
}

export class Lectura {
  actual: Leido | null = null;

  /** `encima`: cartel en el que está el carro. `donde`: decide su sitio, una sola vez. Devuelve `true` si empieza a verse uno. */
  avanzar(delta: number, encima: { readonly pista: number; readonly texto: string } | null, donde: () => Sitio): boolean {
    const { actual } = this;
    if (encima && (!actual || actual.pista !== encima.pista || actual.sale !== null)) {
      // Volver al que se estaba yendo no lo baja otra vez: se queda donde está.
      const mismo = actual?.pista === encima.pista;
      this.actual = { ...encima, sitio: mismo ? actual.sitio : donde(), t: mismo ? CARTEL.entraMs : 0, sale: null };
      return !mismo;
    }
    if (!actual) return false;
    actual.t += delta;
    if (actual.sale !== null) actual.sale += delta;
    else if (!encima && actual.t >= leerMs(actual.texto)) actual.sale = 0;
    if (actual.sale !== null && actual.sale >= CARTEL.saleMs) this.actual = null;
    return false;
  }

  /** Arriba ha salido otro anuncio: el que hubiera ahí baja, y se lee desde el principio. */
  apartar(): void {
    const { actual } = this;
    if (actual?.sitio !== 'arriba' || actual.sale !== null) return;
    actual.sitio = 'abajo';
    actual.t = 0;
  }

  limpiar(): void {
    this.actual = null;
  }
}

/** Por donde estorbe menos: lejos de hacia donde va el carro y, si va de lado o está parado, donde haya menos camino a la vista. */
export function sitioDe(rumbo: Lado | null, camino: Readonly<Record<Sitio, number>>, ocupado: Readonly<Record<Sitio, boolean>>): Sitio {
  if (ocupado.arriba !== ocupado.abajo) return ocupado.arriba ? 'abajo' : 'arriba';
  if (rumbo === 'N') return 'abajo';
  if (rumbo === 'S') return 'arriba';
  return camino.arriba > camino.abajo ? 'abajo' : 'arriba';
}

/** Hueco libre a lo ancho en una franja del área de juego, alrededor de su centro. */
export function hueco(area: Rect, y: number, alto: number, estorbos: readonly Rect[]): { readonly x: number; readonly ancho: number } {
  const centro = area.x + area.ancho / 2;
  let [desde, hasta] = [area.x, area.x + area.ancho];
  for (const e of estorbos) {
    if (e.y >= y + alto || e.y + e.alto <= y) continue;
    if (e.x + e.ancho / 2 < centro) desde = Math.max(desde, e.x + e.ancho);
    else hasta = Math.min(hasta, e.x);
  }
  return { x: desde, ancho: Math.max(0, hasta - desde) };
}
