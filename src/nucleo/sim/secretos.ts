// Las dos clases de secreto (plan, 5.11): el de una pista se encuentra al entrar en ella; el de un item, al recogerlo.
import type { PistaNivel } from '../nivel.ts';
import type { EstadoSim, Mundo, SoloLectura } from './estado.ts';

/** El carro acaba de entrar en la pista `i`, o de recoger su item. Lo que se encuentra lo está para el resto de la partida. */
export function buscarSecreto({ laberinto, estado, eventos }: Mundo, i: number, de: 'pista' | 'item'): void {
  const { secreto, itemSecreto, x, y } = laberinto.pistas[i]!;
  const encontrados = de === 'pista' ? estado.secretos : estado.itemsSecretos;
  if (!(de === 'pista' ? secreto : itemSecreto) || encontrados.includes(i)) return;
  encontrados.push(i);
  eventos.push({ tipo: 'secretoEncontrado', de, pista: i, x, y });
}

/** Cuántos secretos tiene un nivel. Una casilla puede tener dos. */
export const contarSecretos = (pistas: readonly PistaNivel[]): number => pistas.reduce((n, p) => n + (p.secreto ? 1 : 0) + (p.itemSecreto ? 1 : 0), 0);

/** Para el final del nivel. Durante la partida no se enseña: nada debe decir cuántos hay. */
export function recuentoSecretos(pistas: readonly PistaNivel[], { secretos, itemsSecretos }: Pick<SoloLectura<EstadoSim>, 'secretos' | 'itemsSecretos'>): { encontrados: number; total: number } {
  return { encontrados: secretos.length + itemsSecretos.length, total: contarSecretos(pistas) };
}
