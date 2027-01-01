// Qué se ve encima del nivel y cómo se pasa de una cosa a otra (plan, T4.4). Sin DOM ni Phaser.
// En todas menos en `juego`, la simulación está detenida.
import type { Fin } from '../nucleo/sim/estado.ts';
import type { DatosMenu } from './Menu.ts';
import { textoDinero } from './resumenHud.ts';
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

/** Tras la última vida nunca se queda sin salida (corrige L4). `contenido`: quien anima a volver a intentarlo. */
export const menuGameOver = ({ reintentar, volverAlMenu }: { readonly reintentar: () => void; readonly volverAlMenu: () => void }, salida = 'Volver al menú', contenido?: HTMLElement): DatosMenu => ({
  titulo: 'GAME OVER',
  clase: 'game-over',
  ...(contenido && { contenido }),
  opciones: [{ texto: 'Reintentar', icono: 'reiniciar', tono: 'principal', accion: reintentar }, { texto: salida, icono: 'volver', accion: volverAlMenu }],
});

/** Lo que dice el botón que se lleva la última vida. */
export const GAME_OVER = 'GAME OVER';

const quedara = (n: number): string => (n === 1 ? 'Te quedará 1.' : `Te quedarán ${n}.`);

/** Antes de reiniciar o de salir a medias, cuando cuesta una vida (etapa 2, 3.7). `vidas`: las que quedan, sin contar la que se está jugando. */
export function menuAbandonar(que: 'reiniciar' | 'salir', vidas: number, { seguir, dejar }: { readonly seguir: () => void; readonly dejar: () => void }): DatosMenu {
  const reinicia = que === 'reiniciar';
  const despues = vidas - 1;
  return {
    titulo: reinicia ? '¿Reiniciar el nivel?' : '¿Salir al mapa?',
    clase: 'confirmar',
    lineas: vidas
      ? [reinicia ? 'Te cuesta una vida.' : 'Pierdes lo de este intento y una vida.', despues ? quedara(despues) : 'Te quedarás con la última.']
      : ['Es tu última vida.'],
    opciones: [
      { texto: 'Seguir jugando', icono: 'jugar', tecla: 'Esc', vuelve: true, accion: seguir },
      { texto: reinicia ? 'Reiniciar' : 'Salir al mapa', icono: reinicia ? 'reiniciar' : 'mapa', tono: 'peligro', ...(!vidas && { nota: GAME_OVER }), accion: dejar },
    ],
  };
}

/** El GAME OVER de una partida de verdad (etapa 2, 3.7): la grúa, que dice lo que cobra antes de elegirla, o el final. */
export const menuGrua = (cobra: number, { llamar, terminar }: { readonly llamar: () => void; readonly terminar: () => void }, contenido?: HTMLElement): DatosMenu => ({
  titulo: 'GAME OVER',
  clase: 'game-over',
  ...(contenido && { contenido }),
  opciones: [
    { texto: 'Continuar', icono: 'grua', tono: 'principal', ...(cobra && { detalle: `${textoDinero(cobra)} monedas` }), accion: llamar },
    { texto: 'Terminar la partida', icono: 'borrar', accion: terminar },
  ],
});

/** Terminarla la borra: nunca pasa sin querer. */
export const menuTerminar = ({ volver, terminar }: { readonly volver: () => void; readonly terminar: () => void }): DatosMenu => ({
  titulo: '¿Terminar la partida?',
  clase: 'confirmar',
  lineas: ['Se borra entera y no se puede recuperar.'],
  opciones: [{ texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: volver }, { texto: 'Terminar la partida', icono: 'borrar', tono: 'peligro', accion: terminar }],
});

/** En la escuela de manejo, que tiene también el taller (etapa 2, sección 4). */
export const menuEscuela = (nombre: string, { practicar, taller, volver }: { readonly practicar: () => void; readonly taller: () => void; readonly volver: () => void }): DatosMenu => ({
  titulo: nombre,
  clase: 'pausa',
  opciones: [
    { texto: 'Practicar', icono: 'jugar', tono: 'principal', accion: practicar },
    { texto: 'Taller', icono: 'editor', accion: taller },
    { texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: volver },
  ],
});

/** Una tienda o un taller, mientras no se pueda comprar en ellos (T12.1 a T12.4). */
export const menuSitio = (nombre: string, volver: () => void): DatosMenu => ({
  titulo: nombre,
  clase: 'confirmar',
  lineas: ['Todavía no ha abierto.'],
  opciones: [{ texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: volver }],
});

/** En un nivel completado, con permisos de chatarrería (etapa 2, 3.8). `permisos`: los que se tienen. */
export const menuReciclar = (permisos: number, { usar, volver }: { readonly usar: () => void; readonly volver: () => void }): DatosMenu => ({
  titulo: 'Permiso de chatarrería',
  clase: 'confirmar',
  lineas: ['Vuelves a entrar, y todo está como lo dejaste.', permisos === 1 ? 'Es el último.' : quedara(permisos - 1)],
  opciones: [{ texto: 'Ahora no', icono: 'volver', tecla: 'Esc', vuelve: true, accion: volver }, { texto: 'Usarlo', icono: 'chatarra', accion: usar }],
});
