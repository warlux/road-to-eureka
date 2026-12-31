// Trabajo sin guardar que se conserva en el navegador (plan, T7.6). Sin DOM: recibe el almacén.
// Cada página abierta escribe en sus propias claves: nunca pisa lo que otra, o una anterior, dejara a medias.
import { escribirNivel, leerNivel, type Nivel } from '../nucleo/nivel.ts';
import type { Comando } from './comandos.ts';

const PREFIJO = 'editor:borrador:';

export const claveBorrador = (sesion: string, nombre: string): string => `${PREFIJO}${sesion}:${nombre}`;

export interface Borrador {
  readonly clave: string;
  /** Página que lo escribió. */
  readonly sesion: string;
  readonly nombre: string;
  readonly nivel: Nivel;
  /** Lo que había en el archivo al abrirlo, o `null` si nunca se guardó. */
  readonly base: string | null;
  /** Ms desde 1970. */
  readonly cuando: number;
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** Dónde se dejan: los de los niveles del juego, en `localStorage`; los de los propios, con ellos (`propios/BorradoresPropios.ts`). */
export interface LugarBorradores {
  poner(nombre: string, nivel: Nivel, base: string | null, cuando: number): boolean | Promise<boolean>;
  quitar(nombre: string): void | Promise<void>;
  descartar(clave: string): void | Promise<void>;
  ajenos(): Borrador[] | Promise<Borrador[]>;
}

/** Lo que queda libre para la partida aunque un borrador enorme llene lo demás. */
const RESERVA = ' '.repeat(200_000);
const CLAVE_RESERVA = 'editor:reserva';

export class Borradores implements LugarBorradores {
  readonly #almacen: () => Almacen;
  readonly #sesion: string;

  constructor(almacen: () => Almacen, sesion: string) {
    this.#almacen = almacen;
    this.#sesion = sesion;
  }

  /** `false` si el navegador no deja: está lleno o bloqueado. */
  poner(nombre: string, nivel: Nivel, base: string | null, cuando: number): boolean {
    try {
      const almacen = this.#almacen();
      const antes = almacen.getItem(this.#clave(nombre));
      almacen.setItem(this.#clave(nombre), JSON.stringify({ nombre, texto: escribirNivel(nivel), base, cuando }));
      try {
        almacen.setItem(CLAVE_RESERVA, RESERVA);
      } catch {
        // Cabe, pero el juego ya no podría guardar: se queda el de antes.
        if (antes === null) almacen.removeItem(this.#clave(nombre));
        else almacen.setItem(this.#clave(nombre), antes);
        return false;
      } finally {
        almacen.removeItem(CLAVE_RESERVA);
      }
      return true;
    } catch {
      return false;
    }
  }

  quitar(nombre: string): void {
    this.descartar(this.#clave(nombre));
  }

  descartar(clave: string): void {
    try {
      this.#almacen().removeItem(clave);
    } catch {
      // Bloqueado: tampoco se habrá podido escribir.
    }
  }

  /** Los que dejaron otras páginas, del más nuevo al más viejo. Los que no se entienden no se enseñan ni se borran. */
  ajenos(): Borrador[] {
    try {
      const almacen = this.#almacen();
      const claves = Array.from({ length: almacen.length }, (_, i) => almacen.key(i)).filter((c) => c?.startsWith(PREFIJO)) as string[];
      return claves
        .flatMap((clave) => leer(clave, almacen.getItem(clave)))
        .filter((b) => b.sesion !== this.#sesion)
        .sort((a, b) => b.cuando - a.cuando);
    } catch {
      return [];
    }
  }

  #clave(nombre: string): string {
    return claveBorrador(this.#sesion, nombre);
  }
}

function leer(clave: string, texto: string | null): Borrador[] {
  try {
    return convertirBorrador({ ...(JSON.parse(texto ?? '') as object), clave });
  } catch {
    return [];
  }
}

/** Lo que había guardado, si se entiende. */
export function convertirBorrador(datos: unknown): Borrador[] {
  try {
    const { clave, nombre, texto: nivel, base, cuando } = datos as Record<string, unknown>;
    if (typeof clave !== 'string' || typeof nombre !== 'string' || typeof cuando !== 'number' || (base !== null && typeof base !== 'string')) return [];
    return [{ clave, sesion: clave.slice(PREFIJO.length).split(':')[0]!, nombre, nivel: leerNivel(nivel), base, cuando }];
  } catch {
    return [];
  }
}

/** Cambia un nivel entero por otro, en un solo paso que se puede deshacer. */
export function convertirEn(actual: Nivel, nuevo: Nivel): Comando[] {
  return [
    { tipo: 'borrar', casillas: actual.pistas },
    { tipo: 'tamano', bordes: { E: nuevo.ancho - actual.ancho, S: nuevo.alto - actual.alto } },
    { tipo: 'poner', pistas: nuevo.pistas },
    { tipo: 'inicio', casilla: nuevo.inicio ?? null },
    { tipo: 'datos', desarrollo: nuevo.desarrollo ?? false, nombre: nuevo.nombre ?? null },
  ];
}

/** «hoy a las 16:20», «ayer a las 9:05», «el 28 de diciembre a las 9:05». */
export function cuandoFue(ms: number, ahora: number): string {
  const [fecha, hoy] = [new Date(ms), new Date(ahora)];
  const dia = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const hace = Math.round((dia(hoy) - dia(fecha)) / 86_400_000);
  const anio = fecha.getFullYear() === hoy.getFullYear() ? {} : ({ year: 'numeric' } as const);
  const cuando = hace === 0 ? 'hoy' : hace === 1 ? 'ayer' : `el ${fecha.toLocaleDateString('es', { day: 'numeric', month: 'long', ...anio })}`;
  return `${cuando} a las ${fecha.getHours()}:${String(fecha.getMinutes()).padStart(2, '0')}`;
}

/** El primer nombre libre: `n1`, `n1-2`, `n1-3`… */
export function nombreLibre(nombre: string, ocupado: (nombre: string) => boolean): string {
  let libre = nombre;
  for (let n = 2; ocupado(libre); n++) libre = `${nombre}-${n}`;
  return libre;
}
