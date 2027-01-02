// Medidas y tiempos del juego (plan, 5 y 6.1). Distancias en px de mundo, velocidades en px/s, tiempos en ms.

// Paso fijo de la simulación.
export const PASOS_POR_SEGUNDO = 60;
export const PASO_MS = 1000 / PASOS_POR_SEGUNDO;

/** Número entero de pasos más cercano a `ms`. */
export function pasos(ms: number): number {
  return Math.round((ms * PASOS_POR_SEGUNDO) / 1000);
}

// Geometría (5.1 a 5.3).
export const PISTA = 100;
export const PASILLO = 40;
export const CARRO = 20;
/** Franja sólida a cada lado del pasillo. */
export const MARGEN_PASILLO = (PISTA - PASILLO) / 2;
/** Centro de la pista (30 a 70), en coordenadas locales. */
export const ZONA_CENTRAL = { x: MARGEN_PASILLO, y: MARGEN_PASILLO, w: PASILLO, h: PASILLO } as const;
/** El carro pasa a la pista nueva cuando está entero dentro y a esta distancia de sus bordes. */
export const MARGEN_ENTRADA = 3;
/** Lo que ocupa un muro en el sentido del camino. Es también el grosor de su dibujo. */
export const GROSOR_MURO = { muro: 24, muroGrande: 32 } as const;
export const GROSOR_PUERTA = 2;
export const GROSOR_COMPUERTA = 6;
/** Tope en el extremo de una rampa. */
export const GROSOR_TAPA_RAMPA = 2;
/** Un avance mayor en un solo paso se reparte en tramos de este largo como máximo (5.7). */
export const TRAMO_MAX = 10;
/** Posición del carro dentro de la casilla de inicio, en los dos ejes (6.5). */
export const INICIO_CARRO = (PISTA - CARRO) / 2;

// Vuelos (5.6).
/** La rampa dispara con el carro entero dentro de estos últimos px. */
export const RAMPA_ZONA = 25;
export const RAMPA_DISTANCIA = 65;
export const RAMPA_MS = 300;
/** Usar `salto` dentro de esta zona, previa al borde, hace el salto largo. */
export const RAMPA_SALTO_ZONA = 65;
export const RAMPA_SALTO_DISTANCIA = 200;
export const RAMPA_SALTO_MS = 750;
/** Distancia máxima del salto normal y distancia fija para cruzar un puente roto. */
export const SALTO_DISTANCIA = 70;
/** Px que suma cada punto de `potenciaSalto` del vehículo, como en v1. */
export const SALTO_POR_POTENCIA = 10;
/** Duración del salto de `SALTO_DISTANCIA` o menos, aunque no avance; uno más largo dura en proporción. */
export const SALTO_MS = 750;
/** Aire que queda entre el carro y el objeto que libra un salto alargado. */
export const SALTO_HOLGURA = 2;

// Velocidades (6.1). La del carro es la del vehículo: ver `vehiculos.ts`.
export const VELOCIDAD_CARRO = 188;
export const VELOCIDAD_JEFE = 94;
/** Lo que tarda un jefe en dar media vuelta, sin moverse. */
export const MEDIA_VUELTA_JEFE_MS = 300;
/** Láser y bola de fuego, por cada eje. */
export const VELOCIDAD_PROYECTIL = 282;
export const VELOCIDAD_CARRO_OVERWORLD = 470;

// Sierra activa.
export const SIERRA_MS = 1500;
export const SIERRA_CAJA = { w: 20, h: 20 } as const;
/** Desplazamiento de la caja de la sierra respecto al carro, hacia la mira. */
export const SIERRA_DESPLAZAMIENTO = 17;
export const SIERRA_DANIO_JEFE = 1;
/** Tras cortar a un jefe, tocarlo no golpea durante este tiempo. */
export const SIERRA_TREGUA_MS = 1000;
/** Contra un jefe invulnerable saltan chispas cada tanto. */
export const SIERRA_CHISPAS_MS = 200;

// TNT.
export const TNT_MECHA_MS = 3000;
export const TNT_EXPLOSION_MS = 1500;
/** Daño de cada explosión al jefe. */
export const TNT_DANIO_JEFE = 1;
/** TNT y mortero dañan dentro de este círculo (5.14). En v1 era un cuadrado de 40. */
export const EXPLOSION_RADIO = 22;

// Mortero.
/** Los proyectiles caen a ± esta distancia del carro. */
export const MORTERO_DISPERSION = 100;
export const MORTERO_AVISO_MS = 1500;
export const MORTERO_EXPLOSION_MS = 700;

