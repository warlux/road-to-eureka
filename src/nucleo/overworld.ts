// Mapa del mundo (plan, 6.4): un grafo de nodos unidos por tramos rectos. Tipos, lectura con validación y movimiento.
// El carro va de nodo a nodo por el grafo; nunca se compara su posición con la de los nodos.
import { VELOCIDAD_CARRO_OVERWORLD } from './constantes.ts';
import { LADOS, OPUESTO, VECINO, type Lado } from './pistas.ts';

export interface SalidaMundo {
  /** Nodo al que lleva. */
  readonly a: string;
  /** Nivel que hay que completar para que se abra. Sin él, está siempre abierta. */
  readonly tras?: string;
}

/** Sitios del mapa en los que se entra sin jugar (etapa 2, sección 4): el taller, la tienda de items y la de coches. */
export const LUGARES = ['taller', 'items', 'coches'] as const;
export type Lugar = (typeof LUGARES)[number];

/** Sin `nivel` ni `lugar`, es un nodo de paso: el carro no se detiene en él, salvo que sea el inicio o haya que elegir camino. */
export interface NodoMundo {
  readonly id: string;
  /** Esquina superior izquierda de su caja de `NODO` px, sobre el mapa. */
  readonly x: number;
  readonly y: number;
  readonly nivel?: string;
  /** El de la escuela de manejo tiene también nivel: se elige al entrar. */
  readonly lugar?: Lugar;
  /** Nivel que hay que completar para que haya `lugar`. Sin él, lo hay desde el principio. */
  readonly lugarTras?: string;
  /** Hacia dónde queda, desde el nodo, la casa de su `lugar`. Sin él, está en la de la escuela. */
  readonly casa?: 'E' | 'O';
  readonly nombre?: string;
  /** Se puede volver a entrar una vez completado. */
  readonly repetible?: true;
  /** Su nivel aún no existe. */
  readonly proximamente?: true;
  /** Para aprender: se entra siempre desde cero, y lo que pase dentro ni da ni quita nada de la partida (6.6). */
  readonly practica?: true;
  /** Banco de pruebas: solo se ve en el modo de desarrollo. */
  readonly desarrollo?: true;
  /** Su nivel es de relleno, hasta que haya uno de verdad: fuera del modo de desarrollo sigue por venir (etapa 2, E19). */
  readonly provisional?: true;
  readonly salidas: Readonly<Partial<Record<Lado, SalidaMundo>>>;
}

/** Un punto del mapa, en px. */
export type PuntoMundo = readonly [x: number, y: number];

export interface Overworld {
  /** Medidas del mapa, en px. */
  readonly ancho: number;
  readonly alto: number;
  /** Donde empieza una partida nueva. Si no tiene nivel, es un sitio neutro: el carro se para, pero no hay nada que abrir. */
  readonly inicio: string;
  /**
   * Por dónde va el centro de cada carretera, en tramos rectos. Solo se dibujan: por dónde se puede ir lo dicen las salidas de los nodos.
   * Puede haber más carretera que nodos, y salirse del mapa.
   */
  readonly carreteras: readonly (readonly PuntoMundo[])[];
  /** Carreteras que acaban en una plaza: el centro de cada una, que es el último punto de la suya. */
  readonly plazas: readonly PuntoMundo[];
  readonly nodos: readonly NodoMundo[];
}

/** Lado de la caja de un nodo, en px del mapa. */
export const NODO = 100;
export const VERSION_OVERWORLD = 1;

export class ErrorOverworld extends Error {
  readonly errores: readonly string[];

