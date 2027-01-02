// Lo que enseña el HUD (plan, T4.3). Sin DOM ni Phaser.
import { SELECTOR, type ItemContable, type ItemId } from '../nucleo/items.ts';
import { llantasQueFaltan, muerto } from '../nucleo/sim/danio.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { estaLleno } from '../nucleo/sim/recoger.ts';

export interface ResumenHud {
  readonly vidas: number;
  /** Acaba de morir: la vida que pierde aún está en `vidas`, porque se descuenta al reaparecer. */
  readonly muriendo: boolean;
  readonly energia: number;
  readonly energiaMax: number;
  readonly coraza: number;
  /** 0 si el vehículo no puede llevar: entonces no se enseña. */
  readonly corazaMax: number;
  readonly dinero: number;
  readonly llantas: number;
  /** Le falta alguna, y eso lo frena. */
  readonly cojo: boolean;
  readonly escudoActivo: boolean;
  readonly elegido: ItemContable | null;
  /** `null` hasta que consigue la primera: es un secreto (5.9). */
  readonly fantasmas: number | null;
  /** En el orden del selector. */
  readonly items: readonly { readonly item: ItemContable; readonly cantidad: number; /** No le cabe ni uno más. */ readonly lleno: boolean }[];
}

export function resumenHud(estado: Pick<SoloLectura<EstadoSim>, 'jugador' | 'seleccionado' | 'escudoActivo' | 'conoceFantasma' | 'reapareceEn'>): ResumenHud {
  const { jugador, seleccionado, escudoActivo, conoceFantasma } = estado;
  const { vidas, energia, coraza, vehiculo, dinero, bolsa } = jugador;
  return {
    vidas,
    muriendo: muerto(estado),
    energia,
    energiaMax: vehiculo.energiaMax,
    coraza,
    corazaMax: vehiculo.corazaMax,
    dinero,
    llantas: bolsa.llanta,
    cojo: llantasQueFaltan(jugador) > 0,
    escudoActivo,
    elegido: seleccionado,
    fantasmas: conoceFantasma ? bolsa.llaveFantasma : null,
    items: SELECTOR.map((item) => ({ item, cantidad: bolsa[item], lleno: estaLleno(jugador, item) })),
  };
}

/** `5.000`: con punto de millar siempre. `Intl` no lo pone en español con cuatro cifras. */
export const textoDinero = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

/** Nombre de una unidad, para el aviso al conseguirla. */
export const NOMBRE_AVISO: Readonly<Partial<Record<ItemId, string>>> = {
  moneda: 'Moneda',
  diamante: 'Diamante',
  salto: 'Salto',
  escudo: 'Escudo',
  sierra: 'Sierra',
  tnt: 'TNT',
  llanta: 'Llanta',
  llaveN: 'Llave',
  llaveFantasma: 'Llave fantasma',
  permiso: 'Permiso de chatarrería',
  pieza: 'Pieza única',
  reparacion: 'Energía',
};

export const NOMBRES: Readonly<Record<ItemContable, string>> = {
  salto: 'Salto',
  escudo: 'Escudo',
  sierra: 'Sierra',
  tnt: 'TNT',
  llanta: 'Llantas',
  llaveN: 'Llave',
  llaveFantasma: 'Llave fantasma',
};
