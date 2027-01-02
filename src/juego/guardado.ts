// Guarda y lee la partida (plan, 6.6 y T6.3; plan de la etapa 2, T10.4). Sin DOM: recibe el almacén. Nada de lo que haya guardado impide arrancar.
import { COCHES, MEJORAS, SIN_MEJORAS, type Mejora } from '../nucleo/coches.ts';
import type { ItemContable } from '../nucleo/items.ts';
import { alcanzables, type Overworld } from '../nucleo/overworld.ts';
import { LADOS } from '../nucleo/pistas.ts';
import { garajeInicial, partidaNueva, type CochePropio, type Cuantos, type Existencias, type Garaje, type Huella, type Partida } from '../nucleo/partida.ts';

export const CLAVE_PARTIDA = 'partida';
/** La del modo de desarrollo, para no mezclarla con la de jugar. */
export const CLAVE_PARTIDA_DEV = 'partida:dev';
/** Copia de lo último que no se pudo leer y se ha sobrescrito, por si se puede rescatar. */
export const claveIlegible = (clave: string): string => `${clave}:ilegible`;
/** Sube si cambia lo que significan los datos; si solo se añaden, los que falten valen lo que en una partida nueva. Una versión que no se conoce no se lee ni se da por buena. */
export const VERSION_PARTIDA = 1;

export type Lectura = { readonly estado: 'ninguna' | 'ilegible' } | { readonly estado: 'valida'; readonly partida: Partida };

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const esCantidad = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every((t) => typeof t === 'string');

export const escribirPartida = (partida: Partida): string => JSON.stringify({ version: VERSION_PARTIDA, ...partida });

/** Cantidades de las que se conoce el nombre. `null` si alguna no es una cantidad. */
function leerCuantos(datos: unknown, conocidos: readonly string[]): Cuantos | null {
  if (!esObjeto(datos)) return null;
  const leidos = Object.entries(datos).filter(([item]) => conocidos.includes(item));
  return leidos.every(([, n]) => esCantidad(n)) ? Object.fromEntries(leidos) : null;
}

/** Cómo se dejó un nivel, entero y sin nada raro. */
const esHuella = (v: unknown): v is Huella =>
  esObjeto(v) && esObjeto(v.gastado) && Object.values(v.gastado).every((g) => g === 'usado' || g === 'destruido') && sonTextos(v.zonas) && sonTextos(v.puentes) && sonTextos(v.huecos)
  && Array.isArray(v.vencidos) && v.vencidos.every((j) => esObjeto(j) && typeof j.casa === 'string' && Number.isFinite(j.x) && Number.isFinite(j.y) && LADOS.some((l) => l === j.mira));

/** Lo que tiene que ver con los coches (etapa 2). Lo que falta, porque la partida es de antes, es lo de una nueva. `null` si no se entiende. */
function leerGaraje(datos: Objeto, items: readonly string[]): Garaje | null {
  const nuevo = garajeInicial();
  const { coche = nuevo.coche, coches = nuevo.coches, piezas = nuevo.piezas, destapados = nuevo.destapados, taller = {}, existencias = nuevo.existencias, novedades = nuevo.novedades, visitados = nuevo.visitados, permisos = nuevo.permisos, huellas = nuevo.huellas } = datos;
  if (typeof coche !== 'string' || !esObjeto(coches) || !sonTextos(piezas) || !sonTextos(destapados) || !sonTextos(novedades) || !sonTextos(visitados) || !esObjeto(existencias) || !esCantidad(permisos) || !esObjeto(huellas) || !Object.values(huellas).every(esHuella)) return null;
  const enTaller = leerCuantos(taller, items);
  const tiendas = Object.entries(existencias).map(([tienda, hay]) => [tienda, leerCuantos(hay, [...items, 'permiso'])] as const);
  if (!enTaller || tiendas.some(([, hay]) => !hay)) return null;
  // Un coche que ya no está en el catálogo se olvida.
  const propios: Record<string, CochePropio> = { ...nuevo.coches };
  for (const { deFabrica: { id } } of COCHES) {
    if (!Object.hasOwn(coches, id)) continue;
    const suyo = coches[id];
    if (!esObjeto(suyo) || !esCantidad(suyo.coraza) || !esObjeto(suyo.mejoras)) return null;
    const guarda = leerCuantos(suyo.guarda ?? {}, items);
    if (!guarda) return null;
    const puestas = suyo.mejoras;
    const mejoras: Record<Mejora, number> = { ...SIN_MEJORAS };
    for (const m of MEJORAS) {
      const n = puestas[m] ?? 0;
      if (!esCantidad(n)) return null;
      mejoras[m] = n;
    }
    propios[id] = { coraza: suyo.coraza, mejoras, ...(Object.keys(guarda).length > 0 && { guarda }) };
  }
  const suCoche = Object.hasOwn(propios, coche) ? coche : nuevo.coche;
  if (Object.keys(enTaller).length) {
    // Antes, lo que no cabía se quedaba en el taller. Ahora espera en otro de sus coches.
    const otro = Object.keys(propios).find((id) => id !== suCoche) ?? suCoche;
    propios[otro] = { ...propios[otro]!, guarda: enTaller };
  }
  return {
    coche: suCoche,
    coches: propios,
    piezas: [...new Set(piezas)],
    destapados: [...new Set(destapados)],
    existencias: Object.fromEntries(tiendas) as Record<string, Existencias>,
    novedades: [...new Set(novedades)],
    visitados: [...new Set(visitados)],
    permisos,
    huellas: huellas as Record<string, Huella>,
  };
}

