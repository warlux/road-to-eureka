// Daño, muerte y reaparición (plan, 4.4 y 6.3).
import { LLANTAS_INICIALES, MUERTE_MS, pasos } from '../constantes.ts';
import type { ItemId } from '../items.ts';
import { terminar, type EstadoSim, type Mundo, type SoloLectura } from './estado.ts';
import { activarBloque, posicionInicial } from './laberinto.ts';

/** `true` desde que muere hasta que reaparece, y también en GAME OVER. */
export const muerto = (estado: SoloLectura<EstadoSim>): boolean => estado.reapareceEn !== null;

/** Única vía para dañar al jugador. El escudo encendido absorbe el golpe entero, sea de las unidades que sea. */
export function recibirDanio(mundo: Mundo, unidades: number, origen: ItemId): void {
  const { estado, eventos } = mundo;
  const { jugador } = estado;
  if (estado.fin || estado.vuelo || muerto(estado)) return;
  if (estado.escudoActivo) {
    estado.escudoActivo = false;
    jugador.bolsa.escudo--;
    eventos.push({ tipo: 'escudoGastado', origen });
    return;
  }
  jugador.energia = Math.max(0, jugador.energia - unidades);
  eventos.push({ tipo: 'golpe', origen, unidades });
  if (jugador.energia === 0) morir(mundo);
}

/** Muere sin que el escudo ni la energía cuenten. Tras una pausa reaparece, o termina la partida. */
export function morir({ estado, eventos }: Mundo): void {
  if (estado.fin || muerto(estado)) return;
  estado.reapareceEn = estado.paso + pasos(MUERTE_MS);
  estado.sierraHasta = 0;
  estado.aturdidoHasta = 0;
  eventos.push({ tipo: 'muerte' });
}

/** Muere en el abismo o el agua de la pista `i`, que desde entonces se ve aunque su bloque siga oculto. */
export function caerEnHueco(mundo: Mundo, i: number): void {
  const { huecosVistos } = mundo.estado;
  if (!huecosVistos.includes(i)) huecosVistos.push(i);
  morir(mundo);
}

/** Pausa tras la muerte y lo que viene después. Devuelve `false` si el jugador está vivo. */
export function avanzarMuerte(mundo: Mundo): boolean {
  const { estado } = mundo;
  if (estado.reapareceEn === null) return false;
  if (estado.paso < estado.reapareceEn) return true;
  if (estado.jugador.vidas > 0) reaparecer(mundo);
  else terminar(mundo, 'gameOver');
  return true;
}

/** Vuelve al inicio con una vida menos. Lo recogido, abierto, roto y descubierto queda como estaba. */
function reaparecer(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  const { jugador, carro } = estado;
  jugador.vidas--;
  jugador.energia = jugador.vehiculo.energiaMax;
  jugador.bolsa.llanta = LLANTAS_INICIALES;
  estado.ganado.llanta = 0; // las que ganó ya las perdió al morir
  estado.reapareceEn = null;
  const { x, y } = posicionInicial(laberinto);
  Object.assign(carro, { x, y, previa: { x, y }, mira: 'N' });
  estado.actual = laberinto.inicio;
  estado.ejePuente = null;
  estado.puerta = null;
  estado.fase = 'activo';
  activarBloque(mundo, laberinto.pistas[laberinto.inicio]!.bloque);
  eventos.push({ tipo: 'reaparicion' });
}
