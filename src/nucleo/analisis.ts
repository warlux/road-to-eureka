// Analizador de niveles (plan, T1.4), con las reglas de recorrido de docs/prototipo-nucleo.mjs.
// Solo avisa: ningún aviso bloquea nada. El resultado son datos planos, para pasarlo desde un Web Worker.
//
// Recorre los estados posibles de una partida: casilla, puerta cerrada detrás, llaves recogidas,
// túneles abiertos y lado de entrada en un puente. Da por hecho que siempre hay un `salto` para usar
// en una rampa, salvo al buscar encierros que solo lo son sin él.
//
// Avisa de lo que estropea la partida, no de lo que puede ser a propósito (decisión del autor): bloques en varios trozos,
// brazos que no llevan a nada y sitios sin salida en los que se puede perder no son un problema. Perder cuenta como salida,
// porque se reaparece en el inicio con lo recogido y lo abierto (6.3).
//
// Como el prototipo, simplifica las reglas de 5.4: en un puente sigue siempre de frente. Que se puede romper solo cuenta para saber a dónde se
// llega, y solo si el nivel tiene una sierra: ni la ruta ni los encierros cuentan con ella.
import { esArma, type ItemId } from './items.ts';
import { alLargo, ejeTunel, esEntrada, indexar, interiorDe, tunelDe, type Buscar, type Casilla, type Nivel, type PistaNivel } from './nivel.ts';
import { textoCasilla } from './descripcion.ts';
import { ZONA } from './palabras.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado, type Tablero } from './pistas.ts';
import { VEHICULO_V1 } from './vehiculos.ts';

export const LIMITE_ESTADOS = 200_000;

export type CodigoAviso =
  | 'sinInicio'
  | 'sinMeta'
  | 'sinRuta'
  /** Hay camino hasta la meta, pero no las llaves que pide. */
  | 'faltaLlave'
  | 'tunelIncompleto'
  | 'llaveMalGastada'
  | 'encierro'
  | 'encierroSinSalto'
  /** Pide más saltos seguidos de los que caben en el coche inicial. */
  | 'maleteroCorto'
  | 'inalcanzable'
  | 'jefeSinArmas'
  | 'compuertaSinJefe'
  | 'cartelVacio'
  | 'secretoInalcanzable';

export type Importancia = 'importante' | 'leve';

export interface Aviso {
  readonly codigo: CodigoAviso;
  readonly importancia: Importancia;
  /** Para el autor del nivel. */
  readonly mensaje: string;
  /** Ordenadas por fila y columna. Puede estar vacía si el aviso es del nivel entero. */
  readonly casillas: readonly Casilla[];
}

export interface PasoRuta extends Casilla {
  /** En esta casilla se gasta una llave para abrir su túnel. */
  readonly usarLlave?: true;
}

export interface Analisis {
  /** Ruta con menos pistas del inicio a la meta, ambos incluidos. Falta si no se ha encontrado ninguna. */
  readonly ruta?: readonly PasoRuta[];
  readonly alcanzables: readonly Casilla[];
  /** Se llegó al límite de estados: faltan los avisos que exigen haberlo explorado todo. */
  readonly parcial: boolean;
  readonly avisos: readonly Aviso[];
}

export interface OpcionesAnalisis {
  readonly limiteEstados?: number;
}

const IMPORTANTES: ReadonlySet<CodigoAviso> = new Set<CodigoAviso>([
  'sinInicio',
  'sinMeta',
  'sinRuta',
  'faltaLlave',
  'tunelIncompleto',
]);
/** Avisos sobre la meta, la llave y los encierros: no se dan en un nivel de desarrollo. */
const SOBRE_LA_META: ReadonlySet<CodigoAviso> = new Set<CodigoAviso>([
  'sinMeta',
  'sinRuta',
  'faltaLlave',
  'llaveMalGastada',
  'encierro',
  'encierroSinSalto',
  'maleteroCorto',
]);

