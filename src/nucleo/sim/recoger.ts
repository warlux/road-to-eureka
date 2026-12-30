// Items: uso de la bolsa y efecto de lo que hay en el centro de la pista (plan, 6.2).
// Recogerlos llega en T4.1.
import { ZONA_CENTRAL } from '../constantes.ts';
import { intersecta } from '../geometria.ts';
import { SELECTOR, type ItemContable } from '../items.ts';
import { esHueco } from '../pistas.ts';
import { terminar, type Mundo } from './estado.ts';
import { enMundo } from './laberinto.ts';
import { saltar } from './vuelo.ts';

/** Qué hace cada item al usarlo. Devuelve `true` si se gasta una unidad. */
const USOS: Partial<Record<ItemContable, (mundo: Mundo) => boolean>> = {
  salto: saltar,
};

export function siguienteItem({ estado }: Mundo): void {
  estado.seleccionado = SELECTOR[(SELECTOR.indexOf(estado.seleccionado) + 1) % SELECTOR.length]!;
}

export function usarItem(mundo: Mundo): void {
  const { estado, eventos } = mundo;
  const { bolsa } = estado.jugador;
  const item = estado.seleccionado;
  if (bolsa[item] <= 0 || !USOS[item]?.(mundo)) return;
  bolsa[item]--;
  eventos.push({ tipo: 'itemUsado', item });
}

/** El abismo, el agua y la meta actúan al tocar el centro de su pista. */
export function tocarCentro(mundo: Mundo): void {
  const { laberinto, estado } = mundo;
  const p = laberinto.pistas[estado.actual]!;
  if (!intersecta(enMundo(p, ZONA_CENTRAL), estado.carro)) return;
  if (esHueco(p)) terminar(mundo, 'muerte');
  if (p.item === 'pasarNivel') terminar(mundo, 'nivelCompleto');
}
