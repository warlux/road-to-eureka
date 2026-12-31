// Qué se puede seleccionar y qué abarca (plan, 9.1 y T7.7). Sin DOM.
import type { ItemId } from '../nucleo/items.ts';
import { ejeDelCamino, esMuralla } from '../nucleo/muros.ts';
import type { Casilla, Nivel, PistaNivel } from '../nucleo/nivel.ts';
import { medidasMuro } from '../pintor/muro.ts';
import { clave, dentro, esDeTunel, type Comando } from './comandos.ts';
import { sinPartirTuneles, tunelEntero, type En } from './sellos.ts';
import { enZona, zonaEntre, type Zona } from './vista.ts';

export type Seleccion =
  | { readonly clase: 'objeto' | 'pista'; readonly casilla: Casilla }
  | { readonly clase: 'bloque'; readonly bloque: string }
  | { readonly clase: 'zona'; readonly zona: Zona };

/** Lo que mide un dibujo dentro de su casilla de 100: ahí dentro se pulsa el objeto, y fuera, su pista. */
const NORMAL = [44, 44] as const;

/** El cartel está plantado en una esquina, fuera del camino. */
const CARTEL = { x: 66, y: 0, w: 34, h: 32 } as const;

export function cajaObjeto(item: ItemId, p: Pick<PistaNivel, 'brazos'>): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  if (item === 'cartel') return CARTEL;
  const muro = esMuralla(item) && medidasMuro(item, ejeDelCamino(p));
  // Un muro es estrecho: se deja algo de aire para acertar.
  const [w, h] = muro ? [Math.max(muro.w, NORMAL[0]), Math.max(muro.h, NORMAL[1])] : NORMAL;
  return { x: (100 - w) / 2, y: (100 - h) / 2, w, h };
}

/** Qué hay justo en un punto, en casillas y con decimales. Las partes de un túnel no son objetos: son el túnel. */
export function loQueHay(en: En, punto: Casilla): { readonly clase: 'objeto' | 'pista' | 'hueco'; readonly casilla: Casilla } {
  const casilla = { x: Math.floor(punto.x), y: Math.floor(punto.y) };
  const p = en(casilla);
  if (!p) return { clase: 'hueco', casilla };
  if (!p.item || esDeTunel(p.item)) return { clase: 'pista', casilla };
  const { x, y, w, h } = cajaObjeto(p.item, p);
  const [dx, dy] = [(punto.x - casilla.x) * 100, (punto.y - casilla.y) * 100];
  return { clase: dx >= x && dx <= x + w && dy >= y && dy <= y + h ? 'objeto' : 'pista', casilla };
}

/** Pistas que abarca. La de un objeto, la suya; la de un túnel, las tres. */
export function pistasDe(s: Seleccion, { pistas }: Nivel, en: En): PistaNivel[] {
  switch (s.clase) {
    case 'objeto': return [en(s.casilla) ?? []].flat();
    case 'pista': return (tunelEntero(en, s.casilla) ?? [s.casilla]).flatMap((c) => en(c) ?? []);
    case 'bloque': return pistas.filter((p) => p.bloque === s.bloque);
    case 'zona': return pistas.filter((p) => enZona(s.zona, p));
  }
}

export const contiene = (s: Seleccion, nivel: Nivel, en: En, c: Casilla): boolean =>
  s.clase === 'zona' ? enZona(s.zona, c) : pistasDe(s, nivel, en).some((p) => p.x === c.x && p.y === c.y);

/** Tras un cambio del nivel: sigue a lo suyo si se ha corrido, y desaparece si ya no está. */
export function revisar(s: Seleccion, nivel: Nivel, en: En, corrido: Casilla): Seleccion | null {
  const correr = ({ x, y }: Casilla): Casilla => ({ x: x + corrido.x, y: y + corrido.y });
  switch (s.clase) {
    case 'bloque': return nivel.pistas.some((p) => p.bloque === s.bloque) ? s : null;
    case 'zona': {
      const { x, y, ancho, alto } = s.zona;
      const zona = zonaEntre(correr({ x, y }), correr({ x: x + ancho - 1, y: y + alto - 1 }), nivel);
      return zona && { clase: 'zona', zona };
    }
    default: {
      const casilla = correr(s.casilla);
      const p = dentro(nivel, casilla) ? en(casilla) : undefined;
      if (!p) return null;
      return { clase: s.clase === 'objeto' && p.item && !esDeTunel(p.item) ? 'objeto' : 'pista', casilla };
    }
  }
}

/** Rectángulo de casillas, sin partir túneles. Una sola casilla con pista es esa pista. */
export function seleccionarZona(a: Casilla, b: Casilla, nivel: Nivel, en: En): Seleccion | null {
  const zona = zonaEntre(a, b, nivel);
  if (!zona) return null;
  if (zona.ancho * zona.alto === 1 && en(zona)) return { clase: 'pista', casilla: { x: zona.x, y: zona.y } };
  return { clase: 'zona', zona: sinPartirTuneles(en, zona) };
}

/** Hasta dónde se puede llevar, en casillas, sin que nada se salga de la rejilla. */
export function tope(casillas: readonly Casilla[], { ancho, alto }: Pick<Nivel, 'ancho' | 'alto'>, dx: number, dy: number): Casilla {
  const [xs, ys] = [casillas.map((c) => c.x), casillas.map((c) => c.y)];
  const entre = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v)) + 0;
  return { x: entre(dx, -Math.min(...xs), ancho - 1 - Math.max(...xs)), y: entre(dy, -Math.min(...ys), alto - 1 - Math.max(...ys)) };
}

/** Lleva un objeto, con su secreto, a otra pista. Si allí había otro, se cambian el sitio: no se pierde ninguno. */
export function moverObjeto(en: En, de: Casilla, a: Casilla): Comando[] {
  const [p, q] = [en(de), en(a)];
  if (!p?.item || !q || clave(de) === clave(a) || esDeTunel(p.item) || esDeTunel(q.item)) return [];
  const llevar = (donde: Casilla, { item, itemSecreto, texto }: PistaNivel): Comando => ({
    tipo: 'cambiar',
    casillas: [donde],
    cambios: { item: item && item !== 'abismo' ? item : null, itemSecreto: itemSecreto ?? false, texto: texto ?? null },
  });
  return [llevar(de, q), llevar(a, p)];
}

/** Bloques que tocan a este por un lado, con cuántas pistas tiene cada uno. Es con los que se suele querer unir. */
export function bloquesVecinos({ pistas }: Nivel, bloque: string): { readonly bloque: string; readonly pistas: number }[] {
  const de = new Map(pistas.map((p) => [clave(p), p.bloque]));
  const vecinos = new Set<string>();
  for (const { x, y, bloque: b } of pistas) {
    if (b !== bloque) continue;
    for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]] as const) {
      const otro = de.get(clave({ x: x + dx, y: y + dy }));
      if (otro !== undefined && otro !== bloque) vecinos.add(otro);
    }
  }
  return [...vecinos].sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((b) => ({ bloque: b, pistas: pistas.filter((p) => p.bloque === b).length }));
}

/** El valor que tienen todas, o `'varios'`. */
export function comun<T>(cosas: readonly PistaNivel[], de: (p: PistaNivel) => T): T | 'varios' {
  const [primera, ...resto] = cosas.map(de);
  return resto.every((v) => v === primera) ? primera! : 'varios';
}
