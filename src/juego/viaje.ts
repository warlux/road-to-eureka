// Guion del viaje por el túnel de meta (plan, 5.20): dónde está la cámara y qué se enciende en cada momento. Sin DOM ni WebGL.
//
// Medidas en px de mundo. El origen está en el suelo, en el centro de la boca: `x` al este, `y` al sur y `z` hacia arriba. `s` es
// lo que se ha entrado: `x` si el túnel va al este, `-x` si va al oeste.
import type { Lado } from '../nucleo/pistas.ts';
import { VIAJE } from './ajustes.ts';

export type Punto3 = readonly [number, number, number];

export interface Salida {
  /** Hacia dónde se entra: 1 al este, -1 al oeste. */
  readonly rumbo: 1 | -1;
  /** Guiñada de la cámara del juego, en radianes: hacia dónde queda arriba en la pantalla. 0 es el norte. */
  readonly guinada: number;
  /** Centro del carro al entrar: ahí mira la cámara del juego. */
  readonly carro: { readonly x: number; readonly y: number };
  /** Px de mundo que se ven de alto en el juego. */
  readonly alto: number;
}

/** Un instante. */
export interface Toma {
  /** De 0, el nivel plano, a 1: cuánto se ha levantado del suelo. */
  readonly alza: number;
  readonly ojo: Punto3;
  /** Hacia dónde mira, y hacia dónde queda arriba. Unitarios. */
  readonly frente: Punto3;
  readonly arriba: Punto3;
  /** Ángulo vertical que se ve, en radianes. */
  readonly campo: number;
  /** Cuánto ha entrado el centro del carro. */
  readonly s: number;
  /** De 0 a 1, según lo deprisa que va. */
  readonly turbo: number;
  /** De 0 a 1, por letra. */
  readonly letras: readonly number[];
  /** Luz del final: de 0, un punto, a 1, que lo llena todo. */
  readonly luz: number;
  /** Opacidad del blanco sobre toda la imagen. */
  readonly blanco: number;
}

/**
 * Un túnel vertical se recorre como si fuera uno que va al este: se gira el escenario entero, con la cámara, y así el resto del
 * viaje no tiene que saber de ejes. Los de oeste a este se quedan como están.
 */
export interface Giro {
  readonly rumbo: Salida['rumbo'];
  readonly guinada: number;
  /** Cuartos de vuelta, en el sentido de las agujas del reloj, que hay que dar a las imágenes. */
  readonly cuartos: 0 | 1 | -1;
  readonly punto: (p: { readonly x: number; readonly y: number }) => { readonly x: number; readonly y: number };
}

const IGUAL = { guinada: 0, cuartos: 0, punto: (p) => p } as const satisfies Omit<Giro, 'rumbo'>;

export const GIRO_VIAJE: Readonly<Record<Lado, Giro>> = {
  E: { rumbo: 1, ...IGUAL },
  O: { rumbo: -1, ...IGUAL },
  // El sur pasa a ser el este: el norte, que en la pantalla está arriba, queda al oeste, y la cámara da media vuelta.
  S: { rumbo: 1, guinada: -Math.PI / 2, cuartos: -1, punto: ({ x, y }) => ({ x: y, y: -x }) },
  // El norte pasa a ser el este: la cámara ya mira hacia donde se va.
  N: { rumbo: 1, guinada: Math.PI / 2, cuartos: 1, punto: ({ x, y }) => ({ x: -y, y: x }) },
};

