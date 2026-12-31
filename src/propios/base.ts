// Dónde se guardan los niveles propios (plan, 5.22): IndexedDB. Tiene su propio sitio, mucho mayor que el de `localStorage`, así que
// por muchos niveles que haya siempre cabe la partida. La lógica está en `Propios.ts`, que no sabe de navegadores.

/** `fichas`: lo que se ve en la lista. `textos`: el nivel entero, aparte para no leerlos todos. `borradores`: lo que quedó sin guardar. */
export type Caja = 'fichas' | 'textos' | 'borradores';
const CAJAS: readonly Caja[] = ['fichas', 'textos', 'borradores'];

export interface Tramite {
  leer<T>(caja: Caja, clave: string): Promise<T | undefined>;
  todo<T>(caja: Caja): Promise<T[]>;
  poner(caja: Caja, clave: string, valor: unknown): Promise<void>;
  quitar(caja: Caja, clave: string): Promise<void>;
}

/** Todo lo que se hace en un trámite ocurre a la vez, o no ocurre: ni un corte ni otra pestaña lo dejan a medias. */
export interface Base {
  hacer<T>(modo: 'lee' | 'escribe', que: (t: Tramite) => Promise<T>): Promise<T>;
}

const NOMBRE = 'road-to-eureka';
const VERSION = 1;

const esperar = <T>(peticion: IDBRequest<T>): Promise<T> =>
  new Promise((si, no) => {
    peticion.onsuccess = () => si(peticion.result);
    peticion.onerror = () => no(peticion.error ?? new Error('ha fallado una petición'));
  });

export class BaseDelNavegador implements Base {
  #abierta: Promise<IDBDatabase> | null = null;

  /** Se abre una vez. Si falla o se cierra, el siguiente uso lo vuelve a intentar. */
  #abrir(): Promise<IDBDatabase> {
    return (this.#abierta ??= new Promise<IDBDatabase>((si, no) => {
      const peticion = indexedDB.open(NOMBRE, VERSION); // bloqueado, puede lanzar aquí mismo
      peticion.onupgradeneeded = () => {
        for (const caja of CAJAS) if (!peticion.result.objectStoreNames.contains(caja)) peticion.result.createObjectStore(caja);
      };
      peticion.onsuccess = () => {
        const base = peticion.result;
        base.onclose = () => (this.#abierta = null);
        base.onversionchange = () => {
          base.close(); // otra pestaña trae una versión más nueva del juego: no se le estorba
          this.#abierta = null;
        };
        si(base);
      };
      peticion.onerror = () => no(peticion.error ?? new Error('no se puede abrir'));
    }).catch((error: unknown) => {
      this.#abierta = null;
      throw error;
    }));
  }

  async hacer<T>(modo: 'lee' | 'escribe', que: (t: Tramite) => Promise<T>): Promise<T> {
    const base = await this.#abrir();
    const tramite = base.transaction([...CAJAS], modo === 'lee' ? 'readonly' : 'readwrite');
    const acabado = new Promise<void>((si, no) => {
      tramite.oncomplete = () => si();
      tramite.onabort = () => no(tramite.error ?? new Error('no se ha podido terminar'));
    });
    acabado.catch(() => {}); // si `que` falla antes, ese es el fallo que cuenta
    const caja = (c: Caja): IDBObjectStore => tramite.objectStore(c);
    let resultado: T;
    try {
      resultado = await que({
        leer: (c, clave) => esperar(caja(c).get(clave)),
        todo: (c) => esperar(caja(c).getAll()),
        poner: async (c, clave, valor) => void (await esperar(caja(c).put(valor, clave))),
        quitar: async (c, clave) => void (await esperar(caja(c).delete(clave))),
      });
    } catch (error) {
      try {
        tramite.abort();
      } catch {
        // Ya lo estaba.
      }
      throw error;
    }
    await acabado;
    return resultado;
  }
}
