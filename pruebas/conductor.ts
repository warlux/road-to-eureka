// Ayudas para manejar una simulación desde las pruebas: órdenes sueltas y un bot que sigue una ruta.
import { analizar, type PasoRuta } from '../src/nucleo/analisis.ts';
import type { ItemContable, ItemId } from '../src/nucleo/items.ts';
import type { Casilla, Nivel } from '../src/nucleo/nivel.ts';
import { LADOS, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { jugadorInicial, type Entrada, type EstadoSim, type Evento, type Jugador, type Mundo } from '../src/nucleo/sim/estado.ts';
import { crearLaberinto, murosCerca, type Laberinto } from '../src/nucleo/sim/laberinto.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';
import { VEHICULO_V1 } from '../src/nucleo/vehiculos.ts';
import { traspuesto, TRASPUESTO } from './niveles.ts';

export const QUIETO: Entrada = { dx: 0, dy: 0, mira: null, usarItem: false, siguienteItem: false, elegir: null };

/** Jugador que va a `velocidad` px/s. */
export const aVelocidad = (velocidad: number, bolsa: Partial<Jugador['bolsa']> = {}): Jugador =>
  jugadorInicial(bolsa, { ...VEHICULO_V1, velocidad });

export class Conductor {
  readonly sim: Simulacion;
  readonly eventos: Evento[] = [];
  readonly nivel: Nivel;
  readonly laberinto: Laberinto;

  constructor(nivel: Nivel, jugador: Jugador = jugadorInicial(), semilla = 1, antes?: ConstructorParameters<typeof Simulacion>[3]) {
    this.nivel = nivel;
    this.laberinto = crearLaberinto(nivel);
    this.sim = new Simulacion(nivel, jugador, semilla, antes);
  }

  get estado() {
    return this.sim.estado;
  }

  /** Posición del carro respecto a la casilla `(x, y)`. */
  local(x: number, y: number): { x: number; y: number } {
    return { x: this.estado.carro.x - x * 100, y: this.estado.carro.y - y * 100 };
  }

  /** Casilla de la pista actual. */
  get casilla(): [number, number] {
    const p = this.nivel.pistas[this.estado.actual]!;
    return [p.x, p.y];
  }

  paso(cambios: Partial<Entrada> = {}): Evento[] {
    const nuevos = this.sim.paso({ ...QUIETO, ...cambios });
    this.eventos.push(...nuevos);
    return nuevos;
  }

  /** Mantiene pulsada una o dos direcciones durante `n` pasos. */
  mover(lados: string, n: number): this {
    for (let i = 0; i < n; i++) this.paso(hacia(lados));
    return this;
  }

  /** Mantiene la dirección hasta que se cumpla `listo`. Falla si no se cumple en `limite` pasos. */
  hasta(lados: string, listo: (c: this) => boolean, limite = 400): this {
    for (let i = 0; !listo(this); i++) {
      if (i >= limite) throw new Error(`No se cumple yendo hacia ${lados}; carro en ${JSON.stringify(this.estado.carro)}`);
      this.paso(hacia(lados));
    }
    return this;
  }

  /** Pulsa la tecla de usar item, mirando hacia `mira`. */
  usar(mira: Lado | null = null): Evento[] {
    return this.paso({ mira, usarItem: true });
  }

  /** Elige la casilla de `item`, si no lo está ya, y lo usa. */
  usarItem(item: ItemContable, mira: Lado | null = null): Evento[] {
    if (this.estado.seleccionado !== item) this.paso({ elegir: item });
    return this.usar(mira);
  }

  /** Espera a que termine el vuelo en curso. Devuelve los pasos que ha durado. */
  aterrizar(): number {
    let n = 0;
    for (; this.estado.vuelo; n++) this.paso();
    return n;
  }

  /** Hasta entrar en la pista `(x, y)`. */
  hastaPista(lados: string, x: number, y: number): this {
    return this.hasta(lados, () => this.casilla[0] === x && this.casilla[1] === y);
  }

  /** Para llamar a una regla suelta, como disparar sin que haya jefe. Sus eventos se suman a los de la partida. */
  get mundo(): Mundo {
    return { laberinto: this.laberinto, estado: this.estado as EstadoSim, eventos: this.eventos };
  }

  tipos(): Evento['tipo'][] {
    return this.eventos.map((e) => e.tipo);
  }
}

/** Juega el nivel traspuesto, pero se le habla y contesta como si no lo estuviera: así una misma prueba vale para los dos ejes. */
export class Girado extends Conductor {
  constructor(nivel: Nivel, jugador: Jugador = jugadorInicial(), semilla = 1) {
    super(traspuesto(nivel), jugador, semilla);
  }

  override paso({ dx = 0, dy = 0, mira = null, ...resto }: Partial<Entrada> = {}): Evento[] {
    return super.paso({ ...resto, dx: dy, dy: dx, mira: mira && TRASPUESTO[mira] });
  }

  override local(x: number, y: number): { x: number; y: number } {
    const p = super.local(y, x);
    return { x: p.y, y: p.x };
  }

  override get casilla(): [number, number] {
    const [x, y] = super.casilla;
    return [y, x];
  }
}

/** Los jefes atacan ya, sin presentación. */
export function despertar(c: Conductor): Conductor {
  for (const jefe of c.mundo.estado.jefes) Object.assign(jefe, { modo: 'entrando', despiertaEn: 0, presentado: true });
  return c;
}

export function hacia(lados: string): Partial<Entrada> {
  let dx = 0;
  let dy = 0;
  for (const l of LADOS.filter((l) => lados.includes(l))) {
    dx += VECINO[l][0];
    dy += VECINO[l][1];
  }
  return { dx: dx as Entrada['dx'], dy: dy as Entrada['dy'], mira: (lados[0] as Lado | undefined) ?? null };
}

/** Carro entero en la zona central, con holgura para los decimales. */
const enCentro = ({ x, y }: { x: number; y: number }): boolean =>
  Math.min(x, y) >= 30 - 1e-6 && Math.max(x, y) <= 50 + 1e-6;

/** Lado de `a` por el que se va hacia `b`. */
const ladoEntre = (a: Casilla, b: Casilla): Lado => (b.x > a.x ? 'E' : b.x < a.x ? 'O' : b.y > a.y ? 'S' : 'N');

const GOLPEAN: readonly (ItemId | undefined)[] = ['bomba', 'muro', 'muroGrande', 'tnt'];

/** La ruta de quien ya se sabe el nivel: sin volar ni llevarse golpes. Si no hay ninguna así, la más corta. */
export const rutaTranquila = (n: Nivel): readonly PasoRuta[] =>
  analizar({ ...n, pistas: n.pistas.filter((p) => p.tipo !== 'rampa' && !GOLPEAN.includes(p.item)) }).ruta ?? analizar(n).ruta!;

/**
 * Sigue la ruta casilla a casilla solo con las teclas. Pulsa hacia la casilla siguiente y, mientras
 * el carro no esté alineado con el pasillo, también hacia el centro. Devuelve los pasos que tardó. `hastaLaMeta`: la ruta acaba en ella.
 */
export function seguirRuta(c: Conductor, ruta: readonly PasoRuta[], hastaLaMeta = true): number {
  const donde = (p: Casilla): string => `(${p.x}, ${p.y}), carro en ${JSON.stringify(c.estado.carro)}`;
  for (let i = 0; i < ruta.length - 1; i++) {
    const [a, b] = [ruta[i]!, ruta[i + 1]!];
    const lado = ladoEntre(a, b);
    const antes = ruta[i - 1];
    const { tablero } = c.nivel.pistas[c.estado.actual]!;
    if (tablero && c.estado.ejePuente === tablero && c.estado.puentesRotos.includes(c.estado.actual)) {
      // Por arriba de un puente roto solo se pasa saltando desde su brazo.
      c.usarItem('salto', lado);
      c.aterrizar();
    }
    if (antes?.x === b.x && antes.y === b.y) {
      // Da media vuelta: ha venido a por lo que hay en el centro.
      const [dx, dy] = VECINO[ladoEntre(antes, a)];
      c.hasta(ladoEntre(antes, a), () => dx * (c.local(a.x, a.y).x - 40) + dy * (c.local(a.x, a.y).y - 40) >= -5);
    }
    if (a.usarLlave) {
      // La boca cerrada detiene al carro en el centro, que es donde se usa la llave.
      c.hasta(lado, () => enCentro(c.local(a.x, a.y)));
      if (!c.usarItem('llaveN').some((e) => e.tipo === 'tunelAbierto')) throw new Error(`La llave no abre en ${donde(a)}`);
    }
    /** Hay que caer dos casillas más allá: gastar un salto en la rampa. */
    const largo = Math.abs(b.x - a.x) + Math.abs(b.y - a.y) === 2;
    for (let n = 0; !c.estado.fin && (c.casilla[0] !== b.x || c.casilla[1] !== b.y); n++) {
      if (n > 400) throw new Error(`Atascado en ${donde(a)}`);
      const local = c.local(a.x, a.y);
      const { x, y } = local;
      const desvio = VECINO[lado][0] ? y : x;
      const [antes, despues] = VECINO[lado][0] ? ['S', 'N'] : ['E', 'O'];
      const teclas = hacia(lado + (desvio < 30 ? antes : desvio > 50 ? despues : ''));
      if (largo && enCentro(local) && !c.estado.vuelo) c.usarItem('salto');
      else c.paso(teclas);
    }
  }
  if (!hastaLaMeta) return c.estado.paso;
  // La última casilla es la meta: basta con entrar en su túnel, y ya habrá terminado.
  const [a, b] = ruta.slice(-2) as [PasoRuta, PasoRuta];
  c.hasta(ladoEntre(a, b), () => c.estado.fin !== null);
  return c.estado.paso;
}

/** Muros de la pista `i` según la simulación, aparte de los que tiene siempre por su forma. */
export function murosMoviles(c: Conductor, i = c.estado.actual) {
  const p = c.nivel.pistas[i]!;
  const zona = { x: p.x * 100 + 1, y: p.y * 100 + 1, w: 98, h: 98 };
  return murosCerca(c.laberinto, c.estado, zona).slice(c.laberinto.muros[i]!.length);
}
