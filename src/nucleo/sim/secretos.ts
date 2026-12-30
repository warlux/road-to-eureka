// Pistas marcadas como secreto (plan, 5.11).
import { ITEMS, type ItemId } from '../items.ts';
import type { PistaNivel } from '../nivel.ts';
import type { EstadoSim, Mundo, SoloLectura } from './estado.ts';

/** Con algo que se gana, el secreto es cogerlo. Un obstáculo o un peaje no cuentan: ahí basta con entrar. */
const seGana = (item: ItemId | undefined): boolean => item !== undefined && ['dinero', 'sumarItem'].includes(ITEMS[item].efecto.tipo);

/** El carro ha hecho algo en la pista `i`. Si es justo lo que pide su secreto, queda encontrado para el resto de la partida. */
export function buscarSecreto({ laberinto, estado, eventos }: Mundo, i: number, que: 'entrar' | 'recoger'): void {
  const { secreto, item, x, y } = laberinto.pistas[i]!;
  if (!secreto || estado.secretos.includes(i) || que !== (seGana(item) ? 'recoger' : 'entrar')) return;
  estado.secretos.push(i);
  eventos.push({ tipo: 'secretoEncontrado', pista: i, x, y });
}

/** Para el final del nivel. Durante la partida no se enseña: nada debe decir cuántos hay. */
export function recuentoSecretos(pistas: readonly PistaNivel[], { secretos }: Pick<SoloLectura<EstadoSim>, 'secretos'>): { encontrados: number; total: number } {
  return { encontrados: secretos.length, total: pistas.filter((p) => p.secreto).length };
}
