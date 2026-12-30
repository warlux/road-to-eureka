// Efecto de lo que hay en el centro de la pista (plan, 6.2). Recoger items llega en T4.1.
import { ZONA_CENTRAL } from '../constantes.ts';
import { intersecta } from '../geometria.ts';
import { terminar, type Mundo } from './estado.ts';
import { enMundo } from './laberinto.ts';

export function tocarCentro(mundo: Mundo): void {
  const { laberinto, estado } = mundo;
  const p = laberinto.pistas[estado.actual]!;
  if (!intersecta(enMundo(p, ZONA_CENTRAL), estado.carro)) return;
  if (p.item === 'pasarNivel') terminar(mundo, 'nivelCompleto');
}
