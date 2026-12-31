// Los niveles del jugador (plan, 5.22): guardarlos, copiarlos, borrarlos y recordar cuáles ha completado. Sin DOM: recibe la base.
// Nada de esto toca la partida.
import { convertirBorrador, type Borrador } from '../editor/borradores.ts';
import type { Respuesta } from '../editor/disco.ts';
import { escribirNivel, leerNivel, sePuedeEmpezar, type Nivel } from '../nucleo/nivel.ts';
import { limpiarNombre, NOMBRE_MAX } from '../nucleo/nombre.ts';
import type { Base, Tramite } from './base.ts';

/** Lo que se ve de un nivel en la lista. */
export interface Ficha {
  readonly id: string;
  readonly nombre: string;
  readonly ancho: number;
  readonly alto: number;
  readonly pistas: number;
  /** Tiene dónde empezar. */
  readonly jugable: boolean;
  /** Se ha llegado a EUREKA en el nivel tal como está. Cambiarlo lo quita; cambiarle el nombre, no. */
  readonly completado: boolean;
  /** Ms desde 1970. */
  readonly cambiado: number;
  /** Cuándo se borró. Hasta que pase `PAPELERA_MS` se puede recuperar. */
  readonly borrado?: number;
}

export interface Lista {
  /** El último que se ha tocado, el primero. */
  readonly niveles: readonly Ficha[];
  readonly borrados: readonly Ficha[];
}

export const SIN_NOMBRE = 'Sin nombre';
export const NOMBRE_NUEVO = 'Mi nivel';
export const PAPELERA_MS = 24 * 60 * 60 * 1000;

