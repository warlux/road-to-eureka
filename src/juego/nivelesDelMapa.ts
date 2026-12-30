// Qué niveles se pueden jugar desde el mapa (plan, 6.4 y T7.6). Sin DOM ni archivos: recibe sus textos.
import { leerNivel, sePuedeEmpezar, type Nivel } from '../nucleo/nivel.ts';
import type { Overworld } from '../nucleo/overworld.ts';

export interface NivelesDelMapa {
  readonly niveles: ReadonlyMap<string, Nivel>;
  /** Por qué no vale cada uno de los que hay y no se pueden jugar. */
  readonly rechazados: ReadonlyMap<string, string>;
}

/** Un nivel que falta o que no se puede jugar no impide abrir el juego: su nodo queda como por venir. */
export function nivelesDelMapa({ nodos }: Overworld, textos: Readonly<Record<string, string>>): NivelesDelMapa {
  const niveles = new Map<string, Nivel>();
  const rechazados = new Map<string, string>();
  for (const { nivel: id, desarrollo } of nodos) {
    if (!id || !Object.hasOwn(textos, id)) continue;
    try {
      const nivel = { ...leerNivel(textos[id]), id }; // la partida lo recuerda por el nombre de su nodo
      if (!sePuedeEmpezar(nivel)) rechazados.set(id, 'no tiene un inicio en el que empezar');
      else if (nivel.desarrollo && !desarrollo) rechazados.set(id, 'está marcado como nivel de desarrollo');
      else niveles.set(id, nivel);
    } catch (error) {
      rechazados.set(id, (error as Error).message);
    }
  }
  return { niveles, rechazados };
}
