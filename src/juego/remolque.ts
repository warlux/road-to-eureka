// El viaje de la grúa por el mapa (etapa 2, 3.7): tras un GAME OVER remolca el carro desde el nivel hasta la casa, lo deja allí y se va a su
// taller. Sin Phaser. Las posiciones son centros, en px del mapa, y los ángulos, en radianes con 0 al norte.
import { camino, NODO, nodoDe, type Completados, type Overworld } from '../nucleo/overworld.ts';
import { GRUA } from '../pintor/grua.ts';

export const REMOLQUE = {
  /** Del centro de la grúa al del carro: su brazo, un poco de cable y el morro. */
  largo: GRUA.punta + 38,
  /** Engancha el carro antes de arrancar. */
  enganchaMs: 450,
  /** Rápido, pero que se vea: `msPorPx` de camino, entre `minMs` y `maxMs`. */
  msPorPx: 1.9, minMs: 1200, maxMs: 3000,
  /** Lo que tarda en irse después. */
  seVaMs: 750,
} as const;

interface Punto {
  readonly x: number;
  readonly y: number;
}
export interface Pieza extends Punto {
  readonly angulo: number;
}

/** Hacia dónde mira quien va de `a` a `b`. */
const rumbo = (a: Punto, b: Punto): number => Math.atan2(b.x - a.x, a.y - b.y);
/** Arranca y frena en `RAMPA` del tiempo, y entre medias va a ritmo constante: con una curva suave de punta a punta correría demasiado a mitad de un viaje largo. */
const RAMPA = 0.2;
const marcha = (v: number): number => {
  if (v > 0.5) return 1 - marcha(1 - v);
  return (v < RAMPA ? v ** 2 / (2 * RAMPA) : v - RAMPA / 2) / (1 - RAMPA);
};

export class Remolque {
  /** Por dónde pasa: del nivel a la casa y, de ahí, al taller. */
  readonly #puntos: readonly Punto[];
  /** Px de camino hasta la casa, y hasta el final. */
  readonly #hastaCasa: number;
  readonly #total: number;
  readonly #viajeMs: number;
  #t = 0;

  private constructor(puntos: readonly Punto[], hastaCasa: number, total: number) {
    this.#puntos = puntos;
    this.#hastaCasa = hastaCasa;
    this.#total = total;
    this.#viajeMs = Math.min(REMOLQUE.maxMs, Math.max(REMOLQUE.minMs, hastaCasa * REMOLQUE.msPorPx));
  }

  /** `desde`: el nodo del nivel. `null` si no hay nada que remolcar: ya está en casa, o no hay camino. */
  static de(mundo: Overworld, desde: string, completados: Completados): Remolque | null {
    const nodos = (a: string, b: string): Punto[] => {
      let nodo = nodoDe(mundo, a);
      return (camino(mundo, a, b, completados) ?? []).map((lado) => {
        nodo = nodoDe(mundo, nodo.salidas[lado]!.a);
        return { x: nodo.x + NODO / 2, y: nodo.y + NODO / 2 };
      });
    };
    const aCasa = nodos(desde, mundo.inicio);
    if (!aCasa.length) return null;
    const { x, y } = nodoDe(mundo, desde);
    const taller = mundo.nodos.find((n) => n.practica);
    const ida = [{ x: x + NODO / 2, y: y + NODO / 2 }, ...aCasa];
    const puntos = [...ida, ...(taller ? nodos(mundo.inicio, taller.id) : [])];
    const largo = (p: readonly Punto[]): number => p.slice(1).reduce((suma, b, i) => suma + Math.hypot(b.x - p[i]!.x, b.y - p[i]!.y), 0);
    return new Remolque(puntos, largo(ida), largo(puntos));
  }

  avanzar(delta: number): void {
    this.#t += delta;
  }

  /** El carro ya está en casa, y se puede conducir. */
  get entregado(): boolean {
    return this.#t >= REMOLQUE.enganchaMs + this.#viajeMs;
  }

  /** La grúa se ha ido. */
  get terminado(): boolean {
    return this.#t >= REMOLQUE.enganchaMs + this.#viajeMs + REMOLQUE.seVaMs;
  }

  /** Ya se mueve. */
  get enMarcha(): boolean {
    return this.#t >= REMOLQUE.enganchaMs && !this.terminado;
  }

  /** Mira siempre hacia la grúa, que tira de él: por eso gira tarde en las curvas. */
  get carro(): Pieza {
    const aqui = this.#en(this.#recorrido);
    return { ...aqui, angulo: rumbo(aqui, this.#en(this.#recorrido + REMOLQUE.largo)) };
  }

  /** `alfa`: se desvanece al llegar a su taller. */
  get grua(): Pieza & { readonly alfa: number } {
    const despues = Math.min(1, Math.max(0, (this.#t - REMOLQUE.enganchaMs - this.#viajeMs) / REMOLQUE.seVaMs));
    const s = this.#recorrido + REMOLQUE.largo;
    const final = Math.max(s, this.#total);
    const en = s + (final - s) * despues ** 1.5;
    // Entre sus dos ejes: así toma las curvas poco a poco.
    const medio = 24;
    return { ...this.#en(en), angulo: rumbo(this.#en(en - medio), this.#en(en + medio)), alfa: 1 - Math.max(0, (despues - 0.6) / 0.4) };
  }

  /** Px que lleva hechos el carro. */
  get #recorrido(): number {
    return this.#hastaCasa * marcha(Math.min(1, Math.max(0, (this.#t - REMOLQUE.enganchaMs) / this.#viajeMs)));
  }

  /** Punto a `s` px del principio. Más allá de los extremos sigue recto. */
  #en(s: number): Punto {
    const p = this.#puntos;
    let falta = s;
    for (let i = 0; ; i++) {
      const [a, b] = [p[i]!, p[i + 1]!];
      const largo = Math.hypot(b.x - a.x, b.y - a.y);
      if (falta <= largo || i === p.length - 2) return { x: a.x + ((b.x - a.x) * falta) / largo, y: a.y + ((b.y - a.y) * falta) / largo };
      falta -= largo;
    }
  }
}