  constructor(errores: readonly string[]) {
    super(`Mapa del mundo no válido:\n${errores.join('\n')}`);
    this.name = 'ErrorOverworld';
    this.errores = errores;
  }
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const esLado = (v: unknown): v is Lado => LADOS.includes(v as Lado);
const texto = (v: unknown): string => (v === undefined ? 'nada' : JSON.stringify(v));

const CLAVES_MAPA = ['version', 'ancho', 'alto', 'inicio', 'carreteras', 'plazas', 'nodos'];
const CLAVES_NODO = ['id', 'x', 'y', 'nivel', 'lugar', 'lugarTras', 'casa', 'nombre', 'repetible', 'proximamente', 'practica', 'desarrollo', 'provisional', 'salidas'];
const CLAVES_SALIDA = ['a', 'tras'];

/** Lee el mapa a partir del objeto de su archivo. Lanza `ErrorOverworld` con todos los fallos encontrados. */
export function leerOverworld(json: unknown): Overworld {
  if (!esObjeto(json)) throw new ErrorOverworld([`se esperaba un objeto y hay ${texto(json)}`]);
  const errores: string[] = [];
  const claves = (o: Objeto, conocidas: readonly string[], donde: string): void => {
    for (const c of Object.keys(o)) if (!conocidas.includes(c)) errores.push(`${donde}${c}: clave desconocida`);
  };
  const medida = (campo: 'ancho' | 'alto'): number => {
    const v = json[campo];
    if (typeof v === 'number' && Number.isInteger(v) && v >= NODO) return v;
    errores.push(`${campo}: se esperaba un entero de ${NODO} o más y hay ${texto(v)}`);
    return Infinity;
  };
  claves(json, CLAVES_MAPA, '');
  if (json.version !== VERSION_OVERWORLD) errores.push(`version: se esperaba ${VERSION_OVERWORLD} y hay ${texto(json.version)}`);
  const [ancho, alto] = [medida('ancho'), medida('alto')];

  const esPunto = (p: unknown): p is PuntoMundo => Array.isArray(p) && p.length === 2 && p.every((c) => Number.isInteger(c));
  const carreteras = Array.isArray(json.carreteras) ? json.carreteras : [];
  if (!Array.isArray(json.carreteras)) errores.push(`carreteras: se esperaba una lista y hay ${texto(json.carreteras)}`);
  for (const [i, c] of carreteras.entries() as Iterable<[number, unknown]>) {
    if (!Array.isArray(c) || c.length < 2 || !c.every(esPunto)) errores.push(`carreteras[${i}]: se esperaban dos puntos o más y hay ${texto(c)}`);
    // Cada tramo avanza a lo ancho o a lo alto, y solo en una de las dos.
    else if (c.slice(1).some(([x, y], k) => (x === c[k]![0]) === (y === c[k]![1]))) errores.push(`carreteras[${i}]: tiene un tramo que no es recto`);
  }

  const plazas = Array.isArray(json.plazas) ? json.plazas : [];
  if (!Array.isArray(json.plazas)) errores.push(`plazas: se esperaba una lista y hay ${texto(json.plazas)}`);
  for (const [i, p] of plazas.entries() as Iterable<[number, unknown]>) {
    if (!carreteras.some((c) => Array.isArray(c) && texto(c.at(-1)) === texto(p))) errores.push(`plazas[${i}]: ninguna carretera acaba en ${texto(p)}`);
  }

  const nodos: NodoMundo[] = [];
  if (!Array.isArray(json.nodos)) errores.push(`nodos: se esperaba una lista y hay ${texto(json.nodos)}`);
  for (const [i, v] of (Array.isArray(json.nodos) ? json.nodos : []).entries() as Iterable<[number, unknown]>) {
    if (!esObjeto(v) || typeof v.id !== 'string' || !v.id) {
      errores.push(`nodos[${i}]: se esperaba un objeto con su id y hay ${texto(v)}`);
      continue;
    }
    const donde = `nodo ${v.id}, `;
    claves(v, CLAVES_NODO, donde);
    if (nodos.some((n) => n.id === v.id)) errores.push(`${donde}id: repetido`);
    for (const [campo, max] of [['x', ancho - NODO], ['y', alto - NODO]] as const) {
      const c = v[campo];
      if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c > max) errores.push(`${donde}${campo}: ${texto(c)} no cabe en el mapa`);
    }
    for (const campo of ['nivel', 'nombre'] as const) {
      if (v[campo] !== undefined && (typeof v[campo] !== 'string' || !v[campo])) errores.push(`${donde}${campo}: se esperaba un texto y hay ${texto(v[campo])}`);
    }
    for (const campo of ['repetible', 'proximamente', 'practica', 'desarrollo', 'provisional'] as const) {
      if (v[campo] !== undefined && typeof v[campo] !== 'boolean') errores.push(`${donde}${campo}: se esperaba true o false y hay ${texto(v[campo])}`);
    }
    if ((v.nivel === undefined && v.lugar === undefined) !== (v.nombre === undefined)) errores.push(`${donde}nombre: va en los nodos con nivel o con lugar, y solo en ellos`);
    if (v.lugar !== undefined && !LUGARES.some((l) => l === v.lugar)) errores.push(`${donde}lugar: no se conoce ${texto(v.lugar)}`);
    if (v.casa !== undefined && (v.lugar === undefined || (v.casa !== 'E' && v.casa !== 'O'))) errores.push(`${donde}casa: se esperaba "E" u "O" en un nodo con lugar y hay ${texto(v.casa)}`);

    const salidas: Partial<Record<Lado, SalidaMundo>> = {};
    if (!esObjeto(v.salidas)) errores.push(`${donde}salidas: se esperaba un objeto y hay ${texto(v.salidas)}`);
    for (const [lado, s] of Object.entries(esObjeto(v.salidas) ? v.salidas : {})) {
      if (!esLado(lado)) errores.push(`${donde}salidas: lado desconocido ${texto(lado)}`);
      else if (!esObjeto(s) || typeof s.a !== 'string' || (s.tras !== undefined && typeof s.tras !== 'string')) errores.push(`${donde}salida ${lado}: no se entiende ${texto(s)}`);
      else {
        claves(s, CLAVES_SALIDA, `${donde}salida ${lado}, `);
        salidas[lado] = { a: s.a, ...(s.tras !== undefined && { tras: s.tras }) };
      }
    }
    if (v.lugarTras !== undefined && (v.lugar === undefined || typeof v.lugarTras !== 'string')) errores.push(`${donde}lugarTras: se esperaba un nivel en un nodo con lugar y hay ${texto(v.lugarTras)}`);
    const { id, x, y, nivel, lugar, lugarTras, casa, nombre, repetible, proximamente, practica, desarrollo, provisional } = v as unknown as NodoMundo;
    nodos.push({ id, x, y, ...(nivel && { nivel }), ...(lugar && { lugar }), ...(lugarTras && { lugarTras }), ...(casa && { casa }), ...(nombre && { nombre }), ...(repetible && { repetible }), ...(proximamente && { proximamente }), ...(practica && { practica }), ...(desarrollo && { desarrollo }), ...(provisional && { provisional }), salidas });
  }

