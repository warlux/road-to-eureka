// Atributos de cada vehículo (plan, 6.1). Cada vehículo es una fila de datos.
import { VELOCIDAD_CARRO } from './constantes.ts';

export interface Vehiculo {
  readonly id: string;
  readonly energiaMax: number;
  /** Las que lleva puestas. No puede llevar más: no hay repuestos. */
  readonly llantas: number;
  readonly potenciaSalto: number;
  /** En px/s. */
  readonly velocidad: number;
  /** Sin efecto hasta la etapa 2. */
  readonly coraza: number;
  /** Sin efecto hasta la etapa 2. */
  readonly estabilizadores: number;
}

export const VEHICULO_V1: Vehiculo = {
  id: 'v1',
  energiaMax: 3,
  llantas: 4,
  potenciaSalto: 0,
  velocidad: VELOCIDAD_CARRO,
  coraza: 0,
  estabilizadores: 0,
};
