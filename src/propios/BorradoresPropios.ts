// Lo que queda sin guardar de los niveles propios. Va con ellos y no en `localStorage`: ahí un nivel grande dejaría sin sitio a la partida.
import { claveBorrador, type Borrador, type LugarBorradores } from '../editor/borradores.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { textoPropio, type Propios } from './Propios.ts';

export class BorradoresPropios implements LugarBorradores {
  readonly #propios: Propios;
  readonly #sesion: string;

  constructor(propios: Propios, sesion: string) {
    this.#propios = propios;
    this.#sesion = sesion;
  }

  async poner(id: string, nivel: Nivel, base: string | null, cuando: number): Promise<boolean> {
    const clave = claveBorrador(this.#sesion, id);
    return this.#propios.ponerBorrador(clave, { clave, nombre: id, texto: textoPropio(nivel, id), base, cuando }).then(() => true, () => false);
  }

  quitar(id: string): Promise<void> {
    return this.descartar(claveBorrador(this.#sesion, id));
  }

  descartar(clave: string): Promise<void> {
    return this.#propios.quitarBorrador(clave).catch(() => {}); // bloqueado: tampoco se habrá podido escribir
  }

  async ajenos(): Promise<Borrador[]> {
    return (await this.#propios.borradores().catch(() => [])).filter((b) => b.sesion !== this.#sesion);
  }
}
