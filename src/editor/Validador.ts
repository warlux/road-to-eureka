// Pide análisis a un Web Worker y se queda solo con el último (plan, T7.5). El Worker se le da: así se prueba sin navegador.
import type { Aviso } from '../nucleo/analisis.ts';
import type { Nivel } from '../nucleo/nivel.ts';

export interface Pedido {
  readonly numero: number;
  readonly nivel: Nivel;
}

export interface Respuesta {
  readonly numero: number;
  readonly avisos: readonly Aviso[];
  /** El nivel es demasiado grande para explorarlo entero: faltan avisos. */
  readonly parcial: boolean;
}

type Trabajador = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

export class Validador {
  readonly #crear: () => Trabajador;
  #trabajador: Trabajador | null = null;
  #ocupado = false;
  #ultimo = 0;

  constructor(crear: () => Trabajador) {
    this.#crear = crear;
  }

  get ocupado(): boolean {
    return this.#ocupado;
  }

  /** Solo se llama a `alTerminar` con la respuesta del último pedido, o con `null` si el análisis falla. */
  pedir(nivel: Nivel, alTerminar: (respuesta: Respuesta | null) => void): void {
    this.cancelar();
    const numero = ++this.#ultimo;
    const trabajador = (this.#trabajador ??= this.#crear());
    this.#ocupado = true;
    const terminar = (respuesta: Respuesta | null): void => {
      if (numero !== this.#ultimo || !this.#ocupado) return;
      this.#ocupado = false;
      if (!respuesta) this.#tirar();
      alTerminar(respuesta);
    };
    trabajador.onmessage = ({ data }: MessageEvent<Respuesta>) => {
      if (data.numero === numero) terminar(data);
    };
    trabajador.onerror = () => terminar(null);
    trabajador.postMessage({ numero, nivel } satisfies Pedido);
  }

  /** Deja a medias el análisis en curso: no tiene sentido esperar a que acabe uno que ya no vale. */
  cancelar(): void {
    if (this.#ocupado) this.#tirar();
    this.#ocupado = false;
  }

  #tirar(): void {
    this.#trabajador?.terminate();
    this.#trabajador = null;
  }
}
