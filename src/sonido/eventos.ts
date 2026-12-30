// Qué suena con cada cosa que ocurre en el nivel (plan, 5.12). Sin Web Audio ni DOM.
import type { ItemId } from '../nucleo/items.ts';
import { ITEMS } from '../nucleo/items.ts';
import type { Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, Evento, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Sonido } from './catalogo.ts';

/** Callado a propósito. Todo lo que puede ocurrir está en estas tablas: con un sonido o con esto. */
export const MUDO = 'mudo';
type Eleccion = Sonido | typeof MUDO;

export const SONIDO_DE_ITEM: Readonly<Record<ItemId, Eleccion>> = {
  moneda: 'moneda',
  diamante: 'diamante',
  salto: 'item',
  escudo: 'item',
  sierra: 'item',
  tnt: 'item',
  llanta: 'item',
  llaveN: 'llave',
  llaveFantasma: 'llaveFantasma',
  bomba: 'bomba',
  muro: 'muro',
  muroGrande: 'muroGrande',
  clavos: 'clavos',
  peaje: 'peaje',
  robaObjetos: 'ladron',
  // No se recogen.
  abismo: MUDO,
  tunel: MUDO,
  tunelMeta: MUDO,
  tunelSalida: MUDO,
  pasarNivel: MUDO,
  jefe1: MUDO,
};

const DESPEGUES = { salto: 'salto', rampa: 'rampa', rampaConSalto: 'saltoLargo' } as const;

export type TablaEventos = { readonly [T in Evento['tipo']]: Eleccion | ((e: Extract<Evento, { tipo: T }>, contexto: Contexto) => Eleccion) };

export interface Contexto {
  /** Ha muerto por caer, no por quedarse sin energía. */
  readonly cae: boolean;
}

export const SONIDO_DE_EVENTO: TablaEventos = {
  bloqueDescubierto: 'bloque',
  puertaCerrada: 'puerta',
  itemUsado: MUDO, // suena su efecto: el despegue, el túnel que se abre o la sierra, que va aparte
  usoVacio: 'vacio',
  despegue: (e) => DESPEGUES[e.vuelo],
  aterrizaje: 'aterrizar',
  puenteRoto: 'romperPuente',
  caidaPuente: 'aterrizar',
  tunelAbierto: 'tunel',
  itemRecogido: (e) => SONIDO_DE_ITEM[e.item],
  itemDestruido: 'romper',
  secretoEncontrado: 'secreto',
  escudo: (e) => (e.encendido ? 'escudoSi' : 'escudoNo'),
  escudoGastado: 'escudoGolpe',
  // Un obstáculo ya suena al tocarlo. Los proyectiles y el jefe (fase 5) sonarán aquí, según su origen.
  golpe: MUDO,
  // Sus sonidos llegan con sus efectos (T5.3).
  disparo: MUDO,
  morteroAviso: MUDO,
  explosion: MUDO,
  jefeHerido: MUDO,
  jefeDerrotado: MUDO,
  muerte: (_, { cae }) => (cae ? 'caer' : 'estallar'),
  reaparicion: 'reaparecer',
  gameOver: 'gameOver',
  nivelCompleto: 'nivelCompleto',
};

export interface Peticion {
  readonly sonido: Sonido;
  /** Ms hasta que empiece. */
  readonly retraso: number;
}

/** Con un item a la vez, el secreto deja oír primero el suyo. */
const RETRASO_SECRETO_MS = 420;

export function sonidosDe(eventos: readonly Evento[], contexto: Contexto, estallaMs: number): Peticion[] {
  const conItem = eventos.some((e) => e.tipo === 'itemRecogido' && ['dinero', 'sumarItem'].includes(ITEMS[e.item].efecto.tipo));
  return eventos.flatMap((e): Peticion[] => {
    // La tabla está bien tipada entrada a entrada; TypeScript no puede seguirlo al indexarla con la unión.
    const eleccion = SONIDO_DE_EVENTO[e.tipo] as Eleccion | ((e: Evento, contexto: Contexto) => Eleccion);
    const sonido = typeof eleccion === 'function' ? eleccion(e, contexto) : eleccion;
    if (sonido === MUDO) return [];
    return [{ sonido, retraso: sonido === 'secreto' && conItem ? RETRASO_SECRETO_MS : sonido === 'estallar' ? estallaMs : 0 }];
  });
}

/** Lo que suena sin ser un evento: cambios de un fotograma al siguiente. */
export class Cambios {
  #topes: readonly Lado[] = [];
  #seleccionado: string | null = null;

  /** Al empezar otra partida: nada de lo que haya en ella es un cambio. */
  olvidar(): void {
    this.#topes = [];
    this.#seleccionado = null;
  }

  leer({ topes, seleccionado }: Pick<SoloLectura<EstadoSim>, 'topes' | 'seleccionado'>): Sonido[] {
    const sonidos: Sonido[] = [];
    if (topes.some((l) => !this.#topes.includes(l))) sonidos.push('tope');
    if (this.#seleccionado !== null && this.#seleccionado !== seleccionado) sonidos.push('cambiar');
    this.#topes = [...topes];
    this.#seleccionado = seleccionado;
    return sonidos;
  }
}