/** `texto`: lo que hay en el almacén, o `null` si no hay nada. */
export function leerPartida(texto: string | null, mundo: Overworld): Lectura {
  if (texto === null) return { estado: 'ninguna' };
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { estado: 'ilegible' };
  }
  if (!esObjeto(datos) || datos.version !== VERSION_PARTIDA) return { estado: 'ilegible' };
  const { nodo, vidas, dinero, bolsa, completados, secretos } = datos;
  if (!esCantidad(vidas) || !esCantidad(dinero) || !esObjeto(bolsa) || !sonTextos(completados) || !esObjeto(secretos)) return { estado: 'ilegible' };
  if (!Object.values(secretos).every(sonTextos)) return { estado: 'ilegible' };

  const nueva = partidaNueva(mundo.inicio);
  const leida = { ...nueva.bolsa };
  for (const item of Object.keys(leida) as ItemContable[]) {
    const n = bolsa[item];
    if (n === undefined) continue; // un item que aún no existía al guardar
    if (!esCantidad(n)) return { estado: 'ilegible' };
    leida[item] = n;
  }
  const garaje = leerGaraje(datos, Object.keys(leida));
  if (!garaje) return { estado: 'ilegible' };
  const unicos = (lista: readonly string[]): string[] => [...new Set(lista)];
  const hechos = unicos(completados);
  return {
    estado: 'valida',
    partida: {
      // Si el mapa ha cambiado y ya no se llega hasta ahí, se vuelve al inicio con todo lo demás.
      nodo: typeof nodo === 'string' && alcanzables(mundo, hechos).has(nodo) ? nodo : nueva.nodo,
      vidas,
      dinero,
      bolsa: leida,
      completados: hechos,
      secretos: Object.fromEntries(Object.entries(secretos as Record<string, string[]>).map(([nivel, casillas]) => [nivel, unicos(casillas)])),
      ...garaje,
    },
  };
}

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class Guardado {
  readonly #almacen: () => Almacen;
  readonly #mundo: Overworld;
  readonly #clave: string;
  /** Lo último que no se ha podido guardar: mientras no se cierre la página, sigue valiendo. */
  #pendiente: Partida | null = null;

  /** `almacen`: una función, porque con el almacén bloqueado hasta pedirlo falla. */
  constructor(almacen: () => Almacen, mundo: Overworld, clave = CLAVE_PARTIDA) {
    this.#clave = clave;
    this.#almacen = almacen;
    this.#mundo = mundo;
  }

  /** La última vez no se pudo guardar. */
  get falla(): boolean {
    return this.#pendiente !== null;
  }

  leer(): Lectura {
    if (this.#pendiente) return { estado: 'valida', partida: this.#pendiente };
    try {
      return leerPartida(this.#almacen().getItem(this.#clave), this.#mundo);
    } catch {
      return { estado: 'ninguna' };
    }
  }

  /** La partida ha terminado: no queda nada de ella. */
  borrar(): void {
    this.#pendiente = null;
    try {
      this.#almacen().removeItem(this.#clave);
    } catch {
      // Bloqueado: tampoco se había podido guardar.
    }
  }

  /** `false` si no se ha podido: el juego sigue con ella en memoria. */
  guardar(partida: Partida): boolean {
    try {
      const almacen = this.#almacen();
      const antes = almacen.getItem(this.#clave);
      if (antes !== null && leerPartida(antes, this.#mundo).estado === 'ilegible') almacen.setItem(claveIlegible(this.#clave), antes);
      almacen.setItem(this.#clave, escribirPartida(partida));
      this.#pendiente = null;
    } catch {
      this.#pendiente = partida;
    }
    return !this.falla;
  }
}