/** Movimiento de una pista a otra que la forma del nivel permite. Puertas y túneles dependen del estado. */
interface Salida {
  readonly lado: Lado;
  readonly destino: number;
  /** Sale de una rampa: aterriza sin puerta. */
  readonly vuelo: boolean;
  /** Salto largo desde una rampa. */
  readonly necesitaSalto: boolean;
}

interface Estado {
  readonly pista: number;
  /** `pista * 4 + lado` de la puerta cerrada, o -1. */
  readonly puerta: number;
  /** Un bit por llave del nivel ya recogida. */
  readonly recogidas: bigint;
  /** Un bit por túnel ya abierto. */
  readonly abiertos: bigint;
  /** Llaves en la bolsa. */
  readonly llaves: number;
  /** Lado por el que entró, solo en un puente. */
  readonly por: Lado | '';
}

interface Reglas {
  /** Se puede perder una vida y volver al inicio. */
  readonly morir: boolean;
  /** Como si sobraran llaves. */
  readonly tunelesAbiertos: boolean;
  /** Por arriba de un puente se puede caer al camino de abajo. */
  readonly romper: boolean;
}

interface Arista {
  readonly destino: number;
  /** Abre un túnel gastando una llave: no cambia de casilla. */
  readonly abre: boolean;
  readonly necesitaSalto: boolean;
}

/** El jefe suelta una llave al morir. */
const daLlave = (item: ItemId | undefined): boolean => item === 'llaveN' || item === 'jefe1';

const casillas = (pistas: Iterable<Casilla>): Casilla[] =>
  [...pistas].map(({ x, y }) => ({ x, y })).sort((a, b) => a.y - b.y || a.x - b.x);

const cuantas = (n: number, una: string, varias: string): string => (n === 1 ? `1 ${una}` : `${n} ${varias}`);

const enumerar = (cosas: readonly string[]): string =>
  cosas.length > 1 ? `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}` : (cosas[0] ?? '');

const eje = (lado: Lado): Tablero => (VECINO[lado][0] ? 'H' : 'V');

const nombreBloque = (bloque: string): string => bloque || '(sin número)';

/** Los bloques numéricos, en orden de número. */
const ordenarBloques = (bloques: Iterable<string>): string[] =>
  [...bloques].sort((a, b) => Number(a) - Number(b) || (a < b ? -1 : a > b ? 1 : 0));

// ---------------------------------------------------------------------------
// Exploración
// ---------------------------------------------------------------------------

interface Exploracion {
  readonly estados: readonly Estado[];
  /** Sucesores de cada estado. */
  readonly aristas: readonly (readonly Arista[])[];
  readonly esMeta: (estado: number) => boolean;
  readonly ruta?: PasoRuta[];
  readonly parcial: boolean;
}

