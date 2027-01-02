// Lo que se conserva de un nivel a otro (plan, 6.6; plan de la etapa 2, 3): progreso, bolsa, vidas, coches y sitio en el mapa. Son datos planos.
// Cada función devuelve una partida nueva; quien la guarda decide cuándo (`src/juego/guardado.ts`).
import { COCHE_INICIAL, cocheDe, COCHES, SIN_MEJORAS, vehiculoCon, type Mejoras } from './coches.ts';
import { JEFE_CAJA, PISTA, VIDAS_INICIALES } from './constantes.ts';
import { EN_MALETERO, esArreglo, esDanino, ITEMS, seGana, type ItemContable, type ItemId, type Mercancia } from './items.ts';
import type { Casilla, Nivel } from './nivel.ts';
import { esHueco } from './pistas.ts';
import { jugadorInicial, type Antes, type EstadoSim, type Gastado, type Jugador, type SoloLectura, type Vencido } from './sim/estado.ts';
import type { Vehiculo } from './vehiculos.ts';

/** Un coche que se tiene. */
export interface CochePropio {
  /** Las piezas que le quedan. No vuelven solas: hay que repararlo. */
  readonly coraza: number;
  readonly mejoras: Mejoras;
  /** Lo que se quedó en su maletero al cambiarlo por otro con menos sitio (etapa 2, 3.2). Si falta, nada. Lo del coche que se lleva va en la `bolsa`. */
  readonly guarda?: Cuantos;
}

/** Cómo se dejó un nivel. Las pistas van por su casilla (`"9,24"`): así sigue valiendo si se edita. */
export interface Huella {
  /** Lo que se recogió, se activó o se rompió. */
  readonly gastado: Readonly<Record<string, Gastado>>;
  /** Bloques descubiertos, en su orden. */
  readonly zonas: readonly string[];
  /** Puentes rotos. */
  readonly puentes: readonly string[];
  /** Abismos y agua que se vieron al caer en ellos. */
  readonly huecos: readonly string[];
  /** Jefes vencidos: dónde estaban y dónde cayeron. */
  readonly vencidos: readonly (Omit<Vencido, 'casa'> & { readonly casa: string })[];
}

/** Cuántos hay de cada cosa. Lo que no está es que no hay. */
export type Cuantos = Readonly<Partial<Record<ItemContable, number>>>;
/** Lo que tiene a la venta una tienda de items. */
export type Existencias = Readonly<Partial<Record<Mercancia, number>>>;

export interface Partida {
  /** Nodo del mapa en el que está. */
  readonly nodo: string;
  readonly vidas: number;
  readonly dinero: number;
  readonly bolsa: Readonly<Record<ItemContable, number>>;
  /** Niveles completados, en orden. */
  readonly completados: readonly string[];
  /**
   * Secretos encontrados en cada nivel, por su clase y su casilla (`"pista 6,17"`, `"item 9,24"`): así siguen valiendo si se edita
   * el nivel. Las partidas de antes solo dicen la casilla (`"9,24"`), porque no podía tener más que uno.
   */
  readonly secretos: Readonly<Record<string, readonly string[]>>;
  /** El coche que se lleva: uno de `coches`. */
  readonly coche: string;
  /** Los que se tienen, por su `id` en el catálogo. El inicial está siempre. */
  readonly coches: Readonly<Record<string, CochePropio>>;
  /** Piezas únicas encontradas, cada una por el `id` del coche que la pide (etapa 2, 3.6). */
  readonly piezas: readonly string[];
  /** Coches a los que ya se les ha entregado su pieza en la tienda: hasta entonces siguen bajo su lona. */
  readonly destapados: readonly string[];
  /** Lo que le queda a cada tienda, por su nodo del mapa. La que no está tiene lo del principio (etapa 2, 3.5). */
  readonly existencias: Readonly<Record<string, Existencias>>;
  /** Tiendas a las que ha llegado algo que aún no se ha ido a ver. */
  readonly novedades: readonly string[];
  /** Tiendas y talleres del mapa a los que ya se ha llegado alguna vez. Los demás siguen con la puerta cerrada y sin nadie fuera (etapa 2, 4). */
  readonly visitados: readonly string[];
  /** Permisos de chatarrería (etapa 2, 3.8). */
  readonly permisos: number;
  /** Cómo se dejó cada nivel al completarlo. */
  readonly huellas: Readonly<Record<string, Huella>>;
}

/** Un coche recién comprado, con toda su coraza. */
export const cocheNuevo = (id: string): CochePropio => ({ coraza: cocheDe(id)!.deFabrica.corazaMax, mejoras: SIN_MEJORAS });

