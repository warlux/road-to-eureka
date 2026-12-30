// Conversión de `referencia/niveles.json` (v1) al formato v2. Sin efectos: la usan
// `convertir-niveles.ts`, que escribe los archivos, y las pruebas.
import { PISTA } from '../src/nucleo/constantes.ts';
import { desdeItemV1, seGana } from '../src/nucleo/items.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1 } from '../src/nucleo/pistas.ts';

export interface NivelV1 {
  readonly idNivel: string;
  readonly ancho: number;
  readonly alto: number;
  /** En píxeles. */
  readonly startX: number;
  readonly startY: number;
  readonly pistas: readonly {
    readonly x: number;
    readonly y: number;
    readonly item: string;
    readonly bloque: string;
    readonly modelo: string;
  }[];
}

const DE_DESARROLLO = ['prueba'];
/** Casillas marcadas como secreto (5.11). v1 no los tenía: los elige el autor. */
const SECRETOS: Readonly<Record<string, readonly string[]>> = {
  // La llave fantasma, y donde cae el salto largo desde la rampa (6,19).
  n1: ['9,24', '6,17'],
};

/** Casilla que contiene el píxel. */
const casilla = (px: number): number => Math.floor(px / PISTA);

export function convertirNivel(v1: NivelV1): Nivel {
  return {
    id: v1.idNivel,
    ancho: v1.ancho,
    alto: v1.alto,
    ...(DE_DESARROLLO.includes(v1.idNivel) && { desarrollo: true }),
    // Lo que sobre de la división se pierde a propósito (`prueba` empieza en 450 px).
    inicio: { x: casilla(v1.startX), y: casilla(v1.startY) },
    pistas: v1.pistas.map((p): PistaNivel => {
      if (p.x % PISTA || p.y % PISTA) throw new Error(`${v1.idNivel}: pista fuera de la rejilla en (${p.x}, ${p.y})`);
      const item = desdeItemV1(p.item);
      const [x, y] = [casilla(p.x), casilla(p.y)];
      const secreto = SECRETOS[v1.idNivel]?.includes(`${x},${y}`);
      return { ...desdeModeloV1(p.modelo), x, y, bloque: p.bloque, ...(item && { item }), ...(secreto && (item && seGana(item) ? { itemSecreto: true } : { secreto })) };
    }),
  };
}
