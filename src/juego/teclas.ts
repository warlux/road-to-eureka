// Lógica de las teclas (plan, T3.3). Sin Phaser ni DOM: `teclado.ts` le pasa los eventos del navegador.
import { SELECTOR, type ItemContable } from '../nucleo/items.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import type { Entrada } from '../nucleo/sim/estado.ts';

/** Teclas que no llegan a la simulación. */
export type Orden = 'mapa' | 'pausa' | 'silencio' | 'aceptar';
type Accion = 'usarItem' | 'siguienteItem' | Orden;

// Por posición en el teclado (`KeyboardEvent.code`), para que WASD valga con cualquier distribución.
const DIRECCIONES: Readonly<Record<string, Lado>> = {
  ArrowUp: 'N',
  ArrowDown: 'S',
  ArrowRight: 'E',
  ArrowLeft: 'O',
  KeyW: 'N',
  KeyS: 'S',
  KeyD: 'E',
  KeyA: 'O',
};
const ACCIONES: Readonly<Record<string, Accion>> = {
  Space: 'usarItem',
  ControlLeft: 'siguienteItem',
  ControlRight: 'siguienteItem',
  KeyQ: 'siguienteItem',
  KeyM: 'mapa',
  KeyN: 'silencio',
  Escape: 'pausa',
  Enter: 'aceptar',
  NumpadEnter: 'aceptar',
};

/** `1` a `5`, también en el teclado numérico: cada una elige su casilla. */
const CASILLAS: Readonly<Record<string, ItemContable>> = Object.fromEntries(
  SELECTOR.flatMap((item, i) => [[`Digit${i + 1}`, item], [`Numpad${i + 1}`, item]]),
);

export const esTeclaDelJuego = (tecla: string): boolean => [DIRECCIONES, ACCIONES, CASILLAS].some((tabla) => Object.hasOwn(tabla, tecla));

export class Teclas {
  /** Teclas pulsadas, de la más antigua a la más reciente. */
  #pulsadas: string[] = [];
  /** Direcciones soltadas antes de que un paso las leyera: aún cuentan para el siguiente. */
  #cortas = new Set<string>();
  #sinLeer = new Set<string>();
  #acciones = new Set<Accion>();
  #casilla: ItemContable | null = null;
  /** Hacia donde empuja la palanca de la pantalla. El último es hacia el que mira. */
  #palanca: readonly Lado[] = [];

  /** La repetición automática de una tecla mantenida no cuenta como otra pulsación. */
  pulsar(tecla: string, repetida = false): void {
    if (repetida || !esTeclaDelJuego(tecla)) return;
    if (this.#pulsadas.includes(tecla)) {
      // Soltada y vuelta a pulsar entre dos pasos: pasa a ser la más reciente.
      if (!this.#cortas.delete(tecla)) return;
      this.#quitar(tecla);
    }
    this.#pulsadas.push(tecla);
    this.#sinLeer.add(tecla);
    const accion = ACCIONES[tecla];
    if (accion) this.#acciones.add(accion);
    this.#casilla = CASILLAS[tecla] ?? this.#casilla;
  }

  soltar(tecla: string): void {
    if (this.#sinLeer.has(tecla)) this.#cortas.add(tecla);
    else this.#quitar(tecla);
  }

  /** Una tecla que se pulsa y se suelta: lo que hace un botón de la pantalla. */
  toque(tecla: string): void {
    this.pulsar(tecla);
    this.soltar(tecla);
  }

  dirigir(lados: readonly Lado[]): void {
    this.#palanca = [...lados];
  }

  /** Al perder el foco: no llegará el aviso de que se soltaron. */
  soltarTodo(): void {
    this.#palanca = [];
    this.#pulsadas = [];
    this.#cortas.clear();
    this.#sinLeer.clear();
    this.#acciones.clear();
    this.#casilla = null;
  }

  /** Entrada para un paso de la simulación. */
  leer(): Entrada {
    const lados = [...this.#pulsadas.flatMap((t) => DIRECCIONES[t] ?? []), ...this.#palanca];
    /** Con dos direcciones opuestas también manda la última. */
    const eje = (a: Lado, b: Lado): Lado | undefined => lados.filter((l) => l === a || l === b).at(-1);
    const horizontal = eje('E', 'O');
    const vertical = eje('N', 'S');
    const entrada: Entrada = {
      dx: (horizontal ? VECINO[horizontal][0] : 0) as Entrada['dx'],
      dy: (vertical ? VECINO[vertical][1] : 0) as Entrada['dy'],
      mira: lados.at(-1) ?? null,
      usarItem: this.#acciones.delete('usarItem'),
      siguienteItem: this.#acciones.delete('siguienteItem'),
      elegir: this.#casilla,
    };
    this.#casilla = null;
    this.#sinLeer.clear();
    for (const tecla of this.#cortas) this.#quitar(tecla);
    this.#cortas.clear();
    return entrada;
  }

  /** Órdenes pulsadas desde la última vez. */
  leerOrdenes(): Orden[] {
    return (['mapa', 'pausa', 'silencio', 'aceptar'] as const).filter((orden) => this.#acciones.delete(orden));
  }

  #quitar(tecla: string): void {
    this.#pulsadas = this.#pulsadas.filter((t) => t !== tecla);
  }
}
