// Valores de la vista que no afectan a las reglas.

/** Trozo de nivel que ven todos los jugadores, en casillas (5.10). Es la ventana con la que el autor lo dio por bueno. */
export const VISTA = { ancho: 5.5, alto: 5 } as const;
/** Ancho del marco, en px de la página, a partir del cual los marcadores van en él. Es lo que ocupan sus columnas en `interfaz.css`. */
export const MARCO_PARA_MARCADORES = 220;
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

// Señales del camino (5.9).
/** «Start» en el suelo. `tamano`: el del aro, en casillas; el pasillo mide 0,4. `desgaste`: parte de la pintura que falta. */
export const INICIO = { tamano: 0.35, opacidad: 0.5, desgaste: 0.2 } as const;
/**
 * Límite que frena al carro, realzado con su propio color en el trozo que toca. Opacidades de 0 a 1: empujando de
 * frente y deslizándose por él. Medidas en px de mundo; el carro mide 20. Se desvanece `fuera` px hacia el otro lado
 * del límite y `dentro` px hacia el carro.
 */
export const TOPE = { opacidad: 0.6, deslizando: 0.1, entradaMs: 80, salidaMs: 150, ancho: 30, fuera: 4, dentro: 11 } as const;
/** Flechas del brazo que se está cruzando. `atenuacion`: cuánto se funden con el pasillo, de 0 a 1. */
export const FLECHA_CRUZADA = { atenuacion: 0.5, cambioMs: 120 } as const;
/**
 * Salida hacia un bloque sin descubrir. Medidas en px de mundo desde el borde de la pista conocida: el camino se ve
 * entero hasta `entero` y desaparece en `largo`; tras una flecha, cuyo brazo ya se ve, `tramoFlecha` px más allá.
 * `fondo`: color de las nubes de atrás. `vaiven`: lo que se mueve cada nube, en un ciclo de `cicloMs`. `abre`: cuánto se
 * aparta con el carro encima; empieza a hacerlo a `cerca` px.
 */
export const NIEBLA = {
  entero: 12, largo: 48, tramoFlecha: 24,
  color: 0xdfe9ee, fondo: 0x14222b, opacidad: 0.62,
  vaiven: 5, cicloMs: 5200, cerca: 90, abre: 13, disiparMs: 650,
} as const;
/** Con el carro en una rampa, sus galones avanzan un puesto cada `cicloMs`; `brilloMs`: lo que tardan en encenderse. */
export const RAMPA_VIVA = { cicloMs: 320, brilloMs: 120 } as const;

// Choques (5.9). El aturdimiento y el rebote son reglas: están en `constantes.ts` del núcleo.
/** El obstáculo se ve entero durante `verMs` y después se deshace. */
export const OBSTACULO = { verMs: 160, caerMs: 520, explosionMs: 520, romperMs: 450, humoMs: 1300, manchaMs: 2200 } as const;
/** Sacudida de la cámara. `golpe`: desplazamiento máximo, en casillas; `fuerte` y `muerte` lo multiplican, con más de 1 de daño y al estallar el carro. */
export const SACUDIDA = { ms: 260, golpe: 0.035, fuerte: 1.6, muerte: 2.6 } as const;
/** El carro parpadea en blanco y se tambalea. `tambaleo` en radianes. */
export const DESTELLO = { ms: 320, parpadeoMs: 80, tambaleo: 0.3 } as const;

/**
 * Muerte, en ms desde que ocurre; dura `MUERTE_MS`, que es una regla y está en el núcleo. Al caer, gira `vueltas` y
 * encoge durante `caidaMs`; sin energía, estalla en `estallaMs`. El círculo se cierra desde `cierraDesde`, se detiene
 * con `foco` casillas de radio entre `focoDesde` y `focoHasta`, y acaba de cerrarse al final. En el inicio se abre en `abreMs`.
 */
export const MUERTE = {
  caidaMs: 1050, vueltas: 2.5, estallaMs: 420,
  oscureceDesde: 100, oscureceHasta: 700, oscuridad: 0.62,
  cierraDesde: 850, focoDesde: 1500, focoHasta: 1900, foco: 0.55, abreMs: 480,
} as const;

// Lo que se consigue (5.9).
/** El item sube, espera sobre el carro y vuela a su casilla. `separacion` entre el carro y el texto, en casillas. */
export const AVISO = { subeMs: 200, vuelaMs: 380, boteMs: 180, separacion: 0.13 } as const;
/** Lo que espera y su tamaño respecto al de la pista. Las monedas, que son muchas, estorban menos. */
export const AVISO_DE = {
  moneda: { esperaMs: 700, ampliacion: 1 },
  normal: { esperaMs: 900, ampliacion: 1.3 },
  especial: { esperaMs: 1000, ampliacion: 1.6 },
} as const;
/** Lo que se detiene el juego con una llave, un diamante o la primera llave fantasma. */
export const MOMENTO_MS = 350;
/** Aviso de un secreto (5.11). Espera a que el item recogido a la vez llegue a su casilla, `esperaMaxMs` como mucho. */
export const HALLAZGO = { ms: 3000, esperaMaxMs: 2000 } as const;

/** Área de juego dentro de la ventana. Todo en px reales de la pantalla. */
export interface AreaJuego {
  /** Tamaño de una casilla. */
  readonly lado: number;
  readonly ancho: number;
  readonly alto: number;
  /** Esquina superior izquierda. */
  readonly x: number;
  readonly y: number;
}

/**
 * La mayor área de `VISTA` casillas que cabe en una ventana de `ancho` × `alto`, centrada. La casilla mide px enteros,
 * para que las pistas encajen sin líneas entre ellas, y pares, para que media casilla también los mida.
 */
export function areaDeJuego(ancho: number, alto: number): AreaJuego {
  const lado = 2 * Math.max(1, Math.floor(Math.min(ancho / VISTA.ancho, alto / VISTA.alto) / 2));
  const [w, h] = [VISTA.ancho * lado, VISTA.alto * lado];
  return { lado, ancho: w, alto: h, x: Math.max(0, Math.floor((ancho - w) / 2)), y: Math.max(0, Math.floor((alto - h) / 2)) };
}