  const de = (id: unknown): NodoMundo | undefined => nodos.find((n) => n.id === id);
  if (!de(json.inicio)) errores.push(`inicio: no existe el nodo ${texto(json.inicio)}`);
  for (const n of nodos) {
    if (n.nivel && nodos.find((m) => m.nivel === n.nivel) !== n) errores.push(`nodo ${n.id}, nivel: ${texto(n.nivel)} ya está en otro nodo`);
    if (n.lugarTras && !nodos.some((m) => m.nivel === n.lugarTras)) errores.push(`nodo ${n.id}, lugarTras: ningún nodo tiene el nivel ${texto(n.lugarTras)}`);
    for (const [lado, { a, tras }] of Object.entries(n.salidas) as [Lado, SalidaMundo][]) {
      const donde = `nodo ${n.id}, salida ${lado}: `;
      const m = de(a);
      if (!m) errores.push(`${donde}no existe el nodo ${texto(a)}`);
      else {
        // Los tramos son rectos: el otro nodo está justo hacia ese lado.
        const [dx, dy] = VECINO[lado];
        if (Math.sign(m.x - n.x) !== dx || Math.sign(m.y - n.y) !== dy) errores.push(`${donde}${a} no está en esa dirección`);
      }
      if (tras !== undefined && !nodos.some((k) => k.nivel === tras)) errores.push(`${donde}ningún nodo tiene el nivel ${texto(tras)}`);
    }
  }
  if (errores.length) throw new ErrorOverworld(errores);
  return { ancho, alto, inicio: json.inicio as string, carreteras: carreteras as Overworld['carreteras'], plazas: plazas as Overworld['plazas'], nodos };
}

/**
 * El mapa que se juega: sin los nodos de desarrollo ni los caminos que llevan a ellos. Las tiendas y los talleres se ven, cerrados, porque aún no se
 * llega hasta ellos; el de la escuela, al que sí se llegaría, no sale hasta la etapa 2 (T13.2).
 */
