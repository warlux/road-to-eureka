// Cuándo saluda la familia y cuándo corre el perro en la casa del inicio (plan, 5.25). Sin Phaser. Los dos lo hacen al parar el carro a su
// lado, y otra vez cada cierto rato mientras siga ahí.

export const BIENVENIDA_CASA = {
  /** Cada saludo: `veces` con el brazo arriba, y lo que dura arriba o abajo. */
  saludoMs: 260, veces: 5,
  /** El perro echa a correr un poco después, y hace `carreras` de ida o de vuelta. */
  primeroMs: 500, carreras: 4, carreraMs: 1650,
  /** De un saludo al siguiente: el perro descansa unos segundos entre ronda y ronda. */
  rondaMs: 12_500,
} as const;

const { saludoMs, veces, primeroMs, carreras, carreraMs, rondaMs } = BIENVENIDA_CASA;
const CARRERA_ENTERA = carreras * carreraMs;

export class Bienvenida {
  /** Ms que lleva el carro parado junto a la casa. */
  #enCasa = 0;
  /** Ms que lleva corriendo el perro, o `null` si descansa. */
  #corre: number | null = null;
  /** Cuántas veces ha salido a correr: así no hay dos rondas iguales. */
  #ronda = 0;

  /** `junto`: el carro está parado en el inicio. */
  avanzar(delta: number, junto: boolean): void {
    // Una ronda empezada se termina aunque el carro se vaya: si no, el perro volvería a su sitio de golpe.
    if (this.#corre !== null) this.#corre += delta;
    if (this.#corre !== null && this.#corre >= CARRERA_ENTERA) this.#corre = null;
    const antes = this.#enCasa;
    this.#enCasa = junto ? antes + delta : 0;
    const salidas = (ms: number): number => Math.floor((ms - primeroMs) / rondaMs);
    if (!junto || this.#corre !== null || salidas(this.#enCasa) === salidas(antes)) return;
    this.#corre = 0;
    this.#ronda++;
  }

  /** En qué movimiento del saludo van, o `null` si no saludan: en los pares, uno de los dos tiene el brazo arriba, y en los impares, el otro. */
  get saludo(): number | null {
    const n = Math.floor((this.#enCasa % rondaMs) / saludoMs);
    return this.#enCasa > 0 && n < 2 * veces ? n : null;
  }

  get perro(): { readonly corre: number | null; readonly ronda: number } {
    return { corre: this.#corre, ronda: this.#ronda };
  }
}