/** Lo de la partida que llega con la etapa 2. */
export type Garaje = Pick<Partida, 'coche' | 'coches' | 'piezas' | 'destapados' | 'existencias' | 'novedades' | 'visitados' | 'permisos' | 'huellas'>;
const INICIAL = COCHE_INICIAL.deFabrica.id;
/** El de quien empieza, y el de las partidas de antes de que hubiera coches. */
export const garajeInicial = (): Garaje =>
  ({ coche: INICIAL, coches: { [INICIAL]: cocheNuevo(INICIAL) }, piezas: [], destapados: [], existencias: {}, novedades: [], visitados: [], permisos: 0, huellas: {} });

export function partidaNueva(inicio: string): Partida {
  const { vidas, dinero, bolsa } = jugadorInicial();
  return { nodo: inicio, vidas, dinero, bolsa, completados: [], secretos: {}, ...garajeInicial() };
}

/** Tiene algo que se perdería al empezar otra. Haberse movido por el mapa no cuenta. */
export const haAvanzado = ({ vidas, dinero, bolsa, completados, secretos }: Partida): boolean =>
  completados.length > 0 || dinero > 0 || vidas !== VIDAS_INICIALES || Object.keys(secretos).length > 0 || Object.entries(bolsa).some(([item, n]) => item !== 'llanta' && n > 0);

/** El coche que se lleva, con sus mejoras. */
export const vehiculoDe = ({ coche, coches }: Pick<Partida, 'coche' | 'coches'>): Vehiculo => vehiculoCon(cocheDe(coche)!, coches[coche]!.mejoras);

/**
 * Como se entra a un nivel: con lo que se tiene, la energía llena, todas las llantas, ni una más, y la coraza que quede. Sin llaves negras:
 * cada una se queda en su nivel (etapa 2, E24).
 */
export function jugadorDe(partida: Partida): Jugador {
  const { vidas, dinero, bolsa, coche, coches } = partida;
  const vehiculo = vehiculoDe(partida);
  return { vehiculo, energia: vehiculo.energiaMax, coraza: Math.min(coches[coche]!.coraza, vehiculo.corazaMax), vidas, dinero, bolsa: { ...bolsa, llanta: vehiculo.llantas, llaveN: 0 } };
}

/** Cambia a otro de los que se tienen. Todo pasa a su maletero, con lo que ya guardara, y lo que no le quepa se queda en el de antes. */
export function usarCoche(partida: Partida, coche: string): Partida {
  const { coche: anterior, coches } = partida;
  if (coche === anterior || !Object.hasOwn(coches, coche)) return partida;
  const { maletero } = vehiculoDe({ coche, coches });
  const [{ guarda: suyo = {}, ...nuevo }, { guarda: habia = {}, ...viejo }] = [coches[coche]!, coches[anterior]!];
  const bolsa = { ...partida.bolsa };
  const sobra: Partial<Record<ItemContable, number>> = { ...habia };
  for (const item of EN_MALETERO) {
    const hay = bolsa[item] + (suyo[item] ?? 0);
    bolsa[item] = Math.min(hay, maletero);
    if (hay > maletero) sobra[item] = (sobra[item] ?? 0) + hay - maletero;
  }
  return { ...partida, coche, bolsa, coches: { ...coches, [anterior]: Object.keys(sobra).length ? { ...viejo, guarda: sobra } : viejo, [coche]: nuevo } };
}

/** Llega a una tienda o a un taller: desde la primera vez, abre. */
export const visitar = (partida: Partida, sitio: string): Partida => (partida.visitados.includes(sitio) ? partida : { ...partida, visitados: [...partida.visitados, sitio] });

export const estaCompletado = ({ completados }: Partida, nivel: string): boolean => completados.includes(nivel);

/**
 * Completa un nivel. La primera vez se conserva lo que se lleva; repetirlo no cambia nada, ni a mejor ni a peor: si no,
 * los items de un nivel repetible no se acabarían nunca. `reciclado`: ha vuelto con un permiso, y solo había lo que dejó. `permisos`: los
 * que ha encontrado.
 */
export function completar(partida: Partida, nivel: string, { vidas, dinero, bolsa, coraza }: SoloLectura<Jugador>, { reciclado = false, permisos = 0 } = {}): Partida {
  const ya = estaCompletado(partida, nivel);
  if (ya && !reciclado) return partida;
  const { coche, coches } = partida;
  return { ...partida, vidas, dinero, bolsa: { ...bolsa }, permisos: partida.permisos + permisos, completados: ya ? partida.completados : [...partida.completados, nivel], coches: { ...coches, [coche]: { ...coches[coche]!, coraza } } };
}

/** Completa un nivel de práctica: solo se apunta que se ha hecho. */
export const practicar = (partida: Partida, nivel: string): Partida => (estaCompletado(partida, nivel) ? partida : { ...partida, completados: [...partida.completados, nivel] });

/**
 * Reinicia el nivel o sale de él a medias: una vida menos de las que le quedaban dentro, y lo demás, como al entrar. Con la última no se puede:
 * es un GAME OVER (etapa 2, 3.7).
 */
