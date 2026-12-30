// Items: uso de la bolsa, sierra y efecto de lo que hay en el centro de la pista (plan, 6.2).
// Recogerlos llega en T4.1.
import { pasos, SIERRA_CAJA, SIERRA_DESPLAZAMIENTO, SIERRA_MS, ZONA_CENTRAL } from '../constantes.ts';
import { contiene, intersecta, type Caja } from '../geometria.ts';
import { SELECTOR, type ItemContable } from '../items.ts';
import { esHueco, VECINO } from '../pistas.ts';
import { terminar, type EstadoSim, type Mundo, type SoloLectura } from './estado.ts';
import { caerDelTablero, enMundo, enTablero, tunelCerrado } from './laberinto.ts';
import { saltar } from './vuelo.ts';

/** Qué hace cada item al usarlo. Devuelve `true` si se gasta una unidad. */
const USOS: Partial<Record<ItemContable, (mundo: Mundo) => boolean>> = {
  salto: saltar,
  sierra: encenderSierra,
  llaveN: abrirTunel,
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

/** Solo abre con el carro entero en el centro de una boca cerrada. */
function abrirTunel({ laberinto, estado, eventos }: Mundo): boolean {
  const { actual } = estado;
  const tunel = laberinto.tuneles[actual];
  if (tunel === undefined || !tunelCerrado(laberinto, estado, actual)) return false;
  if (!contiene(enMundo(laberinto.pistas[actual]!, ZONA_CENTRAL), estado.carro)) return false;
  estado.tunelesAbiertos.push(tunel);
  eventos.push({ tipo: 'tunelAbierto', pista: tunel });
  return true;
}

export const sierraActiva = (estado: SoloLectura<EstadoSim>): boolean => estado.paso < estado.sierraHasta;

function encenderSierra({ estado }: Mundo): boolean {
  if (sierraActiva(estado)) return false;
  estado.sierraHasta = estado.paso + pasos(SIERRA_MS);
  return true;
}

/** Donde corta la sierra: justo delante del carro. */
export function cajaSierra({ carro }: SoloLectura<EstadoSim>): Caja {
  const [dx, dy] = VECINO[carro.mira];
  return { x: carro.x + dx * SIERRA_DESPLAZAMIENTO, y: carro.y + dy * SIERRA_DESPLAZAMIENTO, ...SIERRA_CAJA };
}

/** Único punto donde la sierra actúa (4.4). De momento solo rompe puentes: los obstáculos llegan en T4.2. */
export function golpearFrente(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  const { actual } = estado;
  if (!sierraActiva(estado) || !enTablero(mundo) || estado.puentesRotos.includes(actual)) return;
  if (!contiene(enMundo(laberinto.pistas[actual]!, ZONA_CENTRAL), cajaSierra(estado))) return;
  estado.puentesRotos.push(actual);
  estado.sierraHasta = 0;
  eventos.push({ tipo: 'puenteRoto', pista: actual });
  caerDelTablero(mundo);
}

/** El abismo, el agua y la meta actúan al tocar el centro de su pista. */
export function tocarCentro(mundo: Mundo): void {
  const { laberinto, estado } = mundo;
  const p = laberinto.pistas[estado.actual]!;
  if (!intersecta(enMundo(p, ZONA_CENTRAL), estado.carro)) return;
  if (esHueco(p)) terminar(mundo, 'muerte');
  if (p.item === 'pasarNivel') terminar(mundo, 'nivelCompleto');
}
