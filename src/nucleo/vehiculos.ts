// Lo que tiene un coche dentro de un nivel, ya con sus mejoras (plan, 6.1; plan de la etapa 2, 3.1). El catálogo está en `coches.ts`.
import { VELOCIDAD_CARRO } from './constantes.ts';

/** De qué es un golpe. */
export type TipoDanio = 'choque' | 'explosion' | 'fuego' | 'hielo' | 'laser';
/** Al láser no se resiste nadie: si no, un coche haría fácil a un jefe. */
export type Resistencia = Exclude<TipoDanio, 'laser'>;
export const RESISTENCIAS: readonly Resistencia[] = ['choque', 'explosion', 'fuego', 'hielo'];

export interface Vehiculo {
  readonly id: string;
  readonly energiaMax: number;
  /** Las que lleva puestas. No puede llevar más: no hay repuestos. */
  readonly llantas: number;
  readonly potenciaSalto: number;
  /** En px/s. */
  readonly velocidad: number;
  /** Piezas de coraza que puede llevar. Se gastan antes que la energía y no vuelven solas. */
  readonly corazaMax: number;
  /** Cada una quita una unidad a los golpes de su tipo. */
  readonly resistencias: readonly Resistencia[];
  /** Cuántos items de cada clase caben. Todavía no limita nada (T10.3). */
  readonly maletero: number;
}

/** El coche inicial, que es el de v1. */
export const VEHICULO_V1: Vehiculo = {
  id: 'inicial',
  energiaMax: 3,
  llantas: 4,
  potenciaSalto: 0,
  velocidad: VELOCIDAD_CARRO,
  corazaMax: 0,
  resistencias: [],
  maletero: 3,
};
