// Mapa del mundo y sus niveles, con `n0`, que solo se ve con `?dev`. Los demás de desarrollo solo los conoce `desarrollo.ts`.
// Los niveles son los archivos que existan para los nodos del mapa: guardar uno basta para jugarlo (`herramientas/plugin-niveles.ts`).
import textos from 'virtual:niveles/mapa';
import overworld from '../datos/overworld.json';
import type { Nivel } from '../nucleo/nivel.ts';
import { leerOverworld, segunNiveles, sinDesarrollo } from '../nucleo/overworld.ts';
import { nivelesDelMapa } from './nivelesDelMapa.ts';

const completo = leerOverworld(overworld);
const { niveles, rechazados } = nivelesDelMapa(completo, textos);
for (const [id, motivo] of rechazados) console.warn(`El nivel ${id} no se puede jugar: ${motivo}`);

export const NIVELES: ReadonlyMap<string, Nivel> = niveles;
/** Con todos sus nodos. */
export const MUNDO_DEV = segunNiveles(completo, (id) => NIVELES.has(id));
/** El que se juega. */
export const MUNDO = sinDesarrollo(MUNDO_DEV);
