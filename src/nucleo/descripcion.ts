// Texto que describe una casilla, igual en el juego y en el editor (plan, 9.1).
import type { ItemId } from './items.ts';
import type { Casilla, PistaNivel } from './nivel.ts';

/** `(columna, fila)`, empezando en 0. */
export const textoCasilla = ({ x, y }: Casilla): string => `(${x}, ${y})`;

function pieza({ tipo, brazos, flechas, rampa, tablero }: PistaNivel): string {
  if (rampa) return `rampa ${rampa}`;
  if (tablero) return `puente ${tablero}`;
  if (tipo === 'tunel') return 'túnel';
  if (tipo !== 'pista') return tipo;
  return `pista ${brazos.join('')}${flechas.length ? ` con flecha ${flechas.join('')}` : ''}`;
}

/** Por ejemplo, `(6, 19) · bloque 25 · rampa N`. Añade el item si lo hay, con el nombre que se le dé. */
export function describirPista(p: PistaNivel, nombrar: (item: ItemId) => string = (item) => item): string {
  return [textoCasilla(p), `bloque ${p.bloque}`, pieza(p), ...(p.compuertas ? [`compuerta ${p.compuertas.join('')}`] : []), ...(p.item ? [nombrar(p.item)] : [])].join(' · ');
}
