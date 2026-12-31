// Modo de desarrollo y direcciones entre el juego y el editor (plan, 5.22). `?dev` enseña los niveles del juego; sin él, solo los propios.
const RECUERDO = 'modo-dev';

export const PIDE_DEV = new URLSearchParams(location.search).has('dev');

/** Vale para esta pestaña. El juego sin `?dev` lo olvida; el editor sin él, no: así se puede volver de un modo a otro. */
export function recordarModo(dev: boolean): void {
  try {
    if (dev) sessionStorage.setItem(RECUERDO, 'si');
    else sessionStorage.removeItem(RECUERDO);
  } catch {
    // Bloqueado: habrá que volver a escribir `?dev`.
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
export const direccionJuego = (): string => `index.html${vieneDeDev() ? '?dev' : ''}`;
