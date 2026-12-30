// Bloques en el editor (plan, T7.4): colores, relleno y el siguiente libre. Sin DOM.
import type { Casilla, PistaNivel } from '../nucleo/nivel.ts';
import { OPUESTO, VECINO } from '../nucleo/pistas.ts';
import { clave } from './comandos.ts';
import type { En } from './sellos.ts';

/**
 * Claros, para que se vean encima los objetos, las flechas y los bordes. El primero es el amarillo del juego. Los seguidos se
 * parecen poco, porque los bloques vecinos suelen tener números seguidos.
 */
export const COLORES_BLOQUE: readonly string[] = [
  '#fef200', '#7fc8ff', '#ff9ec4', '#8ee88a', '#ffb45e', '#bda6ff', '#5fe3d0', '#ff7d7d', '#d3e86a', '#b8c7d9', '#e8c39a', '#ea7bf5',
];

const NUMERO = /^\d{1,9}$/;

/** Color preferido de un bloque: el que le toca si ningún vecino lo lleva ya. */
const preferido = (bloque: string): number => (NUMERO.test(bloque) ? Number(bloque) : [...bloque].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7)) % COLORES_BLOQUE.length;

/** Un color por bloque, distinto del de los que tiene al lado. Depende lo menos posible del resto: al editar, casi nada cambia de color. */
export function coloresDe(pistas: readonly PistaNivel[]): ReadonlyMap<string, string> {
  const de = new Map(pistas.map((p) => [clave(p), p.bloque]));
  const vecinos = new Map<string, Set<string>>();
  for (const { x, y, bloque } of pistas) {
    if (!vecinos.has(bloque)) vecinos.set(bloque, new Set());
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        const otro = de.get(clave({ x: x + dx, y: y + dy }));
        if (otro !== undefined && otro !== bloque) vecinos.get(bloque)!.add(otro);
      }
    }
  }
  const elegido = new Map<string, number>();
  const enOrden = [...vecinos.keys()].sort((a, b) => a.length - b.length || (a < b ? -1 : 1)); // los números, de menor a mayor
  for (const bloque of enOrden) {
    const usados = new Set([...vecinos.get(bloque)!].map((v) => elegido.get(v)));
    const primero = preferido(bloque);
    const opciones = COLORES_BLOQUE.map((_, i) => (primero + i) % COLORES_BLOQUE.length);
    elegido.set(bloque, opciones.find((i) => !usados.has(i)) ?? primero);
  }
  return new Map([...elegido].map(([bloque, i]) => [bloque, COLORES_BLOQUE[i]!]));
}

/** El menor número, desde 1, que no lleva ninguna pista. */
export function siguienteLibre(pistas: readonly PistaNivel[]): string {
  const usados = new Set(pistas.map((p) => p.bloque));
  let n = 1;
  while (usados.has(String(n))) n++;
  return String(n);
}

/** Pistas del mismo bloque a las que se llega desde esta sin salir de él, pasando por brazos que enlazan. */
export function trozo(en: En, desde: Casilla): Casilla[] {
  const primera = en(desde);
  if (!primera) return [];
  const vistas = new Map([[clave(primera), primera]]);
  for (const p of vistas.values()) {
    for (const l of p.brazos) {
      const q = en({ x: p.x + VECINO[l][0], y: p.y + VECINO[l][1] });
      if (q?.bloque === primera.bloque && q.brazos.includes(OPUESTO[l])) vistas.set(clave(q), q);
    }
  }
  return [...vistas.values()].map(({ x, y }) => ({ x, y }));
}

/** El número anterior o el siguiente, sin bajar de 0. Un bloque que no es un número no tiene ninguno. */
export const bloqueVecino = (bloque: string, paso: 1 | -1): string => (NUMERO.test(bloque) ? String(Math.max(0, Number(bloque) + paso)) : bloque);
