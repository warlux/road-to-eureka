// Qué se ve de cada pista según el estado de la partida (plan, 5.3 y 5.4). Sin Phaser.
import type { Buscar, PistaNivel } from '../nucleo/nivel.ts';
import { intersecta } from '../nucleo/geometria.ts';
import { BRAZO, LADOS, OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { casillasEn, enMundo } from '../nucleo/sim/laberinto.ts';
import type { EstadoBloque, EstadoPista } from '../pintor/pintor.ts';

type Vista = Pick<SoloLectura<EstadoSim>, 'bloqueActivo' | 'fase' | 'descubiertos' | 'actual' | 'ejePuente' | 'huecosVistos'>;

/** Mientras se cruza una flecha (`entrando`) no hay ningún bloque encendido. */
export function estadoBloque(v: Vista, bloque: string): EstadoBloque {
  if (!v.descubiertos.includes(bloque)) return 'oculto';
  return v.fase === 'activo' && v.bloqueActivo === bloque ? 'activo' : 'descubierto';
}

export function estadoPista(pistas: readonly PistaNivel[], en: Buscar, v: Vista, i: number): EstadoPista {
  const p = pistas[i]!;
  const deBloque = estadoBloque(v, p.bloque);
  // Un abismo en el que ha caído se ve aunque no conozca su bloque (T4.1).
  const propio = deBloque === 'oculto' && v.huecosVistos.includes(i) ? 'descubierto' : deBloque;
  const brazo = (l: Lado): EstadoBloque => {
    if (p.flechas.includes(l)) {
      const vecina = pistas[en(p.x + VECINO[l][0], p.y + VECINO[l][1]) ?? -1];
      // Sin brazo de vuelta no es de ese bloque: no hay por dónde llegar desde él.
      if (vecina?.brazos.includes(OPUESTO[l])) {
        const otro = estadoBloque(v, vecina.bloque);
        // Como en v1, el brazo se ve apagado aunque no se conozca ese bloque: por ahí se llega, pero no se sale.
        return otro === 'oculto' && propio !== 'oculto' ? 'descubierto' : otro;
      }
    }
    // En un puente solo se enciende el eje por el que se circula, como en v1.
    const eje = l === 'E' || l === 'O' ? 'H' : 'V';
    return propio === 'activo' && i === v.actual && v.ejePuente && v.ejePuente !== eje ? 'descubierto' : propio;
  };
  const brazos = Object.fromEntries(LADOS.map((l) => [l, brazo(l)])) as Record<Lado, EstadoBloque>;
  // Bajo el tablero se ve el eje inferior.
  return { centro: p.tablero ? brazos[p.tablero === 'H' ? 'N' : 'E'] : propio, brazos };
}

/** Brazos con flecha que el carro está cruzando ahora mismo, rodando. */
export function brazosCruzados(
  pistas: readonly PistaNivel[],
  en: Buscar,
  { carro, vuelo }: Pick<SoloLectura<EstadoSim>, 'carro' | 'vuelo'>,
): { pista: number; lado: Lado }[] {
  if (vuelo) return [];
  return casillasEn(carro).flatMap(({ x, y }) => {
    const i = en(x, y);
    if (i === undefined) return [];
    const p = pistas[i]!;
    return p.flechas.filter((l) => intersecta(enMundo(p, BRAZO[l]), carro)).map((lado) => ({ pista: i, lado }));
  });
}