/** Un rectángulo, girado: `x`, `y` vuelven a ser su esquina de menores coordenadas. */
export function girarCaja({ punto }: Giro, { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): { x: number; y: number; w: number; h: number } {
  const [a, b] = [punto({ x, y }), punto({ x: x + w, y: y + h })];
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

const { alzaMs, entraMs, tunelMs, luzMs, largo, letras: LETRAS, ojoZ } = VIAJE;
/** Ya se puede enseñar lo que viene después: todo está en blanco. */
export const VIAJE_MS = alzaMs + entraMs + tunelMs + luzMs;
/** Desde aquí el blanco lo va llenando todo. Saltarse el viaje es ir a este momento. */
export const VIAJE_LUZ_MS = alzaMs + entraMs + tunelMs - VIAJE.cegadorMs;

const G = Math.PI / 180;
export const tramo = (t: number, desde: number, hasta: number): number => Math.min(1, Math.max(0, (t - desde) / (hasta - desde)));
const mezcla = (a: number, b: number, k: number): number => a + (b - a) * k;
const suave = (k: number): number => k * k * (3 - 2 * k);

/** Dónde acaba la primera parte: detrás del carro y mirando a la boca. */
const DETRAS = { campo: 58 * G, distancia: 92, cabeceo: -9 * G, blanco: [18, 17] } as const;
const MIRA_DELANTE = 16;
/** Entra acelerando hasta la velocidad con la que empieza el recorrido. */
const ENTRADA = { s: 60, v: 220 } as const;

/** Mitad de lo que se ve a lo alto desde encima, con el campo de visión del principio. */
const CAMPO_INICIAL = 48 * G;

export function direccion(guinada: number, cabeceo: number): { frente: Punto3; arriba: Punto3 } {
  const [cg, sg, cc, sc] = [Math.cos(guinada), Math.sin(guinada), Math.cos(cabeceo), Math.sin(cabeceo)];
  // Con guiñada 0 y mirando al suelo, el norte queda arriba, como en el juego.
  return { frente: [cc * sg, -cc * cg, sc], arriba: [-sc * sg, sc * cg, cc] };
}

/** Área bajo un cambio suave de 0 a 1 entre `a` y `b`, hasta `s`. */
const areaSuave = (s: number, a: number, b: number): number => {
  const t = tramo(s, a, b);
  return (b - a) * (t ** 3 - t ** 4 / 2) + Math.max(0, s - b);
};

/** Perfil del túnel: altura de su suelo y cuánto se inclina. Baja por debajo del laberinto, así que cabe en cualquier sitio del nivel. */
export function perfil(s: number): { readonly z: number; readonly pendiente: number } {
  let [z, pendiente] = [0, 0];
  VIAJE.cuesta.slice(1).forEach(([hasta, fin], i) => {
    const [desde, principio] = VIAJE.cuesta[i]!;
    z += (fin - principio) * areaSuave(s, desde, hasta);
    pendiente += (fin - principio) * suave(tramo(s, desde, hasta));
  });
  return { z, pendiente };
}

/** Lo que lleva recorrido dentro del túnel a los `t` segundos, y a qué velocidad va. */
function avance(t: number): { s: number; v: number } {
  const T = tunelMs / 1000;
  const a = (2 * (largo - 12 - ENTRADA.s - ENTRADA.v * T)) / T ** 2;
  return { s: ENTRADA.s + ENTRADA.v * t + (a * t * t) / 2, v: ENTRADA.v + a * t };
}

export function tomaEn(ms: number, { rumbo, guinada: inicial, carro, alto }: Salida): Toma {
  const s0 = carro.x * rumbo;
  const [k1, k2] = [tramo(ms, 0, alzaMs), tramo(ms, alzaMs, alzaMs + entraMs)];
  const t = Math.max(0, Math.min(ms, alzaMs + entraMs + tunelMs) - alzaMs - entraMs) / 1000;

  // La cámara gira alrededor de un punto que va del carro a la boca, acercándose mientras baja.
  const e = suave(k1);
  const altura = alto / 2 / Math.tan(CAMPO_INICIAL / 2);
  const guinada = mezcla(inicial, rumbo * 90 * G, suave(tramo(k1, 0, 0.9)));
  const cabeceo = mezcla(-90 * G, DETRAS.cabeceo, suave(tramo(k1, 0.08, 1)));
  const distancia = altura ** (1 - e) * DETRAS.distancia ** e;
  const [blancoS, blancoZ] = DETRAS.blanco;
  const centro: Punto3 = [mezcla(carro.x, rumbo * blancoS, e), mezcla(carro.y, 0, e), blancoZ * e];

  const orbita = direccion(guinada, cabeceo).frente.map((f, i) => centro[i]! - f * distancia) as [number, number, number];

  const dentro = avance(t);
  const s = t > 0 ? dentro.s : mezcla(s0, ENTRADA.s, k2 ** ((ENTRADA.v * entraMs) / 1000 / (ENTRADA.s - s0)));
  const turbo = tramo(t, 0.7, tunelMs / 1000 - 0.35);
  const asiento: Punto3 = [rumbo * (s - 1), 0, perfil(s - 1).z + ojoZ];
  // Mira un poco por delante, como quien conduce: se asoma a la cuesta antes de llegar.
  const cuesta = Math.atan(perfil(s + MIRA_DELANTE).pendiente);
  const pie = direccion(guinada, k2 > 0 ? mezcla(DETRAS.cabeceo, cuesta, suave(k2)) : cabeceo);
  const ojo = k2 > 0 ? (orbita.map((v, i) => mezcla(v, asiento[i]!, suave(k2))) as [number, number, number]) : orbita;

  const queda = largo - s;
  return {
    alza: k1 === 0 ? 0 : 1 - (1 - tramo(k1, 0.05, 0.8)) ** 3,
    ojo, ...pie, s, turbo,
    campo: k2 > 0 ? mezcla(mezcla(DETRAS.campo, VIAJE.campoDentro * G, suave(k2)), VIAJE.campoTurbo * G, suave(turbo)) : mezcla(CAMPO_INICIAL, DETRAS.campo, e),
    letras: Array.from({ length: LETRAS.cuantas }, (_, i) => tramo(s, LETRAS.primera + i * LETRAS.cada - LETRAS.antes, LETRAS.primera + i * LETRAS.cada - LETRAS.antes + 45)),
    luz: t > 0 ? 1 - tramo(queda, 30, 900) ** 0.6 : 0,
    blanco: tramo(ms, VIAJE_LUZ_MS, VIAJE_LUZ_MS + VIAJE.cegadorMs) ** 1.6,
  };
}

/** Letras que se han encendido entre los dos instantes. */
export const encendidas = (antes: Toma, ahora: Toma): number[] => ahora.letras.flatMap((v, i) => (v > 0 && antes.letras[i] === 0 ? [i] : []));