export const abandonar = (partida: Partida, vidas: number): Partida => ({ ...partida, vidas: vidas - 1 });

/** Parte del dinero que se lleva la grúa. */
const PARTE_GRUA = 0.2;
/** Lo que cobra por sacar el coche tras un GAME OVER. Lo recogido en el intento ya se ha perdido: cuenta el dinero con el que se entró. */
export const costoGrua = ({ dinero }: Partida): number => Math.floor(dinero * PARTE_GRUA);
/** Deja el carro en `casa`, donde empieza una partida, con tres vidas. Lo completado y lo que se tiene, sigue. */
export const llamarGrua = (partida: Partida, casa: string): Partida => ({ ...partida, nodo: casa, dinero: partida.dinero - costoGrua(partida), vidas: VIDAS_INICIALES });

/** Antes de la etapa 2, tras un GAME OVER se vuelve a empezar con las vidas del principio, o con las que tuviera al entrar si eran más. */
export const trasGameOver = (partida: Partida): Partida => ({ ...partida, vidas: Math.max(partida.vidas, VIDAS_INICIALES) });

// Piezas únicas (etapa 2, 3.6): se guardan al encontrarlas, aunque el nivel no se complete.

/** El coche que pide la pieza que hay en un nivel. */
const cocheDeLaPieza = (nivel: string): string | undefined => COCHES.find((c) => c.pieza === nivel)?.deFabrica.id;

/** Ha encontrado la de ese nivel. */
export function anotarPieza(partida: Partida, nivel: string): Partida {
  const coche = cocheDeLaPieza(nivel);
  return coche === undefined || partida.piezas.includes(coche) ? partida : { ...partida, piezas: [...partida.piezas, coche] };
}

/** Cómo se entra a un nivel sin completar del que ya se tiene la pieza: igual que siempre, pero sin ella. `null` si no cambia nada. */
export function sinSuPieza(partida: Partida, { id, pistas }: Nivel): Antes | null {
  if (!partida.piezas.includes(cocheDeLaPieza(id) ?? '')) return null;
  const suyas = pistas.flatMap((p, i) => (p.item === 'pieza' ? [[i, 'usado'] as const] : []));
  return suyas.length ? { gastados: Object.fromEntries(suyas), descubiertos: [], puentesRotos: [], huecosVistos: [], vencidos: [] } : null;
}

/** Las formas en que una partida puede decir que ha encontrado cada secreto de un nivel: la de ahora y, si es el que había antes, la de entonces. */
const secretosPosibles = ({ pistas }: Pick<Nivel, 'pistas'>): string[][] =>
  pistas.flatMap(({ x, y, secreto, itemSecreto }) => [
    ...(itemSecreto ? [[`item ${x},${y}`, `${x},${y}`]] : []),
    // Con un item secreto al lado, el que había antes era el suyo.
    ...(secreto ? [[`pista ${x},${y}`, ...(itemSecreto ? [] : [`${x},${y}`])]] : []),
  ]);

/** Apunta los secretos que se llevan encontrados. Se conservan aunque el nivel no se termine. */
export function anotarSecretos(partida: Partida, nivel: Nivel, { secretos, itemsSecretos }: Pick<SoloLectura<EstadoSim>, 'secretos' | 'itemsSecretos'>): Partida {
  const antes = partida.secretos[nivel.id] ?? [];
  const casilla = (i: number): string => `${nivel.pistas[i]!.x},${nivel.pistas[i]!.y}`;
  const hallados = new Set([...secretos.map((i) => `pista ${casilla(i)}`), ...itemsSecretos.map((i) => `item ${casilla(i)}`)]);
  const nuevos = secretosPosibles(nivel).filter(([clave, ...otras]) => hallados.has(clave!) && ![clave!, ...otras].some((c) => antes.includes(c))).map(([clave]) => clave!);
  return nuevos.length ? { ...partida, secretos: { ...partida.secretos, [nivel.id]: [...antes, ...nuevos] } } : partida;
}

/**
 * Secretos de un nivel, para el mapa y para el final. `total` es `null` si no se ha completado: hasta entonces no se dice
 * cuántos hay (5.11).
 */
export function secretosDe(partida: Partida, nivel: Nivel): { encontrados: number; total: number | null } {
  const hay = secretosPosibles(nivel);
  const encontrados = hay.filter((claves) => claves.some((c) => partida.secretos[nivel.id]?.includes(c))).length;
  return { encontrados, total: estaCompletado(partida, nivel.id) ? hay.length : null };
}

// ---------------------------------------------------------------------------
// Permiso de chatarrería (etapa 2, 3.8): volver a un nivel completado, que está tal como se dejó.
// ---------------------------------------------------------------------------

