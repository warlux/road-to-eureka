// Un nivel abierto en el editor: cambia solo con comandos, y todos se pueden deshacer (plan, T7.1). Sin DOM.
import { escribirNivel, escribirPista, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import { Borrador, clave, type Cabecera, type Comando } from './comandos.ts';

interface CambioCasilla {
  readonly antes: PistaNivel | null;
  readonly despues: PistaNivel | null;
}

/** Un paso de deshacer. Guarda solo lo que cambió. */
interface Paso {
  readonly gesto: symbol | null;
  readonly casillas: ReadonlyMap<string, CambioCasilla>;
  readonly cabecera: { readonly antes: Cabecera; readonly despues: Cabecera };
  readonly corrido: Casilla;
}

/** `corrido`: columnas y filas que se ha desplazado todo, al crecer o encoger por la izquierda o por arriba. */
export type AlCambiar = (corrido: Casilla) => void;

const QUIETO: Casilla = { x: 0, y: 0 };

const mismaPista = (a: PistaNivel | null, b: PistaNivel | null): boolean => a === b || (a !== null && b !== null && escribirPista(a) === escribirPista(b));
const mismaCabecera = (a: Cabecera, b: Cabecera): boolean => a === b || escribirNivel({ ...a, pistas: [] }) === escribirNivel({ ...b, pistas: [] });

export class Documento {
  #cabecera: Cabecera;
  readonly #pistas: Map<string, PistaNivel>;
  #hechos: Paso[] = [];
  #deshechos: Paso[] = [];
  #nivel: Nivel | null;
  #texto: string | null = null;
  #guardado: string;
  #callado = false;
  readonly #oyentes = new Set<AlCambiar>();

  constructor(nivel: Nivel) {
    const { pistas, ...cabecera } = nivel;
    this.#cabecera = cabecera;
    this.#pistas = new Map(pistas.map((p) => [clave(p), p]));
    this.#nivel = nivel;
    this.#guardado = this.texto;
  }

  /** El nivel tal como está. Es otro objeto después de cada cambio. */
  get nivel(): Nivel {
    return (this.#nivel ??= { ...this.#cabecera, pistas: [...this.#pistas.values()] });
  }

  /** Lo que se guardaría. */
  get texto(): string {
    return (this.#texto ??= escribirNivel(this.nivel));
  }

  /** Hay algo sin guardar. Deshacerlo todo vuelve a dejarlo como estaba. */
  get conCambios(): boolean {
    return this.texto !== this.#guardado;
  }

  get puedeDeshacer(): boolean {
    return this.#hechos.length > 0;
  }

  get puedeRehacer(): boolean {
    return this.#deshechos.length > 0;
  }

  en({ x, y }: Casilla): PistaNivel | undefined {
    return this.#pistas.get(`${x},${y}`);
  }

  /** Avisa después de cada cambio. Devuelve cómo dejar de escuchar. */
  alCambiar(oyente: AlCambiar): () => void {
    this.#oyentes.add(oyente);
    return () => this.#oyentes.delete(oyente);
  }

  /** Eso es lo que hay ahora en su archivo. Puede haber cambios posteriores, hechos mientras se guardaba. */
  marcarGuardado(texto = this.texto): void {
    this.#guardado = texto;
    this.#avisar(QUIETO);
  }

  /**
   * Aplica los comandos en un solo paso de deshacer. Los que se den con el mismo `gesto`, uno tras otro, son también
   * un único paso: así un arrastre se deshace de una vez. Devuelve `false` si nada ha cambiado.
   */
  aplicar(comandos: Comando | readonly Comando[], gesto: symbol | null = null): boolean {
    const borrador = new Borrador(this.#cabecera, this.#pistas);
    for (const c of Array.isArray(comandos) ? (comandos as readonly Comando[]) : [comandos as Comando]) borrador.aplicar(c);

    const casillas = new Map<string, CambioCasilla>();
    for (const [k, despues] of borrador.casillas) {
      const antes = this.#pistas.get(k) ?? null;
      if (!mismaPista(antes, despues)) casillas.set(k, { antes, despues });
    }
    const cabecera = { antes: this.#cabecera, despues: borrador.cabecera };
    if (!casillas.size && mismaCabecera(cabecera.antes, cabecera.despues)) return false;

    const nuevo: Paso = { gesto, casillas, cabecera, corrido: borrador.corrido };
    const ultimo = this.#hechos.at(-1);
    if (gesto && ultimo?.gesto === gesto) {
      this.#hechos.pop();
      const unido = unir(ultimo, nuevo);
      if (unido) this.#hechos.push(unido);
    } else {
      this.#hechos.push(nuevo);
    }
    this.#deshechos = [];
    this.#llevar(nuevo, 'despues');
    return true;
  }

  /** Le cambia el id sin que sea un paso: deshacer no le devuelve el de antes. */
  renombrar(id: string): void {
    const con = (cabecera: Cabecera): Cabecera => ({ ...cabecera, id });
    const pasos = (lista: Paso[]): Paso[] => lista.map((p) => ({ ...p, cabecera: { antes: con(p.cabecera.antes), despues: con(p.cabecera.despues) } }));
    this.#cabecera = con(this.#cabecera);
    this.#hechos = pasos(this.#hechos);
    this.#deshechos = pasos(this.#deshechos);
    this.#nivel = null;
    this.#texto = null;
    this.#avisar(QUIETO);
  }

  deshacer(): boolean {
    const paso = this.#hechos.pop();
    if (!paso) return false;
    this.#deshechos.push(paso);
    this.#llevar(paso, 'antes');
    return true;
  }

  rehacer(): boolean {
    const paso = this.#deshechos.pop();
    if (!paso) return false;
    this.#hechos.push(paso);
    this.#llevar(paso, 'despues');
    return true;
  }

  /** Deja el nivel como antes de un gesto a medias, sin que se pueda rehacer. */
  cancelar(gesto: symbol): void {
    const paso = this.#hechos.at(-1);
    if (paso?.gesto !== gesto) return;
    this.#hechos.pop();
    this.#llevar(paso, 'antes');
  }

  /** Lo que un gesto llevaba hecho se cambia por esto, contado desde el nivel que había al empezarlo. Avisa una sola vez. */
  sustituir(comandos: readonly Comando[], gesto: symbol): void {
    const paso = this.#hechos.at(-1);
    if (paso?.gesto !== gesto) return void this.aplicar(comandos, gesto);
    this.#hechos.pop();
    const { nivel } = this;
    this.#callado = true;
    this.#llevar(paso, 'antes');
    this.aplicar(comandos, gesto);
    this.#callado = false;
    const ahora = this.#hechos.at(-1);
    const corrido = ahora?.gesto === gesto ? ahora.corrido : QUIETO;
    if (nivel !== this.nivel) this.#avisar({ x: corrido.x - paso.corrido.x, y: corrido.y - paso.corrido.y });
  }

  #llevar({ casillas, cabecera, corrido }: Paso, a: 'antes' | 'despues'): void {
    this.#cabecera = cabecera[a];
    for (const [k, cambio] of casillas) {
      const p = cambio[a];
      if (p) this.#pistas.set(k, p);
      else this.#pistas.delete(k);
    }
    this.#nivel = null;
    this.#texto = null;
    // El `+ 0` evita un -0.
    this.#avisar(a === 'despues' ? corrido : { x: -corrido.x + 0, y: -corrido.y + 0 });
  }

  #avisar(corrido: Casilla): void {
    if (this.#callado) return;
    for (const oyente of [...this.#oyentes]) oyente(corrido);
  }
}

/** Dos pasos seguidos en uno, o `null` si el segundo deshace el primero. */
function unir(a: Paso, b: Paso): Paso | null {
  const casillas = new Map(a.casillas);
  for (const [k, { antes, despues }] of b.casillas) {
    const inicial = casillas.has(k) ? casillas.get(k)!.antes : antes;
    if (mismaPista(inicial, despues)) casillas.delete(k);
    else casillas.set(k, { antes: inicial, despues });
  }
  const cabecera = { antes: a.cabecera.antes, despues: b.cabecera.despues };
  const corrido = { x: a.corrido.x + b.corrido.x, y: a.corrido.y + b.corrido.y };
  return casillas.size || !mismaCabecera(cabecera.antes, cabecera.despues) ? { gesto: a.gesto, casillas, cabecera, corrido } : null;
}