/** Búsqueda en anchura desde el inicio. Abrir un túnel no suma pistas a la ruta. */
function explorar(pistas: readonly PistaNivel[], en: Buscar, inicio: number, limite: number, { morir, tunelesAbiertos, romper }: Reglas): Exploracion {
  const bitsLlave = new Map<number, bigint>();
  /** Túnel de cada boca: el índice de su entrada. */
  const bocas = new Map<number, number>();
  const bitsTunel = new Map<number, bigint>();
  pistas.forEach((p, i) => {
    if (daLlave(p.item)) bitsLlave.set(i, 1n << BigInt(bitsLlave.size));
    const entrada = tunelesAbiertos ? undefined : tunelDe(pistas, en, p);
    if (entrada === undefined) return;
    bocas.set(i, entrada);
    if (!bitsTunel.has(entrada)) bitsTunel.set(entrada, 1n << BigInt(bitsTunel.size));
  });
  // Sin túneles que abrir las llaves no cambian nada, y seguirlas multiplicaría los estados.
  if (!bocas.size) bitsLlave.clear();

  const salidas = pistas.map((p): Salida[] => {
    if (esHueco(p)) return []; // caer es morir
    return p.brazos.flatMap((lado): Salida[] => {
      if (p.flechas.includes(lado)) return [];
      const [dx, dy] = VECINO[lado];
      const vuelo = p.rampa === lado;
      const pisable = (casillas: 1 | 2): number | undefined => {
        const destino = en(p.x + casillas * dx, p.y + casillas * dy);
        return destino === undefined || esHueco(pistas[destino]!) ? undefined : destino;
      };
      const cerca = pisable(1);
      if (vuelo) {
        // Una rampa lanza a la casilla siguiente; con salto, a la de después, haya lo que haya en medio (5.6).
        const lejos = pisable(2);
        return [
          ...(cerca === undefined ? [] : [{ lado, destino: cerca, vuelo, necesitaSalto: false }]),
          ...(lejos === undefined ? [] : [{ lado, destino: lejos, vuelo, necesitaSalto: true }]),
        ];
      }
      if (cerca === undefined) return [];
      // Andando hacen falta los dos brazos, y a una rampa no se entra por su extremo de salida.
      const q = pistas[cerca]!;
      if (!q.brazos.includes(OPUESTO[lado]) || q.rampa === OPUESTO[lado]) return [];
      return [{ lado, destino: cerca, vuelo, necesitaSalto: false }];
    });
  });

  /** Lados por los que se puede ir a caer: a un abismo o al agua, o volando desde una rampa a donde no hay nada. */
  const caidas = pistas.map((p): Lado[] =>
    esHueco(p)
      ? []
      : p.brazos.filter((lado) => {
          if (p.flechas.includes(lado)) return false;
          const q = pistas[en(p.x + VECINO[lado][0], p.y + VECINO[lado][1]) ?? -1];
          return p.rampa === lado ? !q || esHueco(q) : q !== undefined && esHueco(q) && q.brazos.includes(OPUESTO[lado]);
        }),
  );
  /** Jefes de cada bloque, por el bit de la llave que sueltan: mientras quede uno vivo, allí se puede perder. */
  const jefes = new Map<string, bigint[]>();
  pistas.forEach((p, i) => {
    if (p.item === 'jefe1') jefes.set(p.bloque, [...(jefes.get(p.bloque) ?? []), bitsLlave.get(i) ?? 0n]);
  });

  const clave = (s: Estado): string => `${s.pista},${s.puerta},${s.recogidas},${s.abiertos},${s.por}`;

  function sucesores(s: Estado): { estado: Estado; abre: boolean; necesitaSalto: boolean }[] {
    const p = pistas[s.pista]!;
    const out: ReturnType<typeof sucesores> = [];
    const tunel = bocas.get(s.pista);
    const bitTunel = tunel === undefined ? 0n : bitsTunel.get(tunel)!;
    const cerrada = bitTunel !== 0n && (s.abiertos & bitTunel) === 0n;
    if (cerrada && s.llaves > 0) {
      const estado = { ...s, abiertos: s.abiertos | bitTunel, llaves: s.llaves - 1 };
      out.push({ estado, abre: true, necesitaSalto: false });
    }
    const ladoCerrado = interiorDe(p);
    const deFrente = (lado: Lado): boolean => p.tipo !== 'puente' || !s.por || s.por === OPUESTO[lado] || (romper && eje(s.por) === p.tablero && eje(lado) !== p.tablero);
    const pasa = (lado: Lado): boolean => s.puerta !== s.pista * 4 + LADOS.indexOf(lado) && deFrente(lado) && !(cerrada && lado === ladoCerrado);
    if (morir && (jefes.get(p.bloque)?.some((bit) => (s.recogidas & bit) === 0n) || caidas[s.pista]!.some(pasa))) {
      out.push({ estado: { ...s, pista: inicio, puerta: -1, por: '' }, abre: false, necesitaSalto: false });
    }
    for (const { lado, destino, vuelo, necesitaSalto } of salidas[s.pista]!) {
      if (!pasa(lado)) continue;
      const q = pistas[destino]!;
      const bitLlave = bitsLlave.get(destino) ?? 0n;
      // Vencido el jefe, una compuerta no deja puerta en ningún sentido.
      const sinPuerta = vuelo || q.compuertas?.includes(OPUESTO[lado]) || p.compuertas?.includes(lado);
      const nueva = bitLlave !== 0n && (s.recogidas & bitLlave) === 0n;
      const estado: Estado = {
        pista: destino,
        puerta: q.bloque === p.bloque ? s.puerta : sinPuerta ? -1 : destino * 4 + LADOS.indexOf(OPUESTO[lado]),
        recogidas: s.recogidas | bitLlave,
        abiertos: s.abiertos,
        llaves: s.llaves + (nueva ? 1 : 0),
        por: q.tipo === 'puente' ? OPUESTO[lado] : '',
      };
      out.push({ estado, abre: false, necesitaSalto });
    }
    return out;
  }

  const llaveInicial = bitsLlave.get(inicio) ?? 0n;
  const inicial: Estado = {
    pista: inicio,
    puerta: -1,
    recogidas: llaveInicial,
    abiertos: 0n,
    llaves: llaveInicial ? 1 : 0,
    por: '',
  };
  const estados = [inicial];
  const indices = new Map([[clave(inicial), 0]]);
  const aristas: Arista[][] = [];
  /** Pistas recorridas hasta cada estado, y de cuál se llegó. */
  const distancia = [0];
  const padre = [-1];
  const esMeta = (i: number): boolean => pistas[estados[i]!.pista]!.item === 'pasarNivel';
  let meta: number | undefined;
  let parcial = false;

  // Una capa por distancia. Abrir un túnel no avanza, así que su estado entra en la capa actual.
  for (let capa = [0], d = 0; capa.length; d++) {
    const siguiente: number[] = [];
    for (let n = 0; n < capa.length; n++) {
      const i = capa[n]!;
      if (distancia[i] !== d) continue; // ya se alcanzó antes
      if (meta === undefined && esMeta(i)) meta = i;
      const salientes: Arista[] = [];
      for (const { estado, abre, necesitaSalto } of sucesores(estados[i]!)) {
        const k = clave(estado);
        let j = indices.get(k);
        if (j === undefined) {
          if (estados.length >= limite) {
            parcial = true;
            continue;
          }
          j = estados.push(estado) - 1;
          indices.set(k, j);
          distancia[j] = Infinity;
        }
        salientes.push({ destino: j, abre, necesitaSalto });
        const nueva = abre ? d : d + 1;
        if (nueva < distancia[j]!) {
          distancia[j] = nueva;
          padre[j] = i;
          (abre ? capa : siguiente).push(j);
        }
      }
      aristas[i] = salientes;
    }
    capa = siguiente;
  }

  let ruta: PasoRuta[] | undefined;
  if (meta !== undefined) {
    const camino: number[] = [];
    for (let i = meta; i >= 0; i = padre[i]!) camino.push(i);
    ruta = [];
    let abiertos = 0n;
    for (const i of camino.reverse()) {
      const estado = estados[i]!;
      const { x, y } = pistas[estado.pista]!;
      if (estado.abiertos !== abiertos) ruta[ruta.length - 1] = { ...ruta.at(-1)!, usarLlave: true };
      else ruta.push({ x, y });
      abiertos = estado.abiertos;
    }
  }

  return { estados, aristas, esMeta, ...(ruta && { ruta }), parcial };
}

