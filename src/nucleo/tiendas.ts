// Lo que se compra y se paga (etapa 2, 3.3 a 3.5): la tienda de items, el taller y la tienda de coches. Solo reglas y cuentas, sobre la partida.
// Cada compra devuelve la partida que queda, o la misma si no se puede: quien la pide pregunta antes por qué no.
import { siguienteAzar } from './azar.ts';
import { COCHES, cocheDe, precioMejora, PRECIO_REPARAR, type Coche, type Mejora } from './coches.ts';
import { EN_MALETERO, type Mercancia } from './items.ts';
import { alcanzables, type Completados, type Overworld } from './overworld.ts';
import { cocheNuevo, usarCoche, vehiculoDe, type Existencias, type Partida } from './partida.ts';

export const PRECIO_ITEM: Readonly<Record<Mercancia, number>> = { salto: 10_000, escudo: 20_000, sierra: 30_000, tnt: 30_000, permiso: 50_000 };
/** En el orden en que se enseña. */
export const MERCANCIAS: readonly Mercancia[] = [...EN_MALETERO, 'permiso'];
/** Lo que trae la primera tienda de items al principio. No se repone. */
const AL_ABRIR: Existencias = { salto: 3, escudo: 2, sierra: 1, tnt: 2 };

/** Por qué no se puede comprar algo. */
export type NoSeVende = 'agotado' | 'noCabe' | 'noAlcanza' | 'yaEsTuyo' | 'faltaPieza' | 'tapado';

const pagar = (partida: Partida, precio: number): Partida => ({ ...partida, dinero: partida.dinero - precio });

// ---------- Tienda de items ----------

/** Lo que le queda a una tienda, por su nodo del mapa. */
export const existenciasDe = ({ existencias }: Partida, tienda: string): Existencias => (Object.hasOwn(existencias, tienda) ? existencias[tienda]! : AL_ABRIR);

/** Cuántos se tienen, y cuántos caben. Los permisos no ocupan sitio. */
export const tieneDe = (partida: Partida, item: Mercancia): { readonly lleva: number; readonly cabe: number } =>
  item === 'permiso' ? { lleva: partida.permisos, cabe: Infinity } : { lleva: partida.bolsa[item], cabe: vehiculoDe(partida).maletero };

export function porQueNoItem(partida: Partida, tienda: string, item: Mercancia): NoSeVende | null {
  if (!existenciasDe(partida, tienda)[item]) return 'agotado';
  const { lleva, cabe } = tieneDe(partida, item);
  if (lleva >= cabe) return 'noCabe';
  return partida.dinero < PRECIO_ITEM[item] ? 'noAlcanza' : null;
}

export function comprarItem(partida: Partida, tienda: string, item: Mercancia): Partida {
  if (porQueNoItem(partida, tienda, item)) return partida;
  const hay = existenciasDe(partida, tienda);
  const pagada = { ...pagar(partida, PRECIO_ITEM[item]), existencias: { ...partida.existencias, [tienda]: { ...hay, [item]: hay[item]! - 1 } } };
  return item === 'permiso' ? { ...pagada, permisos: partida.permisos + 1 } : { ...pagada, bolsa: { ...partida.bolsa, [item]: partida.bolsa[item] + 1 } };
}

// ---------- Mercancía nueva ----------

/** De cada 100, cuántas veces llega cada cosa. */
const REPARTO: Readonly<Record<Mercancia, number>> = { salto: 39, escudo: 24, tnt: 19, sierra: 14, permiso: 4 };

