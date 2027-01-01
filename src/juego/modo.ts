// Modo de desarrollo y direcciones entre el juego y el editor (plan, 5.22). `?dev` enseña los niveles del juego; sin él, solo los propios.
import type { Partida } from '../nucleo/partida.ts';
import type { Jugador } from '../nucleo/sim/estado.ts';

const RECUERDO = 'modo-dev';
/** Cómo se abrió el juego en esta pestaña: cada modo tiene su partida. */
const JUEGO = 'juego-en-dev';

export const PIDE_DEV = new URLSearchParams(location.search).has('dev');

/** La etapa 2 no se enseña hasta que esté entera (plan de la etapa 2, T13.2). */
export const ETAPA_2 = PIDE_DEV || import.meta.env.DEV;
/** Mientras, a quien juega le cabe todo lo que encuentre y conserva las llaves de la `partida` con la que entra, como siempre. */
export const segunEtapa = (jugador: Jugador, partida?: Partida): Jugador =>
  ETAPA_2 ? jugador : { ...jugador, vehiculo: { ...jugador.vehiculo, maletero: Infinity }, bolsa: { ...jugador.bolsa, llaveN: partida?.bolsa.llaveN ?? jugador.bolsa.llaveN } };

/** Vale para esta pestaña. El juego sin `?dev` lo olvida; el editor sin él, no: así se puede volver de un modo a otro. */
export function recordarModo(dev: boolean): void {
  try {
    if (dev) sessionStorage.setItem(RECUERDO, 'si');
    else sessionStorage.removeItem(RECUERDO);
  } catch {
    // Bloqueado: habrá que volver a escribir `?dev`.
  }
}

/** Lo apunta el juego al abrirse. */
export function recordarJuego(dev: boolean): void {
  recordarModo(dev);
  try {
    sessionStorage.setItem(JUEGO, dev ? 'si' : 'no');
  } catch {
    // Bloqueado: se vuelve al que diga la página.
  }
}

/** En esta pestaña se ha entrado con `?dev`. */
export function vieneDeDev(): boolean {
  try {
    return PIDE_DEV || sessionStorage.getItem(RECUERDO) !== null;
  } catch {
    return PIDE_DEV;
  }
}

/** Por qué se abre Mis niveles sin haberlo pedido. */
export type Nota = 'no-esta';

export const PARAMETRO_MIS_NIVELES = 'mis-niveles';
export const PARAMETRO_NOTA = 'nota';

/** Juego, en la lista de niveles propios. `id`: el que sale elegido. */
export const direccionMisNiveles = (id = '', nota?: Nota): string => `index.html?${vieneDeDev() ? 'dev&' : ''}${PARAMETRO_MIS_NIVELES}=${encodeURIComponent(id)}${nota ? `&${PARAMETRO_NOTA}=${nota}` : ''}`;
/** Editor de los niveles propios. Sin `id`, uno nuevo. */
export const direccionEditor = (id?: string): string => `editor.html${id === undefined ? '' : `?nivel=${encodeURIComponent(id)}`}`;
/** Lo mismo, con el tutorial. */
export const PARAMETRO_TUTORIAL = 'tutorial';
export const DIRECCION_TUTORIAL = `editor.html?${PARAMETRO_TUTORIAL}`;
export const DIRECCION_EDITOR_DEV = 'editor.html?dev';
/** Al juego como se dejó: ir al editor desde la portada normal no cambia de partida al volver. */
export function direccionJuego(): string {
  let dev = vieneDeDev();
  try {
    dev = (sessionStorage.getItem(JUEGO) ?? (dev ? 'si' : 'no')) === 'si';
  } catch {
    // Bloqueado.
  }
  return `index.html${dev ? '?dev' : ''}`;
}