// ---------------------------------------------------------------------------
// Encierros y llave mal gastada
// ---------------------------------------------------------------------------

/** Estados desde los que todavía se puede llegar a la meta usando las aristas permitidas. */
function conSalida({ estados, aristas, esMeta }: Exploracion, permitida: (a: Arista) => boolean): boolean[] {
  const previos: number[][] = estados.map(() => []);
  aristas.forEach((salientes, i) => {
    for (const a of salientes) if (permitida(a)) previos[a.destino]!.push(i);
  });
  const buenos = estados.map((_, i) => esMeta(i));
  const pila = buenos.flatMap((bueno, i) => (bueno ? [i] : []));
  while (pila.length) {
    for (const i of previos[pila.pop()!]!) {
      if (!buenos[i]) {
        buenos[i] = true;
        pila.push(i);
      }
    }
  }
  return buenos;
}

/**
 * Recorre la partida desde el inicio y junta las pistas en las que se puede quedar sin salida y las
 * bocas donde gastar la llave deja sin meta. Lo que hay tras ese mal gasto no se cuenta como encierro,
 * ni tampoco lo que hay más allá de la meta, porque allí el nivel ya ha terminado.
 */
function recorrer(
  exploracion: Exploracion,
  buenos: readonly boolean[],
  permitida: (a: Arista) => boolean,
  esMalGasto: (origen: number, a: Arista) => boolean,
): { sinSalida: Set<number>; malGasto: Set<number> } {
  const { estados, aristas, esMeta } = exploracion;
  const sinSalida = new Set<number>();
  const malGasto = new Set<number>();
  const vistos = new Set([0]);
  const pila = [0];
  while (pila.length) {
    const i = pila.pop()!;
    if (!buenos[i]) sinSalida.add(estados[i]!.pista);
    if (esMeta(i)) continue;
    for (const a of aristas[i]!) {
      if (!permitida(a)) continue;
      if (a.abre && buenos[i] && !buenos[a.destino]) malGasto.add(estados[i]!.pista);
      if (esMalGasto(i, a) || vistos.has(a.destino)) continue;
      vistos.add(a.destino);
      pila.push(a.destino);
    }
  }
  return { sinSalida, malGasto };
}