const casilla = ({ x, y }: Casilla): string => `${x},${y}`;
/** Lo que sigue gastado si ya lo estaba. Las llaves negras no: vuelven, con sus túneles cerrados. */
const seGasta = (item: ItemId | undefined): item is ItemId => item !== undefined && item !== 'llaveN' && (seGana(item) || esDanino(item));

/** Apunta cómo queda un nivel al completarlo. Un arma que apareció en la pelea ocupa el sitio de otra que se gastó. */
export function anotarHuella(partida: Partida, { id, pistas }: Nivel, estado: Pick<SoloLectura<EstadoSim>, 'itemsGastados' | 'repuestos' | 'descubiertos' | 'puentesRotos' | 'huecosVistos' | 'vencidos'>): Partida {
  const { itemsGastados, repuestos, descubiertos, puentesRotos, huecosVistos, vencidos } = estado;
  const de = (i: number): string => casilla(pistas[i]!);
  const huella: Huella = {
    gastado: Object.fromEntries(pistas.flatMap((p, i) => {
      const fin = itemsGastados[i] ?? (repuestos[i] ? 'usado' : undefined);
      return fin && seGasta(p.item) ? [[casilla(p), fin]] : [];
    })),
    zonas: [...descubiertos],
    puentes: puentesRotos.map(de),
    huecos: huecosVistos.map(de),
    vencidos: vencidos.map((v) => ({ ...v, casa: de(v.casa) })),
  };
  return { ...partida, huellas: { ...partida.huellas, [id]: huella } };
}

/**
 * Cómo está un nivel completado al volver a él. Si se completó antes de que esto se apuntara no se sabe qué se dejó: se da todo por recogido
 * y a los jefes por vencidos, para que nada se pueda ganar dos veces, menos los secretos que falten por encontrar.
 */
export function comoSeDejo(partida: Partida, { id, pistas }: Nivel): Antes {
  const en = new Map(pistas.map((p, i) => [casilla(p), i]));
  const indices = (lista: readonly string[]): number[] => lista.flatMap((c) => en.get(c) ?? []);
  const enSuCasa = (casa: number): Vencido => ({ casa, x: (pistas[casa]!.x + 0.5) * PISTA - JEFE_CAJA.w / 2, y: (pistas[casa]!.y + 0.5) * PISTA - JEFE_CAJA.h / 2, mira: 'N' });
  const huella = Object.hasOwn(partida.huellas, id) ? partida.huellas[id]! : null;
  if (!huella) {
    const falta = (c: string): boolean => ![`item ${c}`, c].some((clave) => partida.secretos[id]?.includes(clave));
    return {
      gastados: Object.fromEntries(pistas.flatMap((p, i) => (seGasta(p.item) && !ITEMS[p.item].permanente && !(p.itemSecreto && falta(casilla(p))) ? [[i, 'usado']] : []))),
      descubiertos: [], puentesRotos: [], huecosVistos: [],
      vencidos: pistas.flatMap((p, i) => (p.item === 'jefe1' ? [enSuCasa(i)] : [])),
    };
  }
  const bloques = new Set(pistas.map((p) => p.bloque));
  return {
    gastados: Object.fromEntries(Object.entries(huella.gastado).flatMap(([c, fin]) => {
      const i = en.get(c);
      return i !== undefined && seGasta(pistas[i]!.item) ? [[i, fin]] : [];
    })),
    descubiertos: huella.zonas.filter((z) => bloques.has(z)),
    puentesRotos: indices(huella.puentes).filter((i) => pistas[i]!.tablero),
    huecosVistos: indices(huella.huecos),
    vencidos: huella.vencidos.flatMap(({ casa, x, y, mira }) => {
      const i = en.get(casa);
      if (i === undefined || pistas[i]!.item !== 'jefe1') return [];
      // Si el nivel se ha editado y donde cayó ya no hay pista, su llave no se podría recoger.
      const aqui = pistas[en.get(`${Math.floor((x + JEFE_CAJA.w / 2) / PISTA)},${Math.floor((y + JEFE_CAJA.h / 2) / PISTA)}`) ?? -1];
      return [aqui && !esHueco(aqui) ? { casa: i, x, y, mira } : enSuCasa(i)];
    }),
  };
}

/** Queda algo por lo que volver a un nivel completado: items, dinero o secretos. */
export function quedaAlgo(partida: Partida, nivel: Nivel): boolean {
  const { gastados } = comoSeDejo(partida, nivel);
  const { encontrados, total } = secretosDe(partida, nivel);
  return (total ?? Infinity) > encontrados || nivel.pistas.some(({ item }, i) => seGasta(item) && seGana(item) && !esArreglo(item) && !gastados[i]);
}

/** Gasta un permiso al entrar. */
export const gastarPermiso = (partida: Partida): Partida => ({ ...partida, permisos: partida.permisos - 1 });
