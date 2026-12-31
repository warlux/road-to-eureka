// Qué se ve de cada pista según el estado de la partida (plan, 5.3 y 5.4). Sin Phaser.
import { CARRO, PISTA, ZONA_CENTRAL } from '../nucleo/constantes.ts';
import { resumenMapa } from '../nucleo/mapa.ts';
import type { Buscar, Casilla, PistaNivel } from '../nucleo/nivel.ts';
import { contiene, intersecta, type Caja } from '../nucleo/geometria.ts';
import { BRAZO, COMPUERTA, esHueco, LADOS, OPUESTO, PUERTA, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { casillasEn, enMundo, murosCerca, pistaBajo, type Laberinto } from '../nucleo/sim/laberinto.ts';
import { zonaSaltoLargo } from '../nucleo/sim/vuelo.ts';
import type { EstadoBloque, EstadoPista, Fundido } from '../pintor/pintor.ts';
import { A_LA_VISTA } from './ajustes.ts';

type Vista = Pick<SoloLectura<EstadoSim>, 'bloqueActivo' | 'fase' | 'descubiertos' | 'huecosVistos'>;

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
    return propio;
  };
  const brazos = Object.fromEntries(LADOS.map((l) => [l, brazo(l)])) as Record<Lado, EstadoBloque>;
  return { centro: propio, brazos };
}