/** Los de los niveles propios. Ningún nivel del juego se llama así. */
const PREFIJO = 'p-';
export const nuevoId = (): string => `${PREFIJO}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const esIdPropio = (id: string): boolean => /^p-[a-z0-9]+-[a-z0-9]+$/.test(id);

/** El texto que se guarda: con el id que le toca y sin lo que solo vale para los del juego. */
export function textoPropio({ desarrollo: _, ...nivel }: Nivel, id: string): string {
  return escribirNivel({ ...nivel, id });
}

/** El nombre que tendría una copia, o uno nuevo si ya hay otro: `Lago`, `Lago (2)`, `Lago (3)`… */
export function nombreSiguiente(nombre: string, usados: Iterable<string>): string {
  const hay = new Set(usados);
  if (!hay.has(nombre)) return nombre;
  const raiz = nombre.replace(/ \(\d{1,4}\)$/, '');
  for (let n = 2; ; n++) {
    const cola = ` (${n})`;
    const otro = `${[...raiz].slice(0, NOMBRE_MAX - cola.length).join('').trimEnd()}${cola}`;
    if (!hay.has(otro)) return otro;
  }
}

/**
 * De lo que quedó sin guardar en páginas que ya no están: lo que no tiene nivel en la lista, y los niveles a los que les faltan cambios.
 * Si un nivel se borró después de dejarlo a medias, lo que faltaba se fue con él.
 */
export function sueltos(borradores: readonly Borrador[], { niveles, borrados }: Lista): { readonly nuevos: readonly Borrador[]; readonly conCambios: ReadonlySet<string> } {
  const estan = new Set(niveles.map((f) => f.id));
  const nuevos = new Map<string, Borrador>();
  for (const b of borradores) {
    if (estan.has(b.nombre) || nuevos.has(b.nombre) || borrados.some((f) => f.id === b.nombre && f.borrado! >= b.cuando)) continue;
    nuevos.set(b.nombre, b); // vienen del más nuevo al más viejo
  }
  return { nuevos: [...nuevos.values()], conCambios: new Set(borradores.map((b) => b.nombre).filter((id) => estan.has(id))) };
}

/** Es el mismo recorrido, se llame como se llame. */
const mismoRecorrido = (a: string, b: string): boolean => {
  const sin = (texto: string): string => texto.replace(/^ {2}"nombre": .*\n/m, '');
  return sin(a) === sin(b);
};

const esFaltaDeSitio = (error: unknown): boolean => error instanceof Error && error.name === 'QuotaExceededError';

export const porQueNo = (error: unknown): string =>
  esFaltaDeSitio(error) ? 'no queda sitio en el navegador' : 'este navegador no deja guardar niveles aquí; pasa en algunas ventanas privadas o con los datos del sitio bloqueados';

export class Propios {
  readonly #base: Base;
  readonly #ahora: () => number;
  /** Se llama con el id de cada nivel que cambia aquí, para que lo sepan las demás pestañas. */
  readonly #alCambiar: (id: string) => void;

  constructor(base: Base, alCambiar: (id: string) => void = () => {}, ahora = Date.now) {
    this.#base = base;
    this.#alCambiar = alCambiar;
    this.#ahora = ahora;
  }

  async lista(): Promise<Lista> {
    const fichas = await this.#base.hacer('lee', (t) => t.todo<Ficha>('fichas'));
    const limite = this.#ahora() - PAPELERA_MS;
    return {
      niveles: fichas.filter((f) => f.borrado === undefined).sort((a, b) => b.cambiado - a.cambiado),
      borrados: fichas.filter((f) => f.borrado !== undefined && f.borrado > limite).sort((a, b) => b.borrado! - a.borrado!),
    };
  }

  /** Su texto, o `null` si no está o se ha borrado. */
  leer(id: string): Promise<string | null> {
    return this.#base.hacer('lee', (t) => this.#texto(t, id));
  }

  /** Solo escribe si sigue estando `base`, o si con `null` no existe: lo que se cambió en otra pestaña no se pisa sin preguntar. */
  async guardar(id: string, texto: string, base: string | null): Promise<Respuesta> {
    const nivel = leerNivel(texto);
    try {
      const r = await this.#conSitio(() =>
        this.#base.hacer('escribe', async (t): Promise<Respuesta> => {
          const actual = await this.#texto(t, id);
          if (actual !== base) return { estado: base === null ? 'existe' : 'cambiado', texto: actual };
          const antes = actual === null ? undefined : await t.leer<Ficha>('fichas', id);
          await this.#poner(t, id, nivel, texto, (antes?.completado ?? false) && mismoRecorrido(actual!, texto));
          return { estado: 'guardado', texto };
        }),
      );
      if (r.estado === 'guardado') this.#alCambiar(id);
      return r;
    } catch (error) {
      return { estado: 'rechazado', motivo: porQueNo(error) };
    }
  }

  /** Guarda un nivel de otro sitio como uno nuevo. Devuelve su ficha. */
  async agregar(nivel: Nivel): Promise<Ficha> {
    const id = nuevoId();
    const ficha = await this.#conSitio(() =>
      this.#base.hacer('escribe', async (t) => {
        const usados = (await t.todo<Ficha>('fichas')).filter((f) => f.borrado === undefined).map((f) => f.nombre);
        const con = { ...nivel, nombre: nombreSiguiente(nivel.nombre ?? SIN_NOMBRE, usados) };
        return this.#poner(t, id, con, textoPropio(con, id), false);
      }),
    );
    this.#alCambiar(id);
    return ficha;
  }

  async duplicar(id: string): Promise<Ficha> {
    const texto = await this.leer(id);
    if (texto === null) throw new Error('ese nivel ya no está');
    return this.agregar(leerNivel(texto));
  }

  /** Deja de verse, pero durante un día se puede recuperar. */
  async borrar(id: string): Promise<void> {
    await this.#base.hacer('escribe', async (t) => {
      const ficha = await t.leer<Ficha>('fichas', id);
      if (ficha && ficha.borrado === undefined) await t.poner('fichas', id, { ...ficha, borrado: this.#ahora() } satisfies Ficha);
    });
    this.#alCambiar(id);
  }

  async recuperar(id: string): Promise<void> {
    await this.#base.hacer('escribe', async (t) => {
      const ficha = await t.leer<Ficha>('fichas', id);
      if (!ficha) return;
      const { borrado: _, ...viva } = ficha;
      await t.poner('fichas', id, viva);
    });
    this.#alCambiar(id);
  }

  /** Tira los borrados de hace más de un día, o todos si hace falta sitio. Devuelve cuántos. */
  vaciarPapelera(todos = false): Promise<number> {
    const limite = this.#ahora() - PAPELERA_MS;
    return this.#base.hacer('escribe', async (t) => {
      const viejos = (await t.todo<Ficha>('fichas')).filter((f) => f.borrado !== undefined && (todos || f.borrado <= limite));
      const borradores = viejos.length ? (await t.todo<unknown>('borradores')).flatMap(convertirBorrador) : [];
      for (const { id, borrado } of viejos) {
        await t.quitar('fichas', id);
        await t.quitar('textos', id);
        for (const b of borradores) if (b.nombre === id && b.cuando <= borrado!) await t.quitar('borradores', b.clave);
      }
      return viejos.length;
    });
  }

  /** Se ha llegado a EUREKA con ese recorrido. Si entretanto se ha cambiado en otra pestaña, no cuenta. */
  async completar(id: string, texto: string): Promise<void> {
    const hecho = await this.#base.hacer('escribe', async (t) => {
      const [ficha, actual] = [await t.leer<Ficha>('fichas', id), await this.#texto(t, id)];
      if (!ficha || actual === null || ficha.completado || !mismoRecorrido(actual, texto)) return false;
      await t.poner('fichas', id, { ...ficha, completado: true } satisfies Ficha);
      return true;
    });
    if (hecho) this.#alCambiar(id);
  }

  // ---------- Lo que quedó sin guardar ----------

  /** De todas las páginas. Los que no se entienden no se enseñan ni se borran. */
  async borradores(): Promise<Borrador[]> {
    const datos = await this.#base.hacer('lee', (t) => t.todo<unknown>('borradores'));
    return datos.flatMap(convertirBorrador).sort((a, b) => b.cuando - a.cuando);
  }

  ponerBorrador(clave: string, datos: { readonly clave: string; readonly nombre: string; readonly texto: string; readonly base: string | null; readonly cuando: number }): Promise<void> {
    return this.#conSitio(() => this.#base.hacer('escribe', (t) => t.poner('borradores', clave, datos)));
  }

  quitarBorrador(clave: string): Promise<void> {
    return this.#base.hacer('escribe', (t) => t.quitar('borradores', clave));
  }

  // ---------- Común ----------

  async #texto(t: Tramite, id: string): Promise<string | null> {
    const ficha = await t.leer<Ficha>('fichas', id);
    if (!ficha || ficha.borrado !== undefined) return null;
    return (await t.leer<string>('textos', id)) ?? null;
  }

  async #poner(t: Tramite, id: string, nivel: Nivel, texto: string, completado: boolean): Promise<Ficha> {
    const ficha: Ficha = {
      id, nombre: (nivel.nombre && limpiarNombre(nivel.nombre)) ?? SIN_NOMBRE, ancho: nivel.ancho, alto: nivel.alto, pistas: nivel.pistas.length, jugable: sePuedeEmpezar(nivel), completado,
      cambiado: this.#ahora(),
    };
    await t.poner('textos', id, texto);
    await t.poner('fichas', id, ficha);
    return ficha;
  }

  /** Si no cabe, se tira la papelera y se prueba otra vez. */
  async #conSitio<T>(hacer: () => Promise<T>): Promise<T> {
    try {
      return await hacer();
    } catch (error) {
      if (!esFaltaDeSitio(error) || !(await this.vaciarPapelera(true))) throw error;
      return hacer();
    }
  }
}