/** Solo tiene sentido con la exploración completa y con alguna ruta a la meta. */
function buscarTrampas(exploracion: Exploracion) {
  const todas = (): boolean => true;
  const sinSalto = (a: Arista): boolean => !a.necesitaSalto;
  const buenos = conSalida(exploracion, todas);
  const esMalGasto = (i: number, a: Arista): boolean => a.abre && buenos[i]! && !buenos[a.destino];
  const conTodo = recorrer(exploracion, buenos, todas, esMalGasto);

  // Si sin salto no hay ninguna ruta, todo sería «encierro sin salto»: no se distingue.
  const buenosAPie = conSalida(exploracion, sinSalto);
  const aPie = buenosAPie[0] ? recorrer(exploracion, buenosAPie, sinSalto, esMalGasto) : undefined;

  return {
    siempre: conTodo.sinSalida,
    soloSinSalto: [...(aPie?.sinSalida ?? [])].filter((p) => !conTodo.sinSalida.has(p)),
    malGasto: new Set([...conTodo.malGasto, ...(aPie?.malGasto ?? [])]),
  };
}

/**
 * Las rampas donde haría falta un salto más de los que caben en el coche inicial, si no hay forma de llegar a la meta sin él. Da por hecho
 * que se sale con el maletero lleno y que se llena en cada `salto` del nivel: si aun así no alcanza, no alcanza de ninguna manera.
 */
function rampasSinSitio({ estados, aristas, esMeta }: Exploracion, pistas: readonly PistaNivel[]): Set<number> {
  /** Los menos saltos gastados desde el último del nivel, al llegar a cada estado. */
  const gastados = estados.map(() => Infinity);
  gastados[0] = 0;
  const pila = [0];
  while (pila.length) {
    const i = pila.pop()!;
    if (esMeta(i)) return new Set();
    for (const { destino, necesitaSalto } of aristas[i]!) {
      const n = gastados[i]! + (necesitaSalto ? 1 : 0);
      if (n > VEHICULO_V1.maletero) continue;
      const queda = pistas[estados[destino]!.pista]!.item === 'salto' ? 0 : n;
      if (queda >= gastados[destino]!) continue;
      gastados[destino] = queda;
      pila.push(destino);
    }
  }
  return new Set(estados.flatMap(({ pista }, i) => (gastados[i] === VEHICULO_V1.maletero && aristas[i]!.some((a) => a.necesitaSalto) ? [pista] : [])));
}

// ---------------------------------------------------------------------------
// Comprobaciones que solo miran la forma del nivel
// ---------------------------------------------------------------------------

