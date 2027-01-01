// Coche para probar la etapa 2 mientras no haya tiendas (plan de la etapa 2, T10.1). Se pide en la dirección, con `?dev` o con
// `npm run dev`: `?dev&coraza=3&resiste=fuego`. Se quita cuando los coches se puedan comprar.
import type { Jugador } from '../nucleo/sim/estado.ts';
import { RESISTENCIAS } from '../nucleo/vehiculos.ts';

/** La que más podrá llevar un coche, con sus mejoras. */
const CORAZA_TOPE = 6;

/** `null` si la dirección no pide ninguno. `resiste` admite varias, separadas por comas. */
export function cocheDePrueba(direccion: string): ((jugador: Jugador) => Jugador) | null {
  const parametros = new URLSearchParams(direccion);
  const pedida = Number.parseInt(parametros.get('coraza') ?? '', 10);
  const corazaMax = pedida > 0 ? Math.min(CORAZA_TOPE, pedida) : 0;
  const resiste = (parametros.get('resiste') ?? '').split(',');
  const resistencias = RESISTENCIAS.filter((r) => resiste.includes(r));
  if (!corazaMax && !resistencias.length) return null;
  return (jugador) => ({ ...jugador, coraza: corazaMax, vehiculo: { ...jugador.vehiculo, corazaMax, resistencias } });
}
