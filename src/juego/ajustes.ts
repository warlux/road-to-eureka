// Valores de la vista que no afectan a las reglas.

/** Casillas que caben en el lado corto de la ventana. Lo eligió el autor jugando (T3.4); v1 enseñaba 3×3. */
export const CASILLAS_VISIBLES = 5;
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
/** Borde que separa cualquier item del pasillo, en px de mundo (9.2). */
export const CONTORNO_ITEM = { color: '#1a1208', grosor: 1.5 } as const;
/** Items de un bloque que no es el activo: más oscuros, pero sin perderse en el amarillo. */
export const ITEM_APAGADO = { opacidad: 0.8, tinte: 0xa8a8a8 } as const;
export const ESCUDO = { color: 0x3fe0ff, borde: 0x06303a, radio: 17 } as const;
/** Vaivén de la sierra activa: fracción de su distancia al carro y rad por paso. */
export const SIERRA = { vaiven: 0.12, ritmo: 1.9, avisoPasos: 30 } as const;
export const DESCUBRIR_MS = 200;
export const CAIDA_MS = 450;

// Señales del camino (5.9).
/** «Start» en el suelo. Tamaño en casillas. */
export const INICIO = { tamano: 1, opacidad: 0.75 } as const;
/**
 * Línea roja en la cara del carro que no puede avanzar. Opacidades de 0 a 1: empujando de frente y deslizándose
 * por la pared. Medidas en px de mundo; el carro mide 20. Lo más rojo está en la pared: se desvanece `fuera` px hacia
 * ella y `dentro` px hacia el carro.
 */
export const TOPE = { color: '#ff1a1a', opacidad: 0.85, deslizando: 0.35, entradaMs: 80, salidaMs: 150, ancho: 20, fuera: 3, dentro: 6 } as const;
/** Flechas del brazo que se está cruzando. `atenuacion`: cuánto se funden con el pasillo, de 0 a 1. */
export const FLECHA_CRUZADA = { atenuacion: 0.5, cambioMs: 120 } as const;

/** Tamaño en px de pantalla de una casilla. Es entero para que las pistas encajen sin líneas entre ellas. */
export function ladoCasilla(ancho: number, alto: number, casillas = CASILLAS_VISIBLES): number {
  return Math.max(LADO_MINIMO, Math.floor(Math.min(ancho, alto) / casillas));
}