/** Lo que tarda en deshacerse, ya sin dañar, lo que los jefes tuvieran en el aire o ardiendo al caer el último (5.14). */
export const APAGAR_MS = 700;
/** Mientras, un disparo se queda en esta parte de su velocidad cada paso. */
export const APAGAR_FRENO = 0.93;

// Ataques del jefe.
/**
 * Ritmo del jefe según la vida que le queda (5.14): se usa la última fila cuyo `hasta`, parte de su vida, la incluye. La bola
 * de fuego y el mortero esperan al azar entre `ESPERA_MINIMA` de su máximo y su máximo.
 */
export const FASES_JEFE = [
  { hasta: 1, laserMs: 3200, bolaFuegoMs: 9500, morteroMs: 5200, morteros: 3 },
  { hasta: 0.5, laserMs: 2000, bolaFuegoMs: 5600, morteroMs: 3200, morteros: 5 },
  { hasta: 0.25, laserMs: 1100, bolaFuegoMs: 3200, morteroMs: 1700, morteros: 7 },
] as const;
export const ESPERA_MINIMA = 0.25;

// Modo jefe (5.14).
/** Desde que se entra en su bloque hasta que ataca. La segunda, al volver o tras perder una vida. */
export const PRESENTACION_MS = 1200;
export const DESPERTAR_MS = 500;
/** Lo que tarda en aparecer otra arma cuando no queda ninguna. */
export const REARME_MS = 5000;

// Cajas de proyectiles, centradas en su dibujo. Cambio deliberado: en v1 el láser usaba la imagen entera (70×40).
export const LASER_CAJA = { w: 70, h: 12 } as const;
export const BOLA_FUEGO_CAJA = { w: 30, h: 30 } as const;
/** Del centro del jefe al del disparo al salir, en el eje por el que más avanza. Como en v1. */
export const LASER_SALIDA = 45;
export const BOLA_FUEGO_SALIDA = 30;

// Jefe.
export const JEFE_VIDA = 4;
export const JEFE_CAJA = { w: 40, h: 40 } as const;
/** Desde el golpe, con su aturdimiento incluido. */
export const JEFE_INVULNERABLE_MS = 3100;
/** Herido, ni se mueve ni ataca. */
export const JEFE_ATURDIDO_MS = 500;
export const CONTACTO_JEFE_DANIO = 1;
export const CONTACTO_JEFE_ESPERA_MS = 2000;
/** Item suelto que deja el jefe al morir (6.3). */
export const ITEM_SUELTO_CAJA = { w: 40, h: 40 } as const;

/** Pausa entre morir y reaparecer, para que se vea lo ocurrido (5.9). En v1 no la había. */
export const MUERTE_MS = 2200;
/** Desde entonces, usar item la termina. */
export const MUERTE_SALTABLE_MS = 1000;

// Choque con un obstáculo (5.9).
/** Tiempo sin obedecer. */
export const ATURDIDO_MS = 350;
/** Contra un jefe, y al recibir uno de sus disparos, que no hace rebotar. Son menores, para no frenar el juego. */
export const ATURDIDO_JEFE_MS = 200;
export const ATURDIDO_DISPARO_MS = 100;
/** Tras pasarse el aturdimiento, los jefes y sus disparos no le hacen nada durante este tiempo. */
export const INVENCIBLE_MS = 1000;
/** Retroceso máximo, y lo que tarda. Como el carro no sale de su pista, a la velocidad normal hay sitio para 7 a 10 px. */
export const REBOTE_PX = 8;
export const REBOTE_MS = 100;

// Escudo.
/** Lo que dura encendido si nada lo golpea antes. */
export const ESCUDO_MS = 20_000;
/** Lo que hay que esperar para encender otro desde que se pierde, gastado o vencido. */
export const ESCUDO_ESPERA_MS = 3000;

// Jugador inicial. La energía y las llantas son las del vehículo; el resto de la bolsa empieza en 0.
export const VIDAS_INICIALES = 3;
/** Parte de la velocidad que se pierde sin ninguna llanta, lleve las que lleve el coche. Cada una que falta quita la suya (6.2). */
export const FRENO_SIN_LLANTAS = 0.4;
/** Hasta dónde frenan los pinchazos, en px/s: un poco más que un jefe, para que siempre se pueda escapar de él. */
export const VELOCIDAD_MINIMA = 104;
