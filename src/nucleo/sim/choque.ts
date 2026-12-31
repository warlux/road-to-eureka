// Aturdimiento y rebote al chocar con un obstáculo (plan, 5.9).
import { ATURDIDO_JEFE_MS, ATURDIDO_MS, CARRO, MARGEN_ENTRADA, PISTA, RAMPA_ZONA, REBOTE_MS, REBOTE_PX, pasos } from '../constantes.ts';
import { moverEje, type Caja } from '../geometria.ts';
import { cajaItem } from '../muros.ts';
import { OPUESTO, VECINO, type Lado } from '../pistas.ts';
import { muerto } from './danio.ts';
import type { Carro, EstadoSim, Mundo, SoloLectura } from './estado.ts';
import { enMundo, itemEn, murosCerca } from './laberinto.ts';
import { franja } from './vuelo.ts';

/** Mientras dura, el carro no obedece a la dirección ni usa items. */
export const aturdido = (estado: SoloLectura<EstadoSim>): boolean => estado.paso < estado.aturdidoHasta;

/** El carro acaba de chocar con lo que hay en su pista, y se aparta de él. Si el golpe lo ha matado, no hace nada. */
export function aturdir({ laberinto, estado }: Mundo): void {
  if (estado.fin || muerto(estado)) return;
  detener(estado, ATURDIDO_MS);
  const p = laberinto.pistas[estado.actual]!;
  empujar(estado, ladoDeLlegada(enMundo(p, cajaItem(p, itemEn(laberinto, estado, estado.actual))), estado.carro));
}

/** Choca con un jefe: rebota hacia `lado`, pero se recupera antes que de un obstáculo. */
export function embestido(estado: EstadoSim, lado: Lado): void {
  if (estado.fin || muerto(estado)) return;
  detener(estado, ATURDIDO_JEFE_MS);
  empujar(estado, lado);
}

/** No obedece durante `ms`, sin acortar un aturdimiento que ya tuviera. */
export function detener(estado: EstadoSim, ms: number): void {
  if (estado.fin || muerto(estado)) return;
  estado.aturdidoHasta = Math.max(estado.aturdidoHasta, estado.paso + pasos(ms) + 1);
}

/** Lo hace retroceder hacia `lado` desde el paso siguiente. */
export function empujar(estado: EstadoSim, lado: Lado): void {
  estado.rebote = lado;
  estado.reboteDesde = estado.paso + 1;
}

/** Lo que dura el empujón no obedece a la dirección, aunque no esté aturdido. */
export const rebotando = ({ rebote, reboteDesde, paso }: SoloLectura<EstadoSim>): boolean =>
  rebote !== null && paso >= reboteDesde && paso < reboteDesde + pasos(REBOTE_MS);

/** Lado del objeto por el que lo ha tocado. Si ya estaba encima, como al aterrizar, se va hacia atrás. */
function ladoDeLlegada(objeto: Caja, { previa, mira }: Carro): Lado {
  const holgura = 1e-3;
  if (previa.x + CARRO <= objeto.x + holgura) return 'O';
  if (previa.x >= objeto.x + objeto.w - holgura) return 'E';
  if (previa.y + CARRO <= objeto.y + holgura) return 'N';
  if (previa.y >= objeto.y + objeto.h - holgura) return 'S';
  return OPUESTO[mira];
}

/**
 * Un paso del rebote: rápido al principio y cada vez más lento, hasta sumar `REBOTE_PX`. Lo frenan los muros, y no
 * saca al carro de su pista ni lo deja donde la rampa lo lanzaría.
 */
export function rebotar({ laberinto, estado }: Mundo): void {
  const { carro, rebote, reboteDesde, paso } = estado;
  const total = Math.max(1, pasos(REBOTE_MS));
  const n = paso - reboteDesde;
  if (!rebote || !rebotando(estado)) return;
  const d = (REBOTE_PX * (2 * (total - n) - 1)) / total ** 2;
  const p = laberinto.pistas[estado.actual]!;
  const muros = murosCerca(laberinto, estado, { x: carro.x - d, y: carro.y - d, w: CARRO + 2 * d, h: CARRO + 2 * d });
  if (p.rampa === rebote) muros.push(enMundo(p, franja(rebote, PISTA - RAMPA_ZONA + CARRO - 1, PISTA)));
  const [dx, dy] = VECINO[rebote];
  moverEje(carro, dx ? 'x' : 'y', (dx || dy) * d, muros);
  // Con un jefe se choca en cualquier sitio, también a medio cruzar de pista: ahí no se aleja más de la suya.
  const dentro = (v: number, antes: number, inicio: number): number =>
    Math.min(Math.max(v, Math.min(antes, inicio + MARGEN_ENTRADA)), Math.max(antes, inicio + PISTA - MARGEN_ENTRADA - CARRO));
  carro.x = dentro(carro.x, carro.previa.x, p.x * PISTA);
  carro.y = dentro(carro.y, carro.previa.y, p.y * PISTA);
}
