// Qué suena con cada cosa que ocurre en el nivel (plan, 5.12). Sin Web Audio ni DOM.
import type { ItemId } from '../nucleo/items.ts';
import { seGana } from '../nucleo/items.ts';
import type { Lado } from '../nucleo/pistas.ts';
import { PISTA } from '../nucleo/constantes.ts';
import type { EstadoSim, Evento, Origen, SoloLectura } from '../nucleo/sim/estado.ts';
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
  robaObjetos: MUDO, // suena según lo que se lleve: `robado`
  // No se recogen.
  abismo: MUDO,
  tunel: MUDO,
  tunelMeta: MUDO,
  tunelSalida: MUDO,
  pasarNivel: MUDO,
  jefe1: MUDO,
  cartel: MUDO, // suena al leerse, que no es un evento: `Interfaz`
  permiso: 'llave',
  pieza: 'llaveFantasma',
  reparacion: 'energia',
};

const SONIDO_DE_GOLPE: Readonly<Partial<Record<Origen, Sonido>>> = { laser: 'impacto', bolaFuego: 'impacto', mortero: 'impacto', tnt: 'impacto', jefe: 'contacto' };

const DESPEGUES = { salto: 'salto', rampa: 'rampa', rampaConSalto: 'saltoLargo' } as const;

export type TablaEventos = { readonly [T in Evento['tipo']]: Eleccion | ((e: Extract<Evento, { tipo: T }>, contexto: Contexto) => Eleccion) };

export interface Contexto {
  /** Dónde ha caído, si ha muerto por eso y no por quedarse sin energía. */
  readonly cae: 'abismo' | 'agua' | null;
  /** Centro del carro, en casillas. */
  readonly carro: { readonly x: number; readonly y: number };
}

export const SONIDO_DE_EVENTO: TablaEventos = {
  bloqueDescubierto: 'bloque',
  puertaCerrada: 'puerta',
  // Los demás suenan por su efecto: el despegue, el túnel que se abre o la sierra, que va aparte. La TNT tarda en tenerlo.
  itemUsado: (e) => (e.item === 'tnt' ? 'tntPoner' : MUDO),
  usoVacio: 'vacio',
  llaveSinUso: 'vacio',
  pinchazo: MUDO, // suenan los clavos al tocarlos
  noCabe: MUDO, // lo dice el mensaje; con ruido, cansaría al cruzar varias veces
  cobrado: MUDO, // ya suena al tocarlo
  robado: (e) => (e.dinero || Object.keys(e.items).length ? 'ladron' : 'ladronNada'),
  despegue: (e) => DESPEGUES[e.vuelo],
  aterrizaje: 'aterrizar',
  puenteRoto: 'romperPuente',
  caidaPuente: 'aterrizar',
  tunelAbierto: 'tunel',
  compuertaCerrada: 'compuertaCierra',
  compuertasAbiertas: 'compuertaAbre',
  itemRecogido: (e) => SONIDO_DE_ITEM[e.item],
  itemDestruido: 'romper',
  secretoEncontrado: 'secreto',
  escudo: (e) => (e.encendido ? 'escudoSi' : 'escudoNo'),
  escudoBloqueado: 'vacio',
  escudoGastado: 'escudoGolpe',
  // Un obstáculo ya suena al tocarlo. La coraza se oye además, o en vez del disparo.
  golpe: (e) => (e.coraza ? 'chapa' : (SONIDO_DE_GOLPE[e.origen] ?? MUDO)),
  resistido: 'seApaga',
  disparo: (e) => e.arma,
  morteroAviso: 'morteroAviso',
  explosion: (e) => (e.arma === 'tnt' ? 'tntExplota' : 'mortero'),
  proyectilesApagados: 'seApaga',
  jefeDespierta: (e) => (e.primera ? 'modoJefe' : 'jefeVuelve'),
  jefeDuerme: MUDO, // irse de la arena ya es un alivio
  jefeFase: 'jefeFase',
  rearme: 'cuenta',
  armaAparece: 'armaAparece',
  sierraChispas: 'chispas',
  jefeHerido: (e) => (e.con === 'sierra' ? 'corte' : 'jefeHerido'),
  jefeDerrotado: 'jefeDerrotado',
  muerte: (_, { cae }) => (cae === 'agua' ? 'hundirse' : cae ? 'caer' : 'estallar'),
  reaparicion: 'reaparecer',
  gameOver: 'gameOver',
  nivelCompleto: MUDO, // antes está el viaje por el túnel: lo celebra la interfaz al llegar a la luz
};

export interface Peticion {
  readonly sonido: Sonido;
  /** Ms hasta que empiece. */
  readonly retraso: number;
  /** De 0 a 1, si suena más flojo por estar lejos. */
  readonly volumen?: number;
}

/** Hasta aquí, en casillas, suena entero: es lo que se ve. Más allá se va apagando, para que un jefe lejano no canse ni se delate. */
const CERCA = 2.75;
const LEJOS = 7;

/** Lo del combate se oye según dónde ocurre; lo demás le pasa siempre al carro. */
function volumenDe(e: Evento, { x, y }: Contexto['carro']): number {
  if (e.tipo !== 'disparo' && e.tipo !== 'explosion' && e.tipo !== 'jefeHerido' && e.tipo !== 'jefeDerrotado') return 1;
  const d = Math.hypot(e.x / PISTA - x, e.y / PISTA - y);
  return Math.min(1, Math.max(0, (LEJOS - d) / (LEJOS - CERCA)));
}

/** Con un item a la vez, el secreto deja oír primero el suyo. */
const RETRASO_SECRETO_MS = 420;

export function sonidosDe(eventos: readonly Evento[], contexto: Contexto, estallaMs: number): Peticion[] {
  const conItem = eventos.some((e) => e.tipo === 'itemRecogido' && seGana(e.item));
  const secretos = eventos.filter((e) => e.tipo === 'secretoEncontrado');
  return eventos.flatMap((e): Peticion[] => {
    if (e.tipo === 'secretoEncontrado' && e !== secretos[0]) return []; // dos a la vez se anuncian juntos
    // La tabla está bien tipada entrada a entrada; TypeScript no puede seguirlo al indexarla con la unión.
    const eleccion = SONIDO_DE_EVENTO[e.tipo] as Eleccion | ((e: Evento, contexto: Contexto) => Eleccion);
    const sonido = typeof eleccion === 'function' ? eleccion(e, contexto) : eleccion;
    const volumen = volumenDe(e, contexto.carro);
    if (sonido === MUDO || volumen === 0) return [];
    return [{ sonido, ...(volumen < 1 && { volumen }), retraso: sonido === 'secreto' && conItem ? RETRASO_SECRETO_MS : sonido === 'estallar' ? estallaMs : 0 }];
  });
}

/** El próximo golpe puede ser el último: le queda una unidad de energía y nada de coraza. */
export const enApuros = ({ jugador: { energia, coraza }, fin, reapareceEn }: Pick<SoloLectura<EstadoSim>, 'jugador' | 'fin' | 'reapareceEn'>): boolean =>
  fin === null && reapareceEn === null && energia === 1 && coraza === 0;

/** Primero avisa y después solo acompaña: a todo volumen, cansaría. `ms`: los que lleva en apuros. */
export const volumenApuros = (ms: number): number => (ms < 5000 ? 1 : 0.45);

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
