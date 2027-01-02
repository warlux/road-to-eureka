// Tabla de items (plan, 6.2). Solo datos: la simulación interpreta el efecto.

export type ItemId =
  | 'moneda'
  | 'diamante'
  | 'salto'
  | 'escudo'
  | 'sierra'
  | 'tnt'
  | 'llanta'
  | 'llaveN'
  | 'llaveFantasma'
  | 'bomba'
  | 'muro'
  | 'muroGrande'
  | 'clavos'
  | 'peaje'
  | 'robaObjetos'
  | 'abismo'
  | 'tunel'
  | 'tunelMeta'
  | 'tunelSalida'
  | 'pasarNivel'
  | 'jefe1'
  | 'cartel'
  | 'permiso'
  | 'pieza'
  | 'reparacion';

/** Items que se acumulan en la bolsa del jugador. */
export type ItemContable = Extract<ItemId, 'salto' | 'escudo' | 'sierra' | 'tnt' | 'llanta' | 'llaveN' | 'llaveFantasma'>;

export type Efecto =
  | { readonly tipo: 'dinero'; readonly cantidad: number }
  /** +1 del item en la bolsa. */
  | { readonly tipo: 'sumarItem'; readonly item: ItemContable }
  | { readonly tipo: 'danio'; readonly unidades: number }
  /** Devuelve energía en el momento, sin pasar de la que cabe: no va a la bolsa. */
  | { readonly tipo: 'reparar'; readonly unidades: number }
  /** El contador no baja de 0. */
  | { readonly tipo: 'perderLlanta'; readonly cantidad: number }
  /** Si no alcanza, cobra todo lo que haya y deja pasar. */
  | { readonly tipo: 'peaje'; readonly precio: number }
  /** Quita lo ganado en este nivel. */
  | { readonly tipo: 'robo' }
  /** El escudo no protege. */
  | { readonly tipo: 'muerte' }
  /** Ver 5.5. */
  | { readonly tipo: 'tunel'; readonly parte: 'entrada' | 'meta' | 'salida' }
  | { readonly tipo: 'pasarNivel' }
  /** No se recoge: marca dónde aparece el jefe. */
  | { readonly tipo: 'aparicionJefe' }
  /** Solo se lee: ni se recoge, ni se gasta, ni frena (5.23). */
  | { readonly tipo: 'cartel' }
  /** No va a la bolsa ni se usa en el nivel: lo apunta la partida (etapa 2, 3.6 y 3.8). */
  | { readonly tipo: 'hallazgo' };

export interface DatosItem {
  readonly efecto: Efecto;
  /** Se rearma al volver a activar el bloque. */
  readonly permanente: boolean;
  readonly sierraLoDestruye: boolean;
}

const item = (efecto: Efecto, { permanente = false, sierraLoDestruye = false } = {}): DatosItem => ({
  efecto,
  permanente,
  sierraLoDestruye,
});
const sumar = (contable: ItemContable): DatosItem => item({ tipo: 'sumarItem', item: contable });
const obstaculo = (unidades: number): DatosItem => item({ tipo: 'danio', unidades }, { sierraLoDestruye: true });
const tunel = (parte: 'entrada' | 'meta' | 'salida'): DatosItem => item({ tipo: 'tunel', parte }, { permanente: true });

