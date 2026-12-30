// Forma de las pistas (plan, 5.1). Sustituye a las 56 clases P*.java de v1.
import { GROSOR_COMPUERTA, GROSOR_PUERTA, GROSOR_TAPA_RAMPA, MARGEN_PASILLO, PASILLO, PISTA } from './constantes.ts';
import type { Caja } from './geometria.ts';

export type Lado = 'N' | 'S' | 'E' | 'O';

export type TipoPista = 'pista' | 'rampa' | 'puente' | 'tunel' | 'abismo' | 'agua';

/** Eje que va por arriba en un puente. */
export type Tablero = 'H' | 'V';

export interface FormaPista {
  readonly tipo: TipoPista;
  /** Lados abiertos, en orden `NSEO`. */
  readonly brazos: readonly Lado[];
  /** Brazos por los que solo se entra, en orden `NSEO`. */
  readonly flechas: readonly Lado[];
  /** Solo en `rampa`: lado hacia el que lanza. */
  readonly rampa?: Lado;
  /** Solo en `puente`. */
  readonly tablero?: Tablero;
}

/** Abismo o agua: caer ahí es morir (5.6). */
export const esHueco = ({ tipo }: Pick<FormaPista, 'tipo'>): boolean => tipo === 'abismo' || tipo === 'agua';

/** Orden canónico de los lados. */
export const LADOS: readonly Lado[] = ['N', 'S', 'E', 'O'];
export const OPUESTO: Readonly<Record<Lado, Lado>> = { N: 'S', S: 'N', E: 'O', O: 'E' };
/** Desplazamiento en casillas `[columnas, filas]` hasta la pista vecina de cada lado. */
export const VECINO: Readonly<Record<Lado, readonly [number, number]>> = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };

// Rectángulos en coordenadas locales de la pista.
const M = MARGEN_PASILLO;
/** Donde empieza la franja sólida del lado opuesto. */
const F = PISTA - MARGEN_PASILLO;
const ESQUINAS: readonly Readonly<Caja>[] = [
  { x: 0, y: 0, w: M, h: M },
  { x: F, y: 0, w: M, h: M },
  { x: F, y: F, w: M, h: M },
  { x: 0, y: F, w: M, h: M },
];
/** Parte del pasillo que ocupa cada brazo. Es sólida si la pista no lo tiene. */
export const BRAZO: Readonly<Record<Lado, Readonly<Caja>>> = {
  N: { x: M, y: 0, w: PASILLO, h: M },
  S: { x: M, y: F, w: PASILLO, h: M },
  E: { x: F, y: M, w: M, h: PASILLO },
  O: { x: 0, y: M, w: M, h: PASILLO },
};
/** Franja que cierra el pasillo en el borde exterior de cada lado. */
const cierre = (grosor: number): Readonly<Record<Lado, Readonly<Caja>>> => ({
  N: { x: M, y: 0, w: PASILLO, h: grosor },
  S: { x: M, y: PISTA - grosor, w: PASILLO, h: grosor },
  E: { x: PISTA - grosor, y: M, w: grosor, h: PASILLO },
  O: { x: 0, y: M, w: grosor, h: PASILLO },
});
/** Tope en el extremo de una rampa. */
const TAPA_RAMPA = cierre(GROSOR_TAPA_RAMPA);
/** Puerta cerrada en cada lado (5.3). */
export const PUERTA = cierre(GROSOR_PUERTA);
/** Compuerta en cada lado (5.14). */
export const COMPUERTA = cierre(GROSOR_COMPUERTA);
/** Línea entre el centro y cada brazo: ahí van las flechas (5.1). */
export const BORDE_CENTRO: Readonly<Record<Lado, Readonly<Caja>>> = {
  N: { x: M, y: M, w: PASILLO, h: 0 },
  S: { x: M, y: F, w: PASILLO, h: 0 },
  E: { x: F, y: M, w: 0, h: PASILLO },
  O: { x: M, y: M, w: 0, h: PASILLO },
};

/**
 * Sólidos que una pista tiene siempre, en coordenadas locales: esquinas, lados sin brazo y tope de rampa.
 * No incluye flechas, puertas, barandas ni túneles cerrados.
 */
export function solidosFijos(pista: Pick<FormaPista, 'brazos' | 'rampa'>): Caja[] {
  const cajas = [...ESQUINAS, ...LADOS.filter((l) => !pista.brazos.includes(l)).map((l) => BRAZO[l])];
  if (pista.rampa) cajas.push(TAPA_RAMPA[pista.rampa]);
  return cajas.map((c) => ({ ...c }));
}

const enOrden = (lados: readonly Lado[]): Lado[] => LADOS.filter((l) => lados.includes(l));

const forma = (
  tipo: TipoPista,
  brazos: readonly Lado[],
  flechas: readonly Lado[] = [],
  extra: Pick<FormaPista, 'rampa' | 'tablero'> = {},
): FormaPista => ({ tipo, brazos: enOrden(brazos), flechas: enOrden(flechas), ...extra });

function crearCatalogoV1(): Map<string, FormaPista> {
  const catalogo = new Map<string, FormaPista>([
    ['pRectaH', forma('pista', ['E', 'O'])],
    ['pRectaV', forma('pista', ['N', 'S'])],
    ['pRectaTunel', forma('tunel', ['E', 'O'])],
    ['pCruce', forma('pista', LADOS)],
    ['pAbismo', forma('abismo', LADOS)],
    ['pAgua', forma('agua', LADOS)],
    ['pPuenteH', forma('puente', LADOS, [], { tablero: 'H' })],
    ['pPuenteV', forma('puente', LADOS, [], { tablero: 'V' })],
  ]);
  for (const [a, b] of [['N', 'E'], ['N', 'O'], ['S', 'E'], ['S', 'O']] as const) {
    catalogo.set(`pCurva${a}${b}`, forma('pista', [a, b]));
  }
  for (const lado of LADOS) {
    catalogo.set(`pSalto${lado}`, forma('rampa', [OPUESTO[lado], lado], [], { rampa: lado }));

    // La T lleva el nombre de su brazo central: le falta el opuesto.
    const brazos = LADOS.filter((l) => l !== OPUESTO[lado]);
    const nombre = `pInterseccionT${lado}`;
    catalogo.set(nombre, forma('pista', brazos));
    for (const x of brazos) {
      // `1WayX`: flecha en X. `1WayXY`: la única salida es Y.
      catalogo.set(`${nombre}1Way${x}`, forma('pista', brazos, [x]));
      for (const y of brazos) {
        if (y !== x) catalogo.set(`${nombre}1Way${x}${y}`, forma('pista', brazos, brazos.filter((l) => l !== y)));
      }
    }
  }
  return catalogo;
}

const CATALOGO_V1 = crearCatalogoV1();

/** Nombres de los 56 modelos de v1. */
export const MODELOS_V1: readonly string[] = [...CATALOGO_V1.keys()];

/** Forma de la pista que en v1 se llamaba `nombre` (el campo `modelo` de `niveles.json`). */
export function desdeModeloV1(nombre: string): FormaPista {
  const pista = CATALOGO_V1.get(nombre);
  if (!pista) throw new Error(`Modelo de pista v1 desconocido: "${nombre}"`);
  return pista;
}