export function sinDesarrollo(mundo: Overworld): Overworld {
  const nodos = mundo.nodos.filter((n) => !n.desarrollo);
  const queda = (s: SalidaMundo): boolean => nodos.some((n) => n.id === s.a);
  return { ...mundo, nodos: nodos.map(({ lugar, lugarTras: _, provisional, ...n }) => ({ ...n, ...(lugar && n.casa && { lugar }), ...(provisional && { proximamente: true }), salidas: Object.fromEntries(Object.entries(n.salidas).filter(([, s]) => queda(s))) })) };
}

/** El mapa según los niveles que hay: un nodo se puede jugar si `hay` el suyo, y si no, queda como por venir. */
export function segunNiveles(mundo: Overworld, hay: (nivel: string) => boolean): Overworld {
  const nodos = mundo.nodos.map((n): NodoMundo => {
    const { proximamente: _, ...resto } = n;
    return !n.nivel || hay(n.nivel) ? resto : { ...resto, proximamente: true };
  });
  return { ...mundo, nodos };
}

/** El mapa con todos los caminos abiertos y todos sus sitios, para probarlo. */
export const sinBarreras = (mundo: Overworld): Overworld => ({
  ...mundo,
  nodos: mundo.nodos.map(({ lugarTras: _, ...n }) => ({ ...n, salidas: Object.fromEntries(Object.entries(n.salidas).map(([lado, { a }]) => [lado, { a }])) })),
});

export function nodoDe(mundo: Overworld, id: string): NodoMundo {
  const nodo = mundo.nodos.find((n) => n.id === id);
  if (!nodo) throw new Error(`No existe el nodo "${id}"`);
  return nodo;
}

/** Niveles ya completados. */
export type Completados = readonly string[];

const abierta = ({ tras }: SalidaMundo, completados: Completados): boolean => tras === undefined || completados.includes(tras);

/** Lados por los que se puede salir de un nodo, en orden `NSEO`. */
export const salidasAbiertas = ({ salidas }: NodoMundo, completados: Completados): Lado[] =>
  LADOS.filter((l) => salidas[l] && abierta(salidas[l], completados));

/** Tramos que aún no se pueden recorrer. */
export function tramosCerrados({ nodos }: Overworld, completados: Completados): { readonly nodo: NodoMundo; readonly lado: Lado; readonly tras: string }[] {
  return nodos.flatMap((nodo) =>
    LADOS.flatMap((lado) => {
      const s = nodo.salidas[lado];
      return s?.tras && !abierta(s, completados) ? [{ nodo, lado, tras: s.tras }] : [];
    }),
  );
}

/** Nodos a los que se puede llegar desde el inicio. */
export function alcanzables(mundo: Overworld, completados: Completados): Set<string> {
  const vistos = new Set([mundo.inicio]);
  for (const id of vistos) {
    const nodo = nodoDe(mundo, id);
    for (const l of salidasAbiertas(nodo, completados)) vistos.add(nodo.salidas[l]!.a);
  }
  return vistos;
}

/** `cerrado`: todavía no se llega hasta él. `proximamente`: se llega, pero su nivel aún no existe. */
export type EstadoNodo = 'cerrado' | 'proximamente' | 'abierto' | 'completado';

export function estadoNodo(mundo: Overworld, nodo: NodoMundo, completados: Completados): EstadoNodo {
  if (nodo.nivel && completados.includes(nodo.nivel)) return 'completado';
  if (!alcanzables(mundo, completados).has(nodo.id)) return 'cerrado';
  return nodo.proximamente ? 'proximamente' : 'abierto';
}

/** El sitio que hay ya en un nodo. */
export const lugarDe = ({ lugar, lugarTras }: NodoMundo, completados: Completados): Lugar | undefined => (lugarTras === undefined || completados.includes(lugarTras) ? lugar : undefined);

/** Se puede jugar su nivel o visitar su lugar. Un nivel completado solo se repite si es `repetible`, como en v1. */
export function sePuedeEntrar(mundo: Overworld, nodo: NodoMundo, completados: Completados): boolean {
  if (lugarDe(nodo, completados)) return alcanzables(mundo, completados).has(nodo.id);
  if (!nodo.nivel || nodo.proximamente) return false;
  const estado = estadoNodo(mundo, nodo, completados);
  return estado === 'abierto' || (estado === 'completado' && nodo.repetible === true);
}

