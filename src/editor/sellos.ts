// Lo que se puede estampar en la rejilla: una pieza de la paleta o una parte copiada (plan, T7.2). Sin DOM.
import { esEntrada, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import { LADOS, OPUESTO, VECINO, type FormaPista } from '../nucleo/pistas.ts';
import { clave, dentro, esDeTunel, type Comando, type ItemNivel } from './comandos.ts';
import { enZona, type Medidas, type Zona } from './vista.ts';

export type Sello =
  /** Pistas nuevas en fila, de oeste a este. Sin `item`, se conserva el que hubiera. */
  | { readonly clase: 'pieza'; readonly partes: readonly { readonly forma: FormaPista; readonly item?: ItemNivel | null }[] }
  | { readonly clase: 'objeto'; readonly item: ItemNivel }
  | { readonly clase: 'inicio' }
  /** «Solo entrar» o una compuerta. Va en un brazo, no en una casilla: lo pone `limiteBajo` (trazo.ts). */
  | { readonly clase: 'limite'; readonly cual: Limite }
  | Recorte;

export type Limite = 'flechas' | 'compuertas';

/** Parte de un nivel, con las casillas contadas desde su esquina. */
export interface Recorte extends Medidas {
  readonly clase: 'recorte';
  readonly pistas: readonly PistaNivel[];
}

export type En = (c: Casilla) => PistaNivel | undefined;

export function medidas(sello: Sello): Medidas {
  if (sello.clase === 'recorte') return sello;
  return { ancho: sello.clase === 'pieza' ? sello.partes.length : 1, alto: 1 };
}

/** Casilla de la esquina del sello con el cursor en `cursor`: junto al borde se corre lo justo para caber (E9). `null` fuera de la rejilla. */
export function sitio(sello: Sello, nivel: Medidas, cursor: Casilla): Casilla | null {
  if (!dentro(nivel, cursor)) return null;
  const { ancho, alto } = medidas(sello);
  return { x: Math.max(0, Math.min(cursor.x, nivel.ancho - ancho)), y: Math.max(0, Math.min(cursor.y, nivel.alto - alto)) };
}

/**
 * Por qué no se puede poner ahí, o `null` si se puede. Un objeto necesita una pista, y no quita la entrada, la meta ni la salida
 * de un túnel. En el centro de un túnel con llave sí cabe: el juego lo recoge al pasar, aunque el techo lo tape.
 */
export function porQueNo(sello: Sello, en: En, donde: Casilla): string | null {
  if (sello.clase !== 'objeto') return null;
  const p = en(donde);
  if (!p) return 'Un objeto se pone sobre una pista.';
  return esDeTunel(p.item) ? 'Ahí no cabe un objeto: quitaría una parte del túnel.' : null;
}

/** Las tres casillas del túnel entero al que pertenece esta, o `null`. */
export function tunelEntero(en: En, { x, y }: Casilla): readonly Casilla[] | null {
  const esTunel = (c: Casilla): boolean => en(c)?.tipo === 'tunel';
  for (const x0 of [x, x - 1, x - 2]) {
    const tres = [0, 1, 2].map((i) => ({ x: x0 + i, y }));
    if (tres.every(esTunel) && esEntrada(en(tres[0]!)!.item)) return tres;
  }
  return null;
}

/** Estas pistas y las que falten de sus túneles: uno que está entre dos bloques se mueve, se copia y se borra entero. */
export function conTuneles(en: En, pistas: readonly PistaNivel[]): PistaNivel[] {
  const todas = new Map(pistas.map((p) => [clave(p), p]));
  for (const p of pistas) for (const c of tunelEntero(en, p) ?? []) todas.set(clave(c), en(c)!);
  return [...todas.values()];
}

/** Lo que queda de los túneles al poner otra cosa en `casillas`: se pusieron enteros y se van enteros. */
export function restosDeTunel(en: En, casillas: readonly Casilla[]): Comando[] {
  const tapadas = new Set(casillas.map(clave));
  const restos = casillas.flatMap((c) => tunelEntero(en, c) ?? []).filter((c) => !tapadas.has(clave(c)));
  return restos.length ? [{ tipo: 'borrar', casillas: restos }] : [];
}

/** `bloque`: el de las pistas nuevas. */
export function estampar(sello: Sello, donde: Casilla, bloque: string, en: En): Comando[] {
  switch (sello.clase) {
    case 'pieza':
      return [
        ...restosDeTunel(en, sello.partes.map((_, i) => ({ x: donde.x + i, y: donde.y }))),
        ...sello.partes.flatMap(({ forma, item }, i): Comando[] => {
          const casilla = { x: donde.x + i, y: donde.y };
          return [{ tipo: 'forma', casilla, forma, bloque }, ...(item === undefined ? [] : [{ tipo: 'cambiar', casillas: [casilla], cambios: { item } } as const])];
        }),
      ];
    case 'objeto':
      return [{ tipo: 'cambiar', casillas: [donde], cambios: { item: sello.item } }];
    case 'inicio':
      return [{ tipo: 'inicio', casilla: donde }];
    case 'limite':
      return [];
    case 'recorte': {
      const pistas = sello.pistas.map((p) => ({ ...p, x: donde.x + p.x, y: donde.y + p.y }));
      return [...restosDeTunel(en, pistas), { tipo: 'poner', pistas }];
    }
  }
}

/** Una pieza puesta junto a la punta de un camino se une a ella. Una punta es una pista normal con un solo brazo. */
export function unirPuntas(sello: Sello, donde: Casilla, en: En): Comando[] {
  if (sello.clase !== 'pieza') return [];
  const suyas = new Set(sello.partes.map((_, i) => clave({ x: donde.x + i, y: donde.y })));
  return sello.partes.flatMap(({ forma }, i) =>
    LADOS.flatMap((l): Comando[] => {
      const vecina = { x: donde.x + i + VECINO[l][0], y: donde.y + VECINO[l][1] };
      const p = en(vecina);
      if (!forma.brazos.includes(l) || suyas.has(clave(vecina)) || p?.tipo !== 'pista' || p.brazos.length !== 1 || p.brazos.includes(OPUESTO[l])) return [];
      return [{ tipo: 'cambiar', casillas: [vecina], cambios: { brazos: [...p.brazos, OPUESTO[l]] } }];
    }),
  );
}

/** `null` si en la zona no hay ninguna pista. */
export function copiar({ pistas }: Pick<Nivel, 'pistas'>, zona: Zona): Recorte | null {
  const copiadas = pistas.filter((p) => enZona(zona, p)).map((p) => ({ ...p, x: p.x - zona.x, y: p.y - zona.y }));
  return copiadas.length ? { clase: 'recorte', ancho: zona.ancho, alto: zona.alto, pistas: copiadas } : null;
}

/** El menor rectángulo que las abarca. */
export function zonaDe(casillas: readonly Casilla[]): Zona {
  const [xs, ys] = [casillas.map((c) => c.x), casillas.map((c) => c.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, ancho: Math.max(...xs) - x + 1, alto: Math.max(...ys) - y + 1 };
}

/** La zona, ensanchada para no partir ningún túnel: así se mueve, se copia y se borra entero. */
export function sinPartirTuneles(en: En, zona: Zona): Zona {
  let { x: x0 } = zona;
  let x1 = zona.x + zona.ancho - 1;
  for (let y = zona.y; y < zona.y + zona.alto; y++) {
    for (const x of [zona.x, zona.x + zona.ancho - 1]) {
      const tunel = tunelEntero(en, { x, y });
      if (!tunel) continue;
      x0 = Math.min(x0, tunel[0]!.x);
      x1 = Math.max(x1, tunel[2]!.x);
    }
  }
  const ancha = { ...zona, x: x0, ancho: x1 - x0 + 1 };
  return ancha.ancho === zona.ancho ? zona : sinPartirTuneles(en, ancha); // al crecer puede tocar otro
}

/** Corre unas pistas, y el inicio si está en una de esas casillas. Sustituye a lo que hubiera donde llegan; lo demás no se toca. */
export function mover({ inicio }: Nivel, casillas: readonly Casilla[], { x: dx, y: dy }: Casilla, en: En): Comando[] {
  const suyas = new Set(casillas.map(clave));
  const pistas = casillas.flatMap((c) => en(c) ?? []).map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  const quedan: En = (c) => (suyas.has(clave(c)) ? undefined : en(c));
  return [
    { tipo: 'borrar', casillas },
    ...restosDeTunel(quedan, pistas),
    { tipo: 'poner', pistas },
    ...(inicio && suyas.has(clave(inicio)) ? [{ tipo: 'inicio', casilla: { x: inicio.x + dx, y: inicio.y + dy } } as const] : []),
  ];
}

export type QueBorrar = 'objeto' | 'pista';

/** Lo primero que se borra de una casilla: su objeto y, si no lleva, la pista. */
export const queBorrar = (p: PistaNivel | undefined): QueBorrar => (p?.item && !esDeTunel(p.item) ? 'objeto' : 'pista');

/** Un túnel se pone entero y se borra entero. */
export function borrar(en: En, casilla: Casilla, que: QueBorrar): Comando[] {
  const p = en(casilla);
  if (!p) return [];
  if (que === 'objeto') return queBorrar(p) === 'objeto' ? [{ tipo: 'cambiar', casillas: [casilla], cambios: { item: null } }] : [];
  return [{ tipo: 'borrar', casillas: tunelEntero(en, casilla) ?? [casilla] }];
}
