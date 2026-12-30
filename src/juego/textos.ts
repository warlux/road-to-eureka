// Textos que dependen de la partida. Sin DOM.
import { SELECTOR } from '../nucleo/items.ts';
import type { Overworld } from '../nucleo/overworld.ts';
import type { Partida } from '../nucleo/partida.ts';
import { textoDinero } from './resumenHud.ts';

/** «Secretos: 1 de 2». Sin completar el nivel no se dice cuántos hay (5.11). */
export function textoSecretos({ encontrados, total }: { readonly encontrados: number; readonly total: number | null }): string {
  if (total === null) return encontrados ? `Secretos: ${encontrados} de ?` : '';
  return total ? `Secretos: ${encontrados} de ${total}` : '';
}

const cuantos = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`;

/** Lo que hay en una partida, para decir qué se pierde al borrarla. */
export function resumenPartida({ completados, secretos, dinero, bolsa, vidas }: Partida, { nodos }: Overworld): string {
  const hechos = nodos.filter((n) => n.nivel && completados.includes(n.nivel)).length; // solo de los que se ven en el mapa
  const items = SELECTOR.reduce((n, item) => n + bolsa[item], 0) + bolsa.llaveFantasma;
  const hallados = Object.values(secretos).reduce((n, s) => n + s.length, 0);
  return [
    cuantos(hechos, 'nivel completado', 'niveles completados'),
    ...(hallados ? [cuantos(hallados, 'secreto', 'secretos')] : []),
    ...(dinero ? [`${textoDinero(dinero)} de dinero`] : []),
    ...(items ? [cuantos(items, 'item', 'items')] : []),
    vidas ? cuantos(vidas, 'vida', 'vidas') : 'última vida',
  ].join(' · ');
}