/** Entradas sin sus tres pistas en fila, y metas fuera del centro de un túnel EUREKA. */
function tunelesIncompletos(pistas: readonly PistaNivel[], en: Buscar): PistaNivel[] {
  /** La que está `n` pistas más allá, si corre en el mismo sentido. */
  const pista = (p: PistaNivel, n: number): PistaNivel | undefined => {
    const { x, y } = alLargo(p, n);
    const q = pistas[en(x, y) ?? -1];
    return q && ejeTunel(q) === ejeTunel(p) ? q : undefined;
  };
  return pistas.filter((p) => {
    if (p.item === 'pasarNivel') return pista(p, -1)?.item !== 'tunelMeta';
    if (!esEntrada(p.item)) return false;
    const centro = pista(p, 1);
    const salida = pista(p, 2);
    const enteras = [p, centro, salida].every((q) => q?.tipo === 'tunel');
    return !enteras || salida?.item !== 'tunelSalida' || (p.item === 'tunelMeta' && centro?.item !== 'pasarNivel');
  });
}

// ---------------------------------------------------------------------------
// Análisis
// ---------------------------------------------------------------------------

export function analizar(nivel: Nivel, { limiteEstados = LIMITE_ESTADOS }: OpcionesAnalisis = {}): Analisis {
  const { pistas, inicio } = nivel;
  const en = indexar(pistas);
  const avisos: Aviso[] = [];
  const avisar = (codigo: CodigoAviso, mensaje: string, afectadas: Iterable<Casilla> = []): void => {
    if (nivel.desarrollo && SOBRE_LA_META.has(codigo)) return;
    const importancia = IMPORTANTES.has(codigo) ? 'importante' : 'leve';
    avisos.push({ codigo, importancia, mensaje, casillas: casillas(afectadas) });
  };
  /** Un solo aviso para todas las pistas con el mismo problema; ninguno si no hay. */
  const avisarSiHay = (codigo: CodigoAviso, afectadas: readonly PistaNivel[], mensaje: (n: number) => string): void => {
    if (afectadas.length) avisar(codigo, mensaje(afectadas.length), afectadas);
  };

  const partida = inicio && en(inicio.x, inicio.y);
  if (!inicio) avisar('sinInicio', 'El nivel no tiene casilla de inicio.');
  else if (partida === undefined) {
    avisar('sinInicio', `La casilla de inicio, ${textoCasilla(inicio)}, no tiene pista.`, [inicio]);
  }

  const metas = pistas.filter((p) => p.item === 'pasarNivel');
  if (!metas.length) avisar('sinMeta', 'El nivel no tiene meta: falta el túnel EUREKA.');

  avisarSiHay(
    'tunelIncompleto',
    tunelesIncompletos(pistas, en),
    (n) =>
      `${cuantas(n, 'túnel incompleto', 'túneles incompletos')}. Un túnel son tres pistas de túnel en fila, ` +
      'con la entrada a la izquierda y la salida a la derecha, o la entrada arriba y la salida abajo; en el EUREKA, la meta va en el centro.',
  );

  const con = (reglas: Partial<Reglas>): Exploracion | undefined =>
    partida === undefined ? undefined : explorar(pistas, en, partida, limiteEstados, { morir: false, tunelesAbiertos: false, romper: false, ...reglas });
  const pisadas = (e: Exploracion | undefined): Set<PistaNivel> => new Set(e?.estados.map((s) => pistas[s.pista]!));
  /** La ruta que se da no pierde ninguna vida. */
  const viva = con({});
  const exploracion = con({ morir: true });
  const romper = pistas.some((p) => p.tablero) && pistas.some((p) => p.item === 'sierra');
  const alcanzadas = pisadas(romper ? con({ morir: true, romper }) : exploracion);
  const parcial = exploracion?.parcial ?? false;

  if (exploracion && !parcial) {
    // Sin meta por falta de llaves, lo que hay tras los túneles cerrados no es otro problema.
    const sinLlave = exploracion.ruta || !metas.length ? undefined : con({ morir: true, tunelesAbiertos: true, romper });
    const faltaLlave = sinLlave?.ruta !== undefined;
    if (metas.length && !exploracion.ruta) {
      avisar(
        faltaLlave ? 'faltaLlave' : 'sinRuta',
        faltaLlave
          ? 'Falta una llave: hay camino hasta la meta, pero el jugador no puede conseguir en este nivel las llaves que necesita.'
          : 'No hay ningún camino del inicio a la meta.',
        metas,
      );
    }

    if (exploracion.ruta && !nivel.desarrollo) {
      const { siempre, soloSinSalto, malGasto } = buscarTrampas(exploracion);
      const deIndices = (indices: Iterable<number>): PistaNivel[] => [...indices].map((i) => pistas[i]!);
      avisarSiHay(
        'llaveMalGastada',
        deIndices(malGasto),
        (n) => `Quien gaste su llave en ${n === 1 ? 'esta boca' : 'una de estas bocas'} ya no podrá llegar a la meta en ese intento.`,
      );
      avisarSiHay(
        'encierro',
        deIndices(siempre),
        (n) => `El jugador se puede quedar encerrado en ${cuantas(n, 'pista', 'pistas')}: ni llega a la meta ni puede perder. Dale una salida o algo que lo elimine, como un abismo.`,
      );
      avisarSiHay(
        'encierroSinSalto',
        deIndices(soloSinSalto),
        (n) => `Quien llegue sin un salto se queda encerrado en ${cuantas(n, 'pista', 'pistas')}: ni llega a la meta ni puede perder.`,
      );
      avisarSiHay(
        'maleteroCorto',
        deIndices(rampasSinSitio(exploracion, pistas)),
        () => `Para llegar a la meta hay que llevar más de ${VEHICULO_V1.maletero} saltos a la vez, y en el coche inicial no caben. Pon otro por el camino, antes de la rampa donde falta.`,
      );
    }

    const abiertas = faltaLlave ? pisadas(sinLlave) : alcanzadas;
    const perdidas = pistas.filter((p) => !abiertas.has(p) && !esHueco(p));
    const bloquesVisitados = new Set([...abiertas].map((p) => p.bloque));
    const enteros = ordenarBloques(new Set(perdidas.map((p) => p.bloque).filter((b) => !bloquesVisitados.has(b))));
    avisarSiHay(
      'inalcanzable',
      perdidas,
      (n) =>
        `${cuantas(n, 'pista a la que', 'pistas a las que')} no se puede llegar desde el inicio.` +
        (enteros.length
          ? ` Sin alcanzar por completo: ${enteros.length === 1 ? ZONA.el : ZONA.los} ${enumerar(enteros.map(nombreBloque))}.`
          : ''),
    );
  }

  if (exploracion && !parcial) {
    avisarSiHay(
      'secretoInalcanzable',
      pistas.filter((p) => (p.secreto || p.itemSecreto) && !alcanzadas.has(p) && !esHueco(p)),
      (n) => `${cuantas(n, 'casilla con secreto a la que', 'casillas con secretos a las que')} no se puede llegar: nadie completaría el recuento.`,
    );
  }

  const conArmas = new Set(pistas.filter((p) => esArma(p.item)).map((p) => p.bloque));
  avisarSiHay(
    'jefeSinArmas',
    pistas.filter((p) => p.item === 'jefe1' && !conArmas.has(p.bloque)),
    (n) => `${cuantas(n, 'jefe', 'jefes')} sin ninguna TNT ni sierra en su ${ZONA.uno}: si al jugador se le acaban, no aparecerán más.`,
  );

  const conJefe = new Set(pistas.filter((p) => p.item === 'jefe1').map((p) => p.bloque));
  avisarSiHay(
    'compuertaSinJefe',
    pistas.filter((p) => p.compuertas?.length && !conJefe.has(p.bloque)),
    (n) => `${cuantas(n, 'pista tiene', 'pistas tienen')} una compuerta en ${ZONA.un} sin jefe: no se cerrará nunca.`,
  );

  avisarSiHay(
    'cartelVacio',
    pistas.filter((p) => p.item === 'cartel' && !p.texto),
    (n) => `${cuantas(n, 'cartel', 'carteles')} sin nada escrito: al pasar no se leerá nada.`,
  );

  // Primero los importantes; entre iguales, el orden en que se han comprobado.
  avisos.sort((a, b) => Number(b.importancia === 'importante') - Number(a.importancia === 'importante'));

  return {
    ...(viva?.ruta && { ruta: viva.ruta }),
    alcanzables: casillas(alcanzadas),
    parcial,
    avisos,
  };
}
