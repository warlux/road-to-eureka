// Cambios que admite un nivel en el editor (plan, T7.1). Sin DOM.
// Un comando solo dice qué se quiere; lo que no tenga sentido en el nivel que hay (fuera de la rejilla, sin pista)
// no hace nada. Nunca lanza: el editor no impide seguir trabajando.
import { ITEMS, seGana, type ItemId } from '../nucleo/items.ts';
import type { Casilla, Nivel, PistaNivel } from '../nucleo/nivel.ts';
import { limpiarCartel } from '../nucleo/nombre.ts';
import { LADOS, type FormaPista, type Lado } from '../nucleo/pistas.ts';

/** `abismo` no se pone como item: ese efecto lo da el tipo de pista (6.5). */
export type ItemNivel = Exclude<ItemId, 'abismo'>;

/** Lo que se puede cambiar de una pista sin moverla. `null` quita el item. */
export interface CambiosPista extends Partial<FormaPista> {
  readonly bloque?: string;
  readonly item?: ItemNivel | null;
  readonly secreto?: boolean;
  /** Se pierde si el item deja de ser uno que se gana. */
  readonly itemSecreto?: boolean;
  readonly compuertas?: readonly Lado[];
  /** Lo que dice el cartel. `null` lo borra. Se pierde si el item deja de ser uno. */
  readonly texto?: string | null;
}

export type Comando =
  /** Pistas enteras, tal cual: al pegar o mover. Sustituyen a lo que hubiera en su casilla. */
  | { readonly tipo: 'poner'; readonly pistas: readonly PistaNivel[] }
  /** Da esta forma a una casilla. Si ya tenía pista, conserva bloque, item, secreto y las compuertas de los brazos que sigan (E6). */
  | { readonly tipo: 'forma'; readonly casilla: Casilla; readonly forma: FormaPista; readonly bloque: string }
  /** En las casillas sin pista no hace nada. */
  | { readonly tipo: 'cambiar'; readonly casillas: readonly Casilla[]; readonly cambios: CambiosPista }
  | { readonly tipo: 'borrar'; readonly casillas: readonly Casilla[] }
  | { readonly tipo: 'inicio'; readonly casilla: Casilla | null }
  /** Filas o columnas que se añaden en cada borde, o se quitan si es negativo. Lo que quede fuera se pierde. */
  | { readonly tipo: 'tamano'; readonly bordes: Partial<Readonly<Record<Lado, number>>> }
  /** El id se comprueba al guardar, no aquí. `null` quita el nombre. */
  | { readonly tipo: 'datos'; readonly id?: string; readonly desarrollo?: boolean; readonly nombre?: string | null };

export type Cabecera = Omit<Nivel, 'pistas'>;

export const clave = ({ x, y }: Casilla): string => `${x},${y}`;

export const dentro = ({ ancho, alto }: Pick<Nivel, 'ancho' | 'alto'>, { x, y }: Casilla): boolean =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < ancho && y < alto;

/** Parte de un túnel: no significa nada en otra clase de pista. */
export const esDeTunel = (item: ItemId | undefined): boolean => item !== undefined && ['tunel', 'pasarNivel'].includes(ITEMS[item].efecto.tipo);

/** Deja solo lo que el formato admite: flechas y compuertas en brazos que existen, y rampa y tablero en su tipo. */
function limpia({ x, y, bloque, tipo, brazos, flechas, compuertas = [], rampa, tablero, item, secreto, itemSecreto, texto }: PistaNivel): PistaNivel {
  const abiertos = LADOS.filter((l) => brazos.includes(l));
  const cierran = abiertos.filter((l) => compuertas.includes(l));
  return {
    x,
    y,
    bloque,
    tipo,
    brazos: abiertos,
    flechas: abiertos.filter((l) => flechas.includes(l)),
    ...(cierran.length && { compuertas: cierran }),
    ...(tipo === 'rampa' && { rampa: rampa ?? abiertos[0] ?? 'N' }),
    ...(tipo === 'puente' && { tablero: tablero ?? 'H' }),
    ...(item && item !== 'abismo' && { item }),
    ...(secreto && { secreto }),
    ...(itemSecreto && item && seGana(item) && { itemSecreto }),
    ...(texto && item === 'cartel' && { texto }),
  };
}

