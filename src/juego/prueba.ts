// Lo que se dicen el editor y la página en la que se prueba un nivel (plan, T7.5). Sin DOM.
import type { Nivel } from '../nucleo/nivel.ts';

/** Contenido de un almacén: clave y texto. */
export type Copia = Readonly<Record<string, string>>;

export type AlEditor =
  /** La página está cargada y espera el nivel. */
  | { readonly tipo: 'lista' }
  /** Se ha dibujado por primera vez. */
  | { readonly tipo: 'jugando' }
  /** Se ha llegado a EUREKA. */
  | { readonly tipo: 'completado' }
  /** Se quiere volver. `copia`: cómo han quedado las opciones de la prueba, para la siguiente. */
  | { readonly tipo: 'volver'; readonly copia: Copia }
  | { readonly tipo: 'fallo'; readonly mensaje: string };

export interface APrueba {
  readonly tipo: 'empezar';
  readonly nivel: Nivel;
  readonly copia: Copia;
}

/** Almacén que solo vive en memoria: lo que se cambie en una prueba no llega al del jugador. */
export class AlmacenEnMemoria implements Storage {
  readonly #datos: Map<string, string>;

  constructor(copia: Copia = {}) {
    this.#datos = new Map(Object.entries(copia));
  }

  get length(): number {
    return this.#datos.size;
  }

  get copia(): Copia {
    return Object.fromEntries(this.#datos);
  }

  key(i: number): string | null {
    return [...this.#datos.keys()][i] ?? null;
  }

  getItem(clave: string): string | null {
    return this.#datos.get(clave) ?? null;
  }

  setItem(clave: string, texto: string): void {
    this.#datos.set(clave, String(texto));
  }

  removeItem(clave: string): void {
    this.#datos.delete(clave);
  }

  clear(): void {
    this.#datos.clear();
  }
}