/** Brazos por los que no se puede salir nunca: sin pista al lado, con una que no da a este, o contra la salida de una rampa. Por la suya propia se sale volando. */
export function brazosSinSalida(pistas: readonly PistaNivel[], en: Buscar, { x, y, brazos, rampa }: PistaNivel): Lado[] {
  return brazos.filter((l) => {
    const q = pistas[en(x + VECINO[l][0], y + VECINO[l][1]) ?? -1];
    return l !== rampa && (!q?.brazos.includes(OPUESTO[l]) || q.rampa === OPUESTO[l]);
  });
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

/** Salidas con niebla: las que marca el minimapa, salvo las que dan a un abismo en el que ya ha caído. `destino`: pista oculta. */
export function salidasConNiebla(laberinto: Laberinto, estado: SoloLectura<EstadoSim>): (Casilla & { readonly lado: Lado; readonly destino: number })[] {
  return resumenMapa(laberinto, estado)
    .salidas.map((s) => ({ ...s, destino: laberinto.en(s.x + VECINO[s.lado][0], s.y + VECINO[s.lado][1])! }))
    .filter(({ destino }) => !estado.huecosVistos.includes(destino));
}

type SalidaOculta = ReturnType<typeof salidasConNiebla>[number];

/** Con flecha, el camino que se ve acaba al final de su brazo, que ya es de la pista oculta. */
export const trasFlecha = ({ pistas }: Laberinto, { lado, destino }: SalidaOculta): boolean => pistas[destino]!.flechas.includes(OPUESTO[lado]);

/** Extremos de la pista `i` en los que se acaba lo conocido. */
export function fundidosDe(laberinto: Laberinto, estado: SoloLectura<EstadoSim>, i: number, largo: number, salidas = salidasConNiebla(laberinto, estado)): Fundido[] {
  return salidas.flatMap((s): Fundido[] => {
    if (trasFlecha(laberinto, s)) return s.destino === i ? [{ lado: OPUESTO[s.lado], extremo: 'dentro', largo }] : [];
    return laberinto.en(s.x, s.y) === i ? [{ lado: s.lado, extremo: 'fuera', largo }] : [];
  });
}

/** Cuántas pistas a la vista tienen algo de camino dentro de una caja, en px de mundo. */
export function caminoEn({ pistas, trasMeta }: Laberinto, estado: Vista, caja: Caja): number {
  return pistas.filter((p, i) => {
    if (trasMeta.has(i) || estadoBloque(estado, p.bloque) === 'oculto') return false;
    if (!intersecta(enMundo(p, { x: 0, y: 0, w: PISTA, h: PISTA }), caja)) return false;
    return esHueco(p) || [ZONA_CENTRAL, ...p.brazos.map((l) => BRAZO[l])].some((c) => intersecta(enMundo(p, c), caja));
  }).length;
}

export type Freno = 'pared' | 'puerta' | 'compuerta' | 'flecha';

/** Qué le impide al carro avanzar hacia `lado`. Las barandas de un puente y la boca de un túnel cerrado son paredes. */
export function queFrena(laberinto: Laberinto, estado: SoloLectura<EstadoSim>, lado: Lado): Freno {
  const { carro, puerta } = estado;
  const [dx, dy] = VECINO[lado];
  const toca = (m: Caja): boolean => {
    const holgura = 0.01;
    const [separacion, solape] = dx
      ? [dx > 0 ? m.x - (carro.x + CARRO) : carro.x - (m.x + m.w), Math.min(m.y + m.h, carro.y + CARRO) - Math.max(m.y, carro.y)]
      : [dy > 0 ? m.y - (carro.y + CARRO) : carro.y - (m.y + m.h), Math.min(m.x + m.w, carro.x + CARRO) - Math.max(m.x, carro.x)];
    return Math.abs(separacion) < holgura && solape > holgura;
  };
  if (puerta && toca(enMundo(laberinto.pistas[puerta.pista]!, PUERTA[puerta.lado]))) return 'puerta';
  if (estado.compuertas.some((c) => toca(enMundo(laberinto.pistas[c.pista]!, COMPUERTA[c.lado])))) return 'compuerta';
  const zona = { x: carro.x - 1, y: carro.y - 1, w: CARRO + 2, h: CARRO + 2 };
  const direccional = murosCerca(laberinto, estado, zona).some((m) => m.solo === lado && toca(m));
  const bajo = laberinto.pistas[pistaBajo(laberinto, carro) ?? -1];
  return direccional && bajo?.flechas.includes(lado) ? 'flecha' : 'pared';
}

/** Rampa sobre la que rueda el carro, y si está donde un salto lanza lejos (5.6). */
export function rampaPisada(laberinto: Laberinto, { carro, vuelo }: Pick<SoloLectura<EstadoSim>, 'carro' | 'vuelo'>): { pista: number; saltoLargo: boolean } | null {
  const i = pistaBajo(laberinto, carro);
  const p = laberinto.pistas[i ?? -1];
  if (vuelo || i === undefined || !p?.rampa) return null;
  return { pista: i, saltoLargo: contiene(zonaSaltoLargo(p, p.rampa), carro) };
}

const distanciaACasilla = (p: Casilla, x: number, y: number): number => Math.hypot(Math.max(p.x - x, 0, x - p.x - 1), Math.max(p.y - y, 0, y - p.y - 1));

/**
 * De 0 a 1: cuánto se ve algo que vuela por `(x, y)`, en casillas. Depende solo de lo lejos que esté de lo descubierto o del
 * carro, sin distinguir una pista oculta del césped: así no delata ninguna.
 */
export function claridad({ pistas, en }: Laberinto, { descubiertos }: Pick<SoloLectura<EstadoSim>, 'descubiertos'>, x: number, y: number, carro: { readonly x: number; readonly y: number }): number {
  const limite = A_LA_VISTA.hasta + A_LA_VISTA.fundido;
  let d = Math.hypot(x - carro.x, y - carro.y);
  for (let cy = Math.floor(y - limite); cy <= y + limite; cy++) {
    for (let cx = Math.floor(x - limite); cx <= x + limite; cx++) {
      const p = pistas[en(cx, cy) ?? -1];
      if (p && descubiertos.includes(p.bloque)) d = Math.min(d, distanciaACasilla(p, x, y));
    }
  }
  return Math.min(1, Math.max(0, (limite - d) / A_LA_VISTA.fundido));
}

/** Un jefe, o lo que suelta, se ve si toca una pista descubierta. También si está a punto de tocar al carro: nada invisible lo golpea. */
export function jefeALaVista({ pistas, en }: Laberinto, { descubiertos, carro }: Pick<SoloLectura<EstadoSim>, 'descubiertos' | 'carro'>, caja: Caja): boolean {
  const cerca = A_LA_VISTA.cercaDelCarro * PISTA;
  if (intersecta({ x: carro.x - cerca, y: carro.y - cerca, w: CARRO + 2 * cerca, h: CARRO + 2 * cerca }, caja)) return true;
  return casillasEn(caja).some(({ x, y }) => {
    const p = pistas[en(x, y) ?? -1];
    return p !== undefined && descubiertos.includes(p.bloque) && intersecta({ x: x * PISTA, y: y * PISTA, w: PISTA, h: PISTA }, caja);
  });
}

/** Dónde cae el carro si muere donde está, o `null` si está sobre una pista. Fuera del nivel es como un abismo. */
export function huecoBajo(laberinto: Laberinto, { carro }: Pick<SoloLectura<EstadoSim>, 'carro'>): 'abismo' | 'agua' | null {
  const p = laberinto.pistas[pistaBajo(laberinto, carro) ?? -1];
  if (!p) return 'abismo';
  return p.tipo === 'abismo' || p.tipo === 'agua' ? p.tipo : null;
}

/** Casilla en la que acaba de morir, si el jugador la conoce: descubierta, o vista al caer en ella (5.9). */
export function casillaDeMuerte(laberinto: Laberinto, { carro, descubiertos }: Pick<SoloLectura<EstadoSim>, 'carro' | 'descubiertos'>): Casilla | null {
  const p = laberinto.pistas[pistaBajo(laberinto, carro) ?? -1];
  if (p && !esHueco(p) && !descubiertos.includes(p.bloque)) return null;
  return { x: Math.floor((carro.x + CARRO / 2) / PISTA), y: Math.floor((carro.y + CARRO / 2) / PISTA) };
}
