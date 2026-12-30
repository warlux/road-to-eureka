// Datos y encuadre del minimapa (plan, 5.8). Unidades en casillas, salvo donde se diga.
import { CARRO, PISTA } from './constantes.ts';
import { interiorDe, type Casilla, type PistaNivel } from './nivel.ts';
import { OPUESTO, VECINO, type Lado, type TipoPista } from './pistas.ts';
import type { EstadoSim, Puerta, SoloLectura } from './sim/estado.ts';
import { compuertaCerrada, type Laberinto } from './sim/laberinto.ts';

/** Lado del minimapa, en px. */
export const MAPA_PX = 180;
/** Casillas que enseña a lo ancho y a lo alto. */
export const MAPA_VISTA = 15;
/** Tamaño máximo de una casilla, en px: en el minimapa, si el nivel cabe entero, y en el mapa abierto. */
export const MAPA_CASILLA_MAX = 24;
export const MAPA_ABIERTO_CASILLA_MAX = 32;
/** Casillas libres alrededor del nivel en el mapa abierto. */
export const MAPA_ABIERTO_MARGEN = 1;

const MEDIO_CARRO = CARRO / PISTA / 2;

export interface CasillaMapa extends Casilla {
  readonly tipo: TipoPista;
  readonly brazos: readonly Lado[];
  /** Su bloque es el activo. */
  readonly activo: boolean;
}

/** Boca de un túnel. */
export interface BocaMapa extends Casilla {
  /** Lado que lleva dentro del túnel. */
  readonly interior: Lado;
  readonly meta: boolean;
  readonly abierto: boolean;
  /** Está solo detrás de la meta: es un muro, no una boca. */
  readonly ciega?: true;
}

export interface ResumenMapa {
  readonly casillas: readonly CasillaMapa[];
  /** Brazos transitables que llevan a un bloque sin descubrir. */
  readonly salidas: readonly (Casilla & { readonly lado: Lado })[];
  readonly bocas: readonly BocaMapa[];
  /** Las de los bloques conocidos. */
  readonly compuertas: readonly (Casilla & { readonly lado: Lado; readonly cerrada: boolean })[];
  readonly puerta: (Casilla & { readonly lado: Lado }) | null;
  /** Casilla de inicio. */
  readonly inicio: Casilla | null;
}

type Vista = Pick<SoloLectura<EstadoSim>, 'descubiertos' | 'bloqueActivo' | 'fase' | 'tunelesAbiertos' | 'compuertas'> & {
  readonly puerta: Readonly<Puerta> | null;
};

/** Lo que el jugador conoce del nivel: nada de lo que devuelve es de un bloque sin descubrir. */
export function resumenMapa({ pistas, en, tuneles, inicio, trasMeta }: Pick<Laberinto, 'pistas' | 'en' | 'tuneles' | 'inicio' | 'trasMeta'>, estado: Vista): ResumenMapa {
  const conocida = (p: PistaNivel): boolean => estado.descubiertos.includes(p.bloque);
  const casillas: CasillaMapa[] = [];
  const salidas: (Casilla & { lado: Lado })[] = [];
  const compuertas: (Casilla & { lado: Lado; cerrada: boolean })[] = [];
  const bocas: BocaMapa[] = [];
  pistas.forEach((p, i) => {
    if (!conocida(p)) return;
    const { x, y, tipo, brazos } = p;
    const tunel = tuneles[i];
    const ciega = trasMeta.has(i);
    if (tunel !== undefined) {
      bocas.push({ x, y, interior: interiorDe(p), meta: pistas[tunel]!.item === 'tunelMeta', abierto: estado.tunelesAbiertos.includes(tunel), ...(ciega && { ciega }) });
    }
    if (ciega) return;
    casillas.push({ x, y, tipo, brazos, activo: estado.fase === 'activo' && p.bloque === estado.bloqueActivo });
    for (const lado of brazos) {
      const q = pistas[en(x + VECINO[lado][0], y + VECINO[lado][1]) ?? -1];
      // A una rampa no se entra por su extremo de salida.
      const transitable = q && !p.flechas.includes(lado) && q.brazos.includes(OPUESTO[lado]) && q.rampa !== OPUESTO[lado];
      if (transitable && !conocida(q)) salidas.push({ x, y, lado });
    }
    for (const lado of p.compuertas ?? []) compuertas.push({ x, y, lado, cerrada: compuertaCerrada(estado, i, lado) });
  });
  const conPuerta = estado.puerta && pistas[estado.puerta.pista]!;
  // Mientras cruza una flecha, la puerta es de un bloque que aún no se ha descubierto.
  const puerta = conPuerta && conocida(conPuerta) ? { x: conPuerta.x, y: conPuerta.y, lado: estado.puerta!.lado } : null;
  const { x, y } = pistas[inicio]!;
  return { casillas, salidas, bocas, compuertas, puerta, inicio: conocida(pistas[inicio]!) ? { x, y } : null };
}

