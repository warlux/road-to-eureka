// Compuertas (plan, 5.14): salidas de una arena que solo se cierran mientras dura el modo jefe.
import { intersecta, type Caja } from '../geometria.ts';
import { COMPUERTA, type Lado } from '../pistas.ts';
import type { Mundo } from './estado.ts';
import { compuertaCerrada, compuertaVencida, enMundo } from './laberinto.ts';
import { enSuArena } from './jefe.ts';
import { muerto } from './danio.ts';

/**
 * Las de la arena se cierran con el modo jefe, cada una cuando el carro no la está cruzando, y se abren todas en cuanto
 * termina: por derrotar al último jefe o por suspenderse. En vuelo no se cierra ninguna.
 */
export function moverCompuertas(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  if (muerto(estado)) return;
  const enModo = estado.jefes.some((j) => j.modo !== 'dormido' && enSuArena(laberinto, estado, j));
  // También se abren las de otra arena de la que se acaba de pasar directamente a esta.
  const siguen = enModo ? estado.compuertas.filter(({ pista }) => laberinto.pistas[pista]!.bloque === estado.bloqueActivo) : [];
  if (siguen.length < estado.compuertas.length) {
    estado.compuertas = siguen;
    eventos.push({ tipo: 'compuertasAbiertas' });
  }
  // La puerta que se cerró al entrar por una de ellas se abre a la vez: se puede volver por donde se vino.
  const { puerta } = estado;
  if (puerta && estado.fase === 'activo' && compuertaVencida(laberinto, estado, puerta.pista, puerta.lado)) estado.puerta = null;
  if (!enModo || estado.vuelo) return;
  for (const { pista, lado } of laberinto.compuertas) {
    const p = laberinto.pistas[pista]!;
    if (p.bloque !== estado.bloqueActivo || compuertaCerrada(estado, pista, lado) || intersecta(enMundo(p, COMPUERTA[lado]), estado.carro)) continue;
    estado.compuertas.push({ pista, lado });
    eventos.push({ tipo: 'compuertaCerrada', pista, lado });
  }
}

/** Un vuelo que barre `zona` chocaría con alguna cerrada: ni volando se cruzan. */
export function tapaElVuelo({ laberinto, estado }: Mundo, zona: Caja): boolean {
  return estado.compuertas.some(({ pista, lado }: { pista: number; lado: Lado }) => intersecta(enMundo(laberinto.pistas[pista]!, COMPUERTA[lado]), zona));
}