/** Lo que se va a cambiar de un nivel, sin tocarlo todavía. */
export class Borrador {
  cabecera: Cabecera;
  /** Columnas y filas que se han añadido a la izquierda y arriba: lo que había está ahora esas casillas más allá. */
  corrido: Casilla = { x: 0, y: 0 };
  /** Pista nueva de cada casilla tocada; `null` si se queda sin ella. */
  readonly casillas = new Map<string, PistaNivel | null>();
  readonly #base: ReadonlyMap<string, PistaNivel>;

  constructor(cabecera: Cabecera, base: ReadonlyMap<string, PistaNivel>) {
    this.cabecera = cabecera;
    this.#base = base;
  }

  aplicar(c: Comando): void {
    switch (c.tipo) {
      case 'poner':
        for (const p of c.pistas) this.#poner(p);
        break;
      case 'forma': {
        const { x, y } = c.casilla;
        const { tipo, brazos, flechas, rampa, tablero } = c.forma;
        const antes = this.#en(c.casilla);
        const item = tipo !== 'tunel' && esDeTunel(antes?.item) ? undefined : antes?.item;
        this.#poner({ bloque: c.bloque, ...antes, x, y, tipo, brazos, flechas, rampa, tablero, item });
        break;
      }
      case 'cambiar':
        for (const casilla of c.casillas) {
          const antes = this.#en(casilla);
          if (!antes) continue;
          const { item, secreto, itemSecreto, texto, ...forma } = c.cambios;
          const resto = Object.fromEntries(Object.entries(forma).filter(([, v]) => v !== undefined));
          this.#poner({
            ...antes,
            ...resto,
            item: item === undefined ? antes.item : (item ?? undefined),
            secreto: (secreto ?? antes.secreto) || undefined,
            itemSecreto: (itemSecreto ?? antes.itemSecreto) || undefined,
            texto: texto === undefined ? antes.texto : texto === null ? undefined : limpiarCartel(texto),
          });
        }
        break;
      case 'borrar':
        for (const casilla of c.casillas) if (this.#en(casilla)) this.casillas.set(clave(casilla), null);
        break;
      case 'inicio':
        if (!c.casilla) this.#fijarInicio(undefined);
        else if (dentro(this.cabecera, c.casilla)) this.#fijarInicio({ x: c.casilla.x, y: c.casilla.y });
        break;
      case 'tamano':
        this.#redimensionar(c.bordes);
        break;
      case 'datos': {
        const { desarrollo, nombre, ...resto } = this.cabecera;
        const nuevo = c.nombre === undefined ? nombre : (c.nombre ?? undefined);
        this.cabecera = { ...resto, id: c.id ?? resto.id, ...(nuevo !== undefined && { nombre: nuevo }), ...((c.desarrollo ?? desarrollo) && { desarrollo: true }) };
      }
    }
  }

  #en(casilla: Casilla): PistaNivel | undefined {
    const nueva = this.casillas.get(clave(casilla));
    return nueva === undefined ? this.#base.get(clave(casilla)) : (nueva ?? undefined);
  }

  #poner(p: PistaNivel): void {
    if (dentro(this.cabecera, p)) this.casillas.set(clave(p), limpia(p));
  }

  #fijarInicio(inicio: Casilla | undefined): void {
    const { inicio: _, ...resto } = this.cabecera;
    this.cabecera = { ...resto, ...(inicio && { inicio }) };
  }

  #redimensionar({ N = 0, S = 0, E = 0, O = 0 }: Partial<Readonly<Record<Lado, number>>>): void {
    const [ancho, alto] = [this.cabecera.ancho + E + O, this.cabecera.alto + N + S];
    if (![N, S, E, O].every(Number.isInteger) || ancho < 1 || alto < 1) return;
    const todas = [...new Set([...this.#base.keys(), ...this.casillas.keys()])].flatMap((k) => {
      const [x, y] = k.split(',').map(Number) as [number, number];
      return this.#en({ x, y }) ?? [];
    });
    for (const p of todas) this.casillas.set(clave(p), null);
    this.cabecera = { ...this.cabecera, ancho, alto };
    this.corrido = { x: this.corrido.x + O, y: this.corrido.y + N };
    for (const p of todas) this.#poner({ ...p, x: p.x + O, y: p.y + N });
    const { inicio } = this.cabecera;
    if (!inicio) return;
    const movido = { x: inicio.x + O, y: inicio.y + N };
    this.#fijarInicio(dentro(this.cabecera, movido) ? movido : undefined);
  }
}