/** Distinta siempre que cambia lo que devuelve `resumenMapa`: el dibujo del mapa solo se rehace entonces. */
export const firmaMapa = ({ descubiertos, bloqueActivo, fase, puerta, tunelesAbiertos, compuertas }: Vista): string =>
  JSON.stringify([descubiertos, bloqueActivo, fase, puerta, tunelesAbiertos, compuertas]);

export interface Limites extends Casilla {
  readonly ancho: number;
  readonly alto: number;
}

/** Rectángulo que ocupan las pistas, no la rejilla del editor. Se calcula una vez al cargar el nivel. */
export function limites(pistas: readonly Casilla[]): Limites {
  const xs = pistas.map((p) => p.x);
  const ys = pistas.map((p) => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, ancho: Math.max(...xs) - x + 1, alto: Math.max(...ys) - y + 1 };
}

/** Trozo cuadrado del nivel que enseña el minimapa. */
export interface VentanaMapa extends Casilla {
  /** Casillas a lo ancho y a lo alto. */
  readonly lado: number;
  /** Tamaño de una casilla, en px. */
  readonly casilla: number;
}

/**
 * Ventana del minimapa con el centro del carro en `cx`, `cy`. Un nivel pequeño entra entero y centrado. En uno
 * grande, la ventana sigue al carro y se detiene en los bordes. Solo los pasa si una rampa lanza al carro
 * fuera del nivel, lo justo para que no se pierda de vista.
 */
export function ventanaMapa(lim: Limites, cx: number, cy: number): VentanaMapa {
  const mayor = Math.max(lim.ancho, lim.alto);
  const casilla = mayor <= MAPA_VISTA ? Math.min(MAPA_CASILLA_MAX, Math.floor(MAPA_PX / mayor)) : MAPA_PX / MAPA_VISTA;
  const lado = MAPA_PX / casilla;
  const entre = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);
  const eje = (inicio: number, largo: number, c: number): number => {
    const origen = largo <= lado ? inicio + (largo - lado) / 2 : entre(c - lado / 2, inicio, inicio + largo - lado);
    return entre(origen, c + MEDIO_CARRO - lado, c - MEDIO_CARRO);
  };
  return { x: eje(lim.x, lim.ancho, cx), y: eje(lim.y, lim.alto, cy), lado, casilla };
}

/** Tamaño en px de una casilla del mapa abierto, para que el nivel entero y su margen quepan en `ancho` × `alto`. */
export function casillaMapaAbierto(lim: Limites, ancho: number, alto: number): number {
  const margen = 2 * MAPA_ABIERTO_MARGEN;
  return Math.min(MAPA_ABIERTO_CASILLA_MAX, Math.max(1, Math.floor(Math.min(ancho / (lim.ancho + margen), alto / (lim.alto + margen)))));
}
