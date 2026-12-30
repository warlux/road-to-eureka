// Valores de la vista que no afectan a las reglas.

/** Casillas que caben en el lado corto de la ventana. v1 enseñaba 3×3. A 1280×720 cada una mide 180 px. */
export const CASILLAS_VISIBLES = 4;
/** Una pista nunca se dibuja más pequeña, en px de pantalla. */
export const LADO_MINIMO = 40;
/** Césped alrededor del nivel, en casillas. */
export const MARGEN_CESPED = 12;

/** Giro del carro al cambiar de dirección, solo visual, en rad/s. */
export const GIRO_CARRO = 25;
/** Cuánto crece el carro en lo más alto de un vuelo de 750 ms. Los más cortos crecen en proporción. */
export const VUELO_ESCALA = 0.6;
export const VUELO_REFERENCIA_PASOS = 45;
/** Desplazamiento de la sombra en lo más alto, en px de mundo. */
export const VUELO_SOMBRA = 14;
export const DESCUBRIR_MS = 200;
export const CAIDA_MS = 450;

/** Tamaño en px de pantalla de una casilla. Es entero para que las pistas encajen sin líneas entre ellas. */
export function ladoCasilla(ancho: number, alto: number, casillas = CASILLAS_VISIBLES): number {
  return Math.max(LADO_MINIMO, Math.floor(Math.min(ancho, alto) / casillas));
}
