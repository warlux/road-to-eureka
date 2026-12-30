// Bloques, puerta y flechas (plan, 5.1 a 5.3).
import { CARRO, MARGEN_ENTRADA, PISTA } from '../constantes.ts';
import { contiene, intersecta, type Caja, type Muro } from '../geometria.ts';
import { indexar, type Buscar, type Casilla, type Nivel, type PistaNivel } from '../nivel.ts';
import { BORDE_CENTRO, BRAZO, OPUESTO, PUERTA, solidosFijos, type Lado } from '../pistas.ts';
import type { EstadoSim, Mundo, SoloLectura } from './estado.ts';

/** Lo que no cambia durante la partida. */
export interface Laberinto {
  readonly pistas: readonly PistaNivel[];
  readonly en: Buscar;
  /** Por pista: sólidos y flechas, en px de mundo. */
  readonly muros: readonly (readonly Muro[])[];
}

export function crearLaberinto({ pistas }: Nivel): Laberinto {
  return {
    pistas,
    en: indexar(pistas),
    muros: pistas.map((p) => [
      ...solidosFijos(p).map((c) => enMundo(p, c)),
      ...p.flechas.map((lado) => soloHacia(p, lado)),
    ]),
  };
}

/** Pasa una caja de coordenadas locales de la pista a px de mundo. */
export const enMundo = ({ x, y }: Casilla, c: Caja): Caja => ({ x: x * PISTA + c.x, y: y * PISTA + c.y, w: c.w, h: c.h });

/** Muro direccional entre el centro y el brazo: impide salir por `lado`, pero no entrar. */
const soloHacia = (p: Casilla, lado: Lado): Muro => ({ ...enMundo(p, BORDE_CENTRO[lado]), solo: lado });

/** Casilla en la que cae un punto en px de mundo. */
const casilla = (px: number): number => Math.floor(px / PISTA);

/** Casillas que toca una caja, bordes incluidos. */
export function casillasEn(zona: Caja): Casilla[] {
  const casillas: Casilla[] = [];
  for (let y = casilla(zona.y); y <= casilla(zona.y + zona.h); y++) {
    for (let x = casilla(zona.x); x <= casilla(zona.x + zona.w); x++) casillas.push({ x, y });
  }
  return casillas;
}

/** Todo lo que frena al carro en las casillas que toca `zona`. Una casilla sin pista es sólida por completo. */
export function murosCerca({ pistas, en, muros }: Laberinto, estado: SoloLectura<EstadoSim>, zona: Caja): Muro[] {
  const cerca: Muro[] = [];
  for (const { x, y } of casillasEn(zona)) {
    const i = en(x, y);
    if (i === undefined) {
      cerca.push(enMundo({ x, y }, { x: 0, y: 0, w: PISTA, h: PISTA }));
      continue;
    }
    cerca.push(...muros[i]!);
    if (estado.puerta?.pista === i) cerca.push(enMundo(pistas[i]!, PUERTA[estado.puerta.lado]));
  }
  return cerca;
}

/** `true` si desde el centro de `p` no se puede salir por `lado`: no hay brazo o lo impide una flecha. */
export function salidaCerrada(p: PistaNivel, lado: Lado): boolean {
  return !p.brazos.includes(lado) || p.flechas.includes(lado);
}

/** Pista bajo el centro del carro. */
export function pistaBajo({ en }: Laberinto, carro: Caja): number | undefined {
  return en(casilla(carro.x + CARRO / 2), casilla(carro.y + CARRO / 2));
}

/** Lado de `p` que mira hacia `q`. */
export function ladoHacia(p: Casilla, q: Casilla): Lado {
  if (q.x !== p.x) return q.x > p.x ? 'E' : 'O';
  return q.y > p.y ? 'S' : 'N';
}

const INTERIOR: Caja = {
  x: MARGEN_ENTRADA,
  y: MARGEN_ENTRADA,
  w: PISTA - 2 * MARGEN_ENTRADA,
  h: PISTA - 2 * MARGEN_ENTRADA,
};

/** Entrada a pista y a bloque según la posición del carro. `vuelo`: hacia dónde volaba, si acaba de aterrizar. */
export function actualizarPista(mundo: Mundo, vuelo?: Lado): void {
  const { laberinto, estado } = mundo;
  const { pistas } = laberinto;
  const { carro } = estado;
  const i = pistaBajo(laberinto, carro);
  if (i !== undefined && i !== estado.actual && contiene(enMundo(pistas[i]!, INTERIOR), carro)) entrar(mundo, i, vuelo);

  // Se da por llegado al centro en cuanto el carro sale del brazo: es justo cuando la flecha ya le
  // impide volver, y no se escapa quien corta la esquina en diagonal.
  const { puerta, fase } = estado;
  if (fase !== 'entrando' || !puerta) return;
  if (puerta.pista === estado.actual && intersecta(enMundo(pistas[puerta.pista]!, BRAZO[puerta.lado]), carro)) return;
  estado.puerta = null;
  estado.fase = 'activo';
  descubrir(mundo, estado.bloqueActivo);
}

function entrar(mundo: Mundo, destino: number, vuelo: Lado | undefined): void {
  const { laberinto, estado, eventos } = mundo;
  const p = laberinto.pistas[destino]!;
  const lado = vuelo ? OPUESTO[vuelo] : ladoHacia(p, laberinto.pistas[estado.actual]!);
  estado.actual = destino;
  if (p.bloque === estado.bloqueActivo) return;

  estado.bloqueActivo = p.bloque;
  if (vuelo) {
    // Desde el aire no se cruza ningún brazo: ni puerta ni espera (5.6).
    estado.puerta = null;
    estado.fase = 'activo';
  } else {
    estado.puerta = { pista: destino, lado };
    eventos.push({ tipo: 'puertaCerrada', ...estado.puerta });
    estado.fase = p.flechas.includes(lado) ? 'entrando' : 'activo';
  }
  if (estado.fase === 'activo') descubrir(mundo, p.bloque);
}

function descubrir({ estado, eventos }: Mundo, bloque: string): void {
  if (estado.descubiertos.includes(bloque)) return;
  estado.descubiertos.push(bloque);
  eventos.push({ tipo: 'bloqueDescubierto', bloque });
}
