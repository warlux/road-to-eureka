// Mapa del mundo y sus niveles, con `n0`, que solo se ve con `?dev`. Los demás de desarrollo solo los conoce `desarrollo.ts`.
import n0 from '../datos/niveles/n0.json';
import n1 from '../datos/niveles/n1.json';
import overworld from '../datos/overworld.json';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { leerOverworld, sinDesarrollo } from '../nucleo/overworld.ts';

/** Con todos sus nodos. */
export const MUNDO_DEV = leerOverworld(overworld);
/** El que se juega. */
export const MUNDO = sinDesarrollo(MUNDO_DEV);
export const NIVELES: ReadonlyMap<string, Nivel> = new Map([n0, n1].map(leerNivel).map((n) => [n.id, n]));
