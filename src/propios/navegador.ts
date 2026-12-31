// Los niveles propios de este navegador, para el juego y para el editor.
import { BaseDelNavegador } from './base.ts';
import { Propios } from './Propios.ts';

const CANAL = 'mis-niveles';
const canal = 'BroadcastChannel' in window ? new BroadcastChannel(CANAL) : null;

export const propios = new Propios(new BaseDelNavegador(), (id) => canal?.postMessage(id));

/** Avisa cuando otra pestaña guarda, borra o completa un nivel. */
export function alCambiarFuera(oyente: (id: string) => void): void {
  canal?.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (typeof data === 'string') oyente(data);
  });
}
