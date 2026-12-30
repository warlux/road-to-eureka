// Ayudas para armar niveles pequeños y para leer los de v1, que no cambian.
import { convertirNivel } from '../herramientas/niveles-v1.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import v1 from '../referencia/niveles.json';

type Extra = Partial<PistaNivel>;

export const pista = (x: number, y: number, brazos: string, extra: Extra = {}): PistaNivel => ({
  x,
  y,
  bloque: '1',
  tipo: 'pista',
  brazos: LADOS.filter((l) => brazos.includes(l)),
  flechas: [],
  ...extra,
});
export const tunel = (x: number, y: number, item?: PistaNivel['item'], extra: Extra = {}): PistaNivel =>
  pista(x, y, 'EO', { tipo: 'tunel', ...(item && { item }), ...extra });
export const eureka = (x: number, y: number, extra: Extra = {}): PistaNivel[] => [
  tunel(x, y, 'tunelMeta', extra),
  tunel(x + 1, y, 'pasarNivel', extra),
  tunel(x + 2, y, 'tunelSalida', extra),
];
export const nivel = (pistas: PistaNivel[], extra: Partial<Nivel> = {}): Nivel => ({
  id: 'caso',
  ancho: 20,
  alto: 20,
  inicio: { x: 0, y: 0 },
  pistas,
  ...extra,
});

/** El mismo nivel sin jefes, para probar solo el laberinto. */
export const sinJefes = (n: Nivel): Nivel => ({ ...n, pistas: n.pistas.map((p) => (p.item === 'jefe1' ? { ...p, item: undefined } : p)) });

/** Nivel de v1 convertido al vuelo. */
export const original = (id: string): Nivel => convertirNivel(v1.niveles.find((n) => n.idNivel === id)!);