/** El mismo número para el mismo texto. */
const semillaDe = (texto: string): number => [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/**
 * Al completar un nivel por primera vez llegan 1 o 2 cosas a una tienda de items a la que ya se podía ir: a la que se acaba de abrir, no.
 * Sale de la propia partida, y se guarda con ella: cerrar y abrir el juego no cambia lo que ha tocado. `antes`: los niveles completados hasta
 * entonces.
 */
export function llegaMercancia(partida: Partida, mundo: Overworld, nivel: string, antes: Completados): { readonly partida: Partida; readonly tienda: string | null } {
  const abiertas = alcanzables(mundo, antes);
  const tiendas = mundo.nodos.filter((n) => n.lugar === 'items' && abiertas.has(n.id));
  if (!tiendas.length || antes.includes(nivel)) return { partida, tienda: null };
  const serie = { azar: semillaDe([nivel, ...antes, partida.dinero].join()) };
  const entre = (n: number): number => Math.floor(siguienteAzar(serie) * n);
  const { id } = tiendas[entre(tiendas.length)]!;
  const hay = { ...existenciasDe(partida, id) };
  for (let quedan = 1 + entre(2); quedan > 0; quedan--) {
    let suerte = entre(100);
    const item = MERCANCIAS.find((m) => (suerte -= REPARTO[m]) < 0)!;
    hay[item] = (hay[item] ?? 0) + 1;
  }
  return { partida: { ...partida, existencias: { ...partida.existencias, [id]: hay }, novedades: [...new Set([...partida.novedades, id])] }, tienda: id };
}

/** Ya se ha visto lo que trajo. */
export const verMercancia = (partida: Partida, tienda: string): Partida => (partida.novedades.includes(tienda) ? { ...partida, novedades: partida.novedades.filter((t) => t !== tienda) } : partida);

// ---------- Taller ----------

/** Las piezas de coraza que le faltan al coche que se lleva. */
export const piezasQueFaltan = (partida: Partida): number => Math.max(0, vehiculoDe(partida).corazaMax - partida.coches[partida.coche]!.coraza);

/** Repara el coche que se lleva, entero o hasta donde llegue el dinero. */
export function reparar(partida: Partida, piezas = piezasQueFaltan(partida)): Partida {
  const n = Math.min(piezas, piezasQueFaltan(partida), Math.floor(partida.dinero / PRECIO_REPARAR));
  if (n <= 0) return partida;
  const suyo = partida.coches[partida.coche]!;
  return { ...pagar(partida, n * PRECIO_REPARAR), coches: { ...partida.coches, [partida.coche]: { ...suyo, coraza: suyo.coraza + n } } };
}

/** Lo que cuesta la siguiente mejora de esa clase para el coche que se lleva. `null` si no admite más. */
export const precioDeMejorar = ({ coche, coches }: Partida, mejora: Mejora): number | null => precioMejora(cocheDe(coche)!, coches[coche]!.mejoras, mejora);

export function mejorar(partida: Partida, mejora: Mejora): Partida {
  const precio = precioDeMejorar(partida, mejora);
  if (precio === null || partida.dinero < precio) return partida;
  const suyo = partida.coches[partida.coche]!;
  // Una pieza más de coraza se pone puesta, no hueca. Las que ya faltaban siguen faltando.
  const nuevo = { ...suyo, coraza: suyo.coraza + (mejora === 'coraza' ? 1 : 0), mejoras: { ...suyo.mejoras, [mejora]: suyo.mejoras[mejora] + 1 } };
  return { ...pagar(partida, precio), coches: { ...partida.coches, [partida.coche]: nuevo } };
}

// ---------- Tienda de coches ----------

/** Los que se venden, en su orden. */
export const EN_VENTA: readonly Coche[] = COCHES.filter((c) => c.precio > 0).sort((a, b) => a.puesto - b.puesto);

export const tieneCoche = ({ coches }: Partida, id: string): boolean => Object.hasOwn(coches, id);
/** Ha encontrado su pieza única, o no la pide. */
export const tienePieza = ({ piezas }: Partida, { pieza, deFabrica }: Coche): boolean => pieza === null || piezas.includes(deFabrica.id);

/** Sin su lona: no pide pieza, o ya se le ha entregado. */
export const estaDestapado = (partida: Partida, coche: Coche): boolean =>
  coche.pieza === null || partida.destapados.includes(coche.deFabrica.id) || tieneCoche(partida, coche.deFabrica.id);

/** Entrega en la tienda la pieza de ese coche. Desde entonces se sabe todo de él, y se puede comprar. */
export const entregarPieza = (partida: Partida, coche: Coche): Partida =>
  (estaDestapado(partida, coche) || !tienePieza(partida, coche) ? partida : { ...partida, destapados: [...partida.destapados, coche.deFabrica.id] });

export function porQueNoCoche(partida: Partida, coche: Coche): NoSeVende | null {
  if (tieneCoche(partida, coche.deFabrica.id)) return 'yaEsTuyo';
  if (!estaDestapado(partida, coche)) return tienePieza(partida, coche) ? 'tapado' : 'faltaPieza';
  return partida.dinero < coche.precio ? 'noAlcanza' : null;
}

/** Se compra y se sale conduciéndolo. El de antes sigue siendo suyo, con lo que no haya cabido en el nuevo. */
export function comprarCoche(partida: Partida, coche: Coche): Partida {
  if (porQueNoCoche(partida, coche)) return partida;
  const { id } = coche.deFabrica;
  return usarCoche({ ...pagar(partida, coche.precio), coches: { ...partida.coches, [id]: cocheNuevo(id) } }, id);
}
