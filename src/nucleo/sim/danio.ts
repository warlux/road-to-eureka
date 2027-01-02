// Daño, muerte y reaparición (plan, 4.4 y 6.3; plan de la etapa 2, 3.1).
import { ATURDIDO_DISPARO_MS, ATURDIDO_JEFE_MS, ESCUDO_ESPERA_MS, INVENCIBLE_MS, MUERTE_MS, MUERTE_SALTABLE_MS, pasos } from '../constantes.ts';
import { terminar, type Entrada, type EstadoSim, type Jugador, type Mundo, type Origen, type SoloLectura } from './estado.ts';
import { activarBloque, posicionInicial } from './laberinto.ts';
import type { TipoDanio } from '../vehiculos.ts';

/** De qué es el golpe de cada cosa. Lo que no está no quita energía. */
export const TIPO_DE_DANIO: Readonly<Partial<Record<Origen, TipoDanio>>> = {
  muro: 'choque', muroGrande: 'choque', jefe: 'choque', bomba: 'explosion', tnt: 'explosion', mortero: 'explosion', bolaFuego: 'fuego', laser: 'laser',
};

/** `true` desde que muere hasta que reaparece, y también en GAME OVER. */
export const muerto = (estado: Pick<SoloLectura<EstadoSim>, 'reapareceEn'>): boolean => estado.reapareceEn !== null;

/** Pasos desde que murió. `null` si está vivo. */
export const pasosMuerto = ({ paso, reapareceEn }: SoloLectura<EstadoSim>): number | null =>
  reapareceEn === null ? null : paso - (reapareceEn - pasos(MUERTE_MS));

/** Un jefe, al tocarlo, o uno de sus disparos. La TNT es del jugador. */
export const esDeJefe = (origen: Origen): boolean => ['jefe', 'laser', 'bolaFuego', 'mortero'].includes(origen);

/** Los jefes acaban de golpearlo: de momento no pueden volver a hacerlo. No protege de nada más. */
export const invencible = ({ paso, invencibleHasta }: Pick<SoloLectura<EstadoSim>, 'paso' | 'invencibleHasta'>): boolean => paso < invencibleHasta;

/**
 * Única vía para dañar al jugador. Por este orden: el escudo encendido absorbe el golpe entero, sea de las unidades que sea; la
 * resistencia le quita una; de lo que queda se encarga la coraza y, si no le alcanza, la energía. Devuelve si el carro lo ha sentido:
 * ni el escudo ni un golpe resistido entero lo sacuden.
 */
export function recibirDanio(mundo: Mundo, unidades: number, origen: Origen): boolean {
  const { estado, eventos } = mundo;
  const { jugador } = estado;
  if (estado.fin || estado.vuelo || muerto(estado)) return false;
  if (esDeJefe(origen) && invencible(estado)) return false;
  const tipo = TIPO_DE_DANIO[origen];
  const llegan = unidades - (jugador.vehiculo.resistencias.some((r) => r === tipo) ? 1 : 0);
  if (!estado.escudoActivo && llegan <= 0) {
    eventos.push({ tipo: 'resistido', origen });
    return false;
  }
  if (esDeJefe(origen)) {
    const aturdimiento = pasos(origen === 'jefe' ? ATURDIDO_JEFE_MS : ATURDIDO_DISPARO_MS);
    estado.invencibleHasta = estado.paso + 1 + aturdimiento + pasos(INVENCIBLE_MS);
  }
  if (estado.escudoActivo) {
    perderEscudo(mundo);
    eventos.push({ tipo: 'escudoGastado', origen });
    return false;
  }
  const coraza = Math.min(jugador.coraza, llegan);
  jugador.coraza -= coraza;
  jugador.energia = Math.max(0, jugador.energia - (llegan - coraza));
  eventos.push({ tipo: 'golpe', origen, unidades: llegan, ...(coraza && { coraza }) });
  if (jugador.energia === 0) morir(mundo);
  return true;
}

/** Gastado por un golpe o vencido, da igual: se apaga y hay que esperar para encender otro. */
function perderEscudo({ estado }: Mundo): void {
  estado.escudoActivo = false;
  estado.escudoListoEn = estado.paso + pasos(ESCUDO_ESPERA_MS);
}

/** Se le ha acabado el tiempo. Corre siempre, también en el aire o muerto. */
export function vencerEscudo(mundo: Mundo): void {
  const { estado, eventos } = mundo;
  if (!estado.escudoActivo || estado.paso < estado.escudoHasta) return;
  perderEscudo(mundo);
  eventos.push({ tipo: 'escudo', encendido: false });
}

/** Muere sin que el escudo, la coraza ni la energía cuenten. Tras una pausa reaparece, o termina la partida. */
export function morir({ estado, eventos }: Mundo): void {
  if (estado.fin || muerto(estado)) return;
  estado.reapareceEn = estado.paso + pasos(MUERTE_MS);
  estado.sierraHasta = 0;
  estado.aturdidoHasta = 0;
  estado.invencibleHasta = 0;
  estado.rebote = null;
  eventos.push({ tipo: 'muerte' });
}

/** Muere en el abismo o el agua de la pista `i`, que desde entonces se ve aunque su bloque siga oculto. */
export function caerEnHueco(mundo: Mundo, i: number): void {
  const { huecosVistos } = mundo.estado;
  if (!huecosVistos.includes(i)) huecosVistos.push(i);
  morir(mundo);
}

/** Pausa tras la muerte y lo que viene después. Pasado un segundo, usar item la termina. Devuelve `false` si el jugador está vivo. */
export function avanzarMuerte(mundo: Mundo, { usarItem }: Entrada): boolean {
  const { estado } = mundo;
  const lleva = pasosMuerto(estado);
  if (lleva === null) return false;
  if (lleva < pasos(usarItem ? MUERTE_SALTABLE_MS : MUERTE_MS)) return true;
  if (estado.jugador.vidas > 0) reaparecer(mundo);
  else terminar(mundo, 'gameOver');
  return true;
}

/** Cuántas le faltan al carro de las que tiene que llevar. */
export const llantasQueFaltan = ({ vehiculo, bolsa }: SoloLectura<Jugador>): number => Math.max(0, vehiculo.llantas - bolsa.llanta);

/** Vuelve al inicio con una vida menos. La coraza no se repone. Lo recogido, abierto, roto y descubierto queda como estaba. */
function reaparecer(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  const { jugador, carro } = estado;
  jugador.vidas--;
  jugador.energia = jugador.vehiculo.energiaMax;
  jugador.bolsa.llanta = jugador.vehiculo.llantas;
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
