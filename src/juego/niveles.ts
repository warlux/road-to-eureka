// Niveles que se publican: los del mapa del mundo. Los de desarrollo solo los conoce `desarrollo.ts`.
import n0 from '../datos/niveles/n0.json';
import n1 from '../datos/niveles/n1.json';
import overworld from '../datos/overworld.json';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { leerOverworld } from '../nucleo/overworld.ts';

export const MUNDO = leerOverworld(overworld);
export const NIVELES: ReadonlyMap<string, Nivel> = new Map([n0, n1].map(leerNivel).map((n) => [n.id, n]));
