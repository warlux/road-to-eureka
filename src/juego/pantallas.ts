// Qué se ve encima del nivel y cómo se pasa de una cosa a otra (plan, T4.4). Sin DOM ni Phaser.
// En todas menos en `juego`, la simulación está detenida.
import type { Fin } from '../nucleo/sim/estado.ts';
import type { Orden } from './teclas.ts';

export type Pantalla = 'juego' | 'pausa' | 'mapa' | Fin;

/** `sinFoco`: la ventana ha dejado de recibir las teclas. */
export type Aviso = Orden | 'sinFoco';

/** De `gameOver` y `nivelCompleto` solo se sale con sus botones. */
const CAMBIOS: Readonly<Record<Pantalla, Partial<Record<Aviso, Pantalla>>>> = {
  juego: { pausa: 'pausa', sinFoco: 'pausa', mapa: 'mapa' },
  pausa: { pausa: 'juego' },
  mapa: { mapa: 'juego', pausa: 'juego' },
  gameOver: {},
  nivelCompleto: {},
};

export const siguientePantalla = (actual: Pantalla, aviso: Aviso): Pantalla => CAMBIOS[actual][aviso] ?? actual;

/** Ajusta la pantalla al estado de la partida: la abre al terminar y la cierra si ha empezado otra. */
export function pantallaSegun(actual: Pantalla, fin: Fin | null): Pantalla {
  if (fin) return fin;
  return actual === 'gameOver' || actual === 'nivelCompleto' ? 'juego' : actual;
}