/** Lados que hay que tomar para ir de un nodo a otro por el camino más corto. `null` si no se puede. */
export function camino(mundo: Overworld, desde: string, hasta: string, completados: Completados): Lado[] | null {
  const lados = new Map<string, Lado[]>([[desde, []]]);
  for (const [id, hechos] of lados) {
    if (id === hasta) return hechos;
    const nodo = nodoDe(mundo, id);
    for (const l of salidasAbiertas(nodo, completados)) {
      const { a } = nodo.salidas[l]!;
      if (!lados.has(a)) lados.set(a, [...hechos, l]);
    }
  }
  return null;
}

/** Dónde está el carro en el mapa. Son datos planos. */
export interface Viaje {
  /** Último nodo en el que ha estado. */
  nodo: string;
  /** Hacia dónde va desde él. `null` si está parado en el nodo. */
  hacia: Lado | null;
  /** Px recorridos desde el nodo. */
  avance: number;
  mira: Lado;
}

/** Llega a un nodo con el tramo terminado. `sigue`: era de paso y ya va hacia el siguiente. */
export interface Llegada {
  readonly nodo: string;
  readonly sigue: boolean;
}

/** Lado por el que un nodo de paso deja seguir a quien llega yendo hacia `mira`: el único que no es volver atrás. */
function continuacion({ inicio }: Overworld, nodo: NodoMundo, mira: Lado | null, completados: Completados): Lado | null {
  if (nodo.nivel || nodo.lugar || nodo.id === inicio) return null;
  const lados = salidasAbiertas(nodo, completados).filter((l) => mira === null || l !== OPUESTO[mira]);
  return lados.length === 1 ? lados[0]! : null;
}

/** Empieza en un nodo. Si es de paso, el carro ya sale hacia el siguiente. */
export function empezarViaje(mundo: Overworld, id: string, completados: Completados): Viaje {
  const hacia = continuacion(mundo, nodoDe(mundo, id), null, completados);
  return { nodo: id, hacia, avance: 0, mira: hacia ?? 'N' };
}

/** `cerrado`: hay camino, pero aún no está abierto. `nada`: no lo hay, o ya está en marcha. */
export function partir(mundo: Overworld, viaje: Viaje, lado: Lado, completados: Completados): 'parte' | 'cerrado' | 'nada' {
  if (viaje.hacia) return 'nada';
  const salida = nodoDe(mundo, viaje.nodo).salidas[lado];
  if (!salida) return 'nada';
  viaje.mira = lado;
  if (!abierta(salida, completados)) return 'cerrado';
  viaje.hacia = lado;
  viaje.avance = 0;
  return 'parte';
}

const largo = (a: NodoMundo, b: NodoMundo): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Avanza `ms` y devuelve los nodos a los que ha llegado, en orden. Lo que sobra al pasar por un nodo de paso no se pierde. */
export function avanzarViaje(mundo: Overworld, viaje: Viaje, ms: number, completados: Completados): Llegada[] {
  const llegadas: Llegada[] = [];
  viaje.avance += viaje.hacia ? (VELOCIDAD_CARRO_OVERWORLD * ms) / 1000 : 0;
  while (viaje.hacia) {
    const desde = nodoDe(mundo, viaje.nodo);
    const hasta = nodoDe(mundo, desde.salidas[viaje.hacia]!.a);
    const falta = viaje.avance - largo(desde, hasta);
    if (falta < 0) break;
    viaje.nodo = hasta.id;
    viaje.hacia = continuacion(mundo, hasta, viaje.hacia, completados);
    viaje.avance = viaje.hacia ? falta : 0;
    viaje.mira = viaje.hacia ?? viaje.mira;
    llegadas.push({ nodo: hasta.id, sigue: viaje.hacia !== null });
  }
  return llegadas;
}

/** Centro del carro, en px del mapa. */
export function posicionViaje(mundo: Overworld, { nodo, hacia, avance }: Viaje): { x: number; y: number } {
  const { x, y } = nodoDe(mundo, nodo);
  const [dx, dy] = hacia ? VECINO[hacia] : [0, 0];
  return { x: x + NODO / 2 + dx * avance, y: y + NODO / 2 + dy * avance };
}