export const ITEMS: Readonly<Record<ItemId, DatosItem>> = {
  moneda: item({ tipo: 'dinero', cantidad: 10_000 }),
  diamante: item({ tipo: 'dinero', cantidad: 100_000 }),
  salto: sumar('salto'),
  escudo: sumar('escudo'),
  sierra: sumar('sierra'),
  tnt: sumar('tnt'),
  llanta: sumar('llanta'),
  llaveN: sumar('llaveN'),
  llaveFantasma: sumar('llaveFantasma'),
  bomba: obstaculo(1),
  muro: obstaculo(1),
  muroGrande: obstaculo(2),
  clavos: item({ tipo: 'perderLlanta', cantidad: 1 }, { permanente: true, sierraLoDestruye: true }),
  peaje: item({ tipo: 'peaje', precio: 5000 }, { permanente: true, sierraLoDestruye: true }),
  robaObjetos: item({ tipo: 'robo' }),
  abismo: item({ tipo: 'muerte' }, { permanente: true }),
  tunel: tunel('entrada'),
  tunelMeta: tunel('meta'),
  tunelSalida: tunel('salida'),
  pasarNivel: item({ tipo: 'pasarNivel' }, { permanente: true }),
  jefe1: item({ tipo: 'aparicionJefe' }),
  cartel: item({ tipo: 'cartel' }),
  permiso: item({ tipo: 'hallazgo' }),
  pieza: item({ tipo: 'hallazgo' }),
  reparacion: item({ tipo: 'reparar', unidades: 2 }),
};

/** Es bueno recogerlo: da dinero, algo para la bolsa o para la partida, o arregla el carro. */
export const seGana = (item: ItemId): boolean => ['dinero', 'sumarItem', 'hallazgo', 'reparar'].includes(ITEMS[item].efecto.tipo);

/** Solo arregla el carro. Si no le falta nada, se queda en la pista. */
export type Arreglo = Extract<ItemId, 'llanta' | 'reparacion'>;
export const esArreglo = (item: ItemId): item is Arreglo => item === 'llanta' || item === 'reparacion';

/** Objeto del mapa que perjudica a quien lo toca. */
export const esDanino = (item: ItemId): boolean => ['danio', 'perderLlanta', 'peaje', 'robo'].includes(ITEMS[item].efecto.tipo);

/** Items con los que se hiere a un jefe. */
export type Arma = Extract<ItemId, 'tnt' | 'sierra'>;
export const esArma = (id: ItemId | undefined): id is Arma => id === 'tnt' || id === 'sierra';

/** Orden en que se recorren los items que se pueden usar. `llaveN` vale por todas las llaves: la fantasma no se anuncia (5.9). */
export const SELECTOR: readonly ItemContable[] = ['salto', 'escudo', 'sierra', 'tnt', 'llaveN'];
/** Lo que va en el maletero, que tiene un límite para cada cosa (etapa 2, 3.2). Las llaves no ocupan sitio, y las llantas van puestas. */
export const EN_MALETERO = ['salto', 'escudo', 'sierra', 'tnt'] as const satisfies readonly ItemContable[];
/** Lo que vende una tienda de items (etapa 2, 3.5). Nunca llaves. */
export type Mercancia = (typeof EN_MALETERO)[number] | 'permiso';

// Nombre en `niveles.json` de v1 → item. `null`: el nombre no deja item en la pista.
const DESDE_V1: ReadonlyMap<string, ItemId | null> = new Map<string, ItemId | null>([
  ['', null],
  // Solo eran el dibujo del tablero.
  ['puenteH', null],
  ['puenteV', null],
  // El efecto lo da el tipo de pista (6.5).
  ['abismo', null],
  // Renombrados (6.2).
  ['coraza', 'escudo'],
  ['llaveS1', 'llaveFantasma'],
  ...(
    [
      'moneda',
      'diamante',
      'salto',
      'sierra',
      'tnt',
      'llanta',
      'llaveN',
      'bomba',
      'muro',
      'muroGrande',
      'clavos',
      'peaje',
      'robaObjetos',
      'tunel',
      'tunelMeta',
      'tunelSalida',
      'pasarNivel',
      'jefe1',
    ] as const
  ).map((id) => [id, id] as const),
]);

/** Item que corresponde al nombre usado por v1, o `null` si la pista queda sin item. */
export function desdeItemV1(nombre: string): ItemId | null {
  const id = DESDE_V1.get(nombre);
  if (id === undefined) throw new Error(`Item v1 desconocido: "${nombre}"`);
  return id;
}
