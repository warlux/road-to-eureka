// La base de los niveles propios, en memoria y con las mismas garantías: un trámite detrás de otro, entero o nada.
import type { Base, Caja, Tramite } from '../src/propios/base.ts';

export class BaseEnMemoria implements Base {
  cajas: Record<Caja, Map<string, unknown>> = { fichas: new Map(), textos: new Map(), borradores: new Map() };
  /** Caracteres que caben entre todos los textos. */
  sitio = Infinity;
  bloqueada = false;
  #cola: Promise<unknown> = Promise.resolve();

  hacer<T>(modo: 'lee' | 'escribe', que: (t: Tramite) => Promise<T>): Promise<T> {
    const turno = this.#cola.then(async () => {
      if (this.bloqueada) throw new Error('InvalidStateError');
      const copia = Object.fromEntries(Object.entries(this.cajas).map(([c, m]) => [c, new Map(m)])) as BaseEnMemoria['cajas'];
      const escribe = (): void => {
        if (modo === 'lee') throw new Error('ReadOnlyError');
      };
      const resultado = await que({
        leer: async <V>(c: Caja, k: string) => structuredClone(copia[c].get(k)) as V | undefined,
        todo: async <V>(c: Caja) => structuredClone([...copia[c].values()]) as V[],
        poner: async (c, k, v) => {
          escribe();
          copia[c].set(k, structuredClone(v));
          const ocupa = [...copia.textos.values(), ...[...copia.borradores.values()].map((b) => (b as { texto: string }).texto)].reduce((n: number, t) => n + (t as string).length, 0);
          if (ocupa > this.sitio) throw new DOMException('lleno', 'QuotaExceededError');
        },
        quitar: async (c, k) => {
          escribe();
          copia[c].delete(k);
        },
      });
      this.cajas = copia;
      return resultado;
    });
    this.#cola = turno.catch(() => {});
    return turno;
  }
}
