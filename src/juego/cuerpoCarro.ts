// Cómo se ve el carro en cada instante: en el aire, sobre un puente, cayendo, hundiéndose, a punto de estallar o recién golpeado por un jefe (plan, 5.9 y 5.14).
// Solo cuentas, sin Phaser: lo coloca `EscenaNivel`.
import { PASO_MS, PISTA } from '../nucleo/constantes.ts';
import { muerto, pasosMuerto } from '../nucleo/sim/danio.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { hundirse, type Hundido } from './agua.ts';
import type { Tablero } from '../nucleo/pistas.ts';
import { MUERTE, PARPADEO, SOBRE_PUENTE, VUELO_ESCALA, VUELO_REFERENCIA_PASOS } from './ajustes.ts';

export interface CuerpoCarro {
  /** Ms desde que murió, o `null` si sigue vivo. */
  readonly t: number | null;
  /** Lo que ha caído por un abismo, de 0 a 1. */
  readonly caida: number;
  /** Lo que le falta para estallar: 0, nada a la vista; 1, ya ha estallado. */
  readonly mecha: number;
  /** Cómo se hunde, si ha caído al agua. */
  readonly agua: Hundido | null;
  /** Lo que lo ha arrastrado hacia el centro del hueco, de 0 a 1. */
  readonly alCentro: number;
  /** Lo que sube, volando o al cruzar un puente por encima: 1, lo más alto de un salto largo. */
  readonly alza: number;
  readonly visible: boolean;
  /** Parpadea en blanco antes de estallar. */
  readonly blanco: boolean;
  readonly opacidad: number;
  /** Lo que se suma a su giro, en radianes. */
  readonly giro: number;
  /** Lo que crece o encoge. */
  readonly talla: number;
}

/** Lo que se ha subido a un puente, de 0 a 1, con su centro en ese punto de la pista, en px. */
export function subido(tablero: Tablero, { x, y }: { readonly x: number; readonly y: number }): number {
  const { desde, hasta } = SOBRE_PUENTE;
  const lejos = Math.abs((tablero === 'H' ? x : y) - PISTA / 2);
  const v = Math.min(1, Math.max(0, (desde - lejos) / (desde - hasta)));
  return v * v * (3 - 2 * v);
}

/**
 * `alfa`: entre el paso anterior y este, de 0 a 1. `hueco`: por dónde cae, si ha muerto en uno; si no, lo ha destruido un golpe. `sobre`: lo que se ha
 * subido a un puente, de 0 a 1. `quieto`: movimiento reducido.
 */
export function cuerpoCarro(estado: SoloLectura<EstadoSim>, alfa: number, { hueco, sobre = 0, quieto }: { readonly hueco: 'agua' | 'otro' | null; readonly sobre?: number; readonly quieto: boolean }): CuerpoCarro {
  const { vuelo, paso, fin } = estado;
  const lleva = pasosMuerto(estado);
  const t = lleva === null ? null : Math.max(0, lleva - 1 + alfa) * PASO_MS;
  const agua = hueco === 'agua' ? hundirse(t!, quieto) : null;
  const caida = hueco === 'otro' ? Math.min(1, t! / MUERTE.caidaMs) : 0;
  const mecha = t !== null && !hueco ? Math.min(1, t / MUERTE.estallaMs) : 0;
  const altura = vuelo ? Math.sin(Math.PI * Math.min(1, (paso - 1 + alfa - vuelo.inicio) / vuelo.duracion)) : 0;
  const alza = vuelo ? Math.max(0, altura) * Math.min(1, vuelo.duracion / VUELO_REFERENCIA_PASOS) : SOBRE_PUENTE.alza * sobre;
  // Tras el golpe de un jefe parpadea mientras no pueden volver a dárselo.
  const invencible = (estado.invencibleHasta - paso) * PASO_MS;
  const parpadea = invencible > 0 && !muerto(estado) && !fin && Math.floor(invencible / PARPADEO.ms) % 2 === 1;
  return {
    t,
    caida,
    mecha,
    agua,
    alCentro: agua ? agua.alCentro : 1 - (1 - caida) ** 2,
    alza,
    visible: mecha < 1 && caida < 1 && agua?.opacidad !== 0,
    blanco: mecha > 0 && Math.floor(mecha * 8) % 2 === 1,
    opacidad: parpadea ? PARPADEO.opacidad : (agua?.opacidad ?? 1),
    giro: 2 * Math.PI * MUERTE.vueltas * caida ** 1.5 + (agua?.giro ?? 0),
    talla: (1 + VUELO_ESCALA * alza) * (1 - caida ** 1.7) * (1 + 0.35 * mecha ** 2) * (agua?.escala ?? 1),
  };
}
