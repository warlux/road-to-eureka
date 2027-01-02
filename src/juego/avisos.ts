// Lo que se acaba de conseguir: qué avisos hay, cuánto suman y por dónde van (plan, 5.9). Sin DOM ni Phaser.
import { ITEMS, type ItemId } from '../nucleo/items.ts';
import { AVISO, AVISO_DE } from './ajustes.ts';
import { NOMBRE_AVISO, textoDinero } from './resumenHud.ts';

export interface Aviso {
  readonly item: ItemId;
  /** Unidades, o dinero. */
  cantidad: number;
  /** Ms que lleva en su fase. */
  t: number;
  fase: 'sube' | 'espera' | 'vuela';
  /** Ms desde la última vez que se le sumó algo. */
  desdeSuma: number;
}

/** Cuánto da el item al recogerlo, o `null` si no es algo que se gana. */
export function ganancia(item: ItemId): number | null {
  const { efecto } = ITEMS[item];
  if (efecto.tipo === 'dinero') return efecto.cantidad;
  if (efecto.tipo === 'reparar') return efecto.unidades;
  return efecto.tipo === 'sumarItem' || efecto.tipo === 'hallazgo' ? 1 : null;
}

export const textoAviso = ({ item, cantidad }: Pick<Aviso, 'item' | 'cantidad'>): string =>
  ITEMS[item].efecto.tipo === 'dinero' ? `+${textoDinero(cantidad)}` : item === 'pieza' ? NOMBRE_AVISO.pieza! : `${NOMBRE_AVISO[item] ?? item} +${cantidad}`;

/** Items que se celebran: brillan y detienen el juego un instante. */
export const esEspecial = (item: ItemId): boolean => item === 'llaveN' || item === 'diamante' || item === 'llaveFantasma' || ITEMS[item].efecto.tipo === 'hallazgo';

/** `true` si al recogerlo el juego se detiene. De la llave fantasma, solo la primera. */
export const esMomento = (item: ItemId, conociaFantasma: boolean): boolean => esEspecial(item) && !(item === 'llaveFantasma' && conociaFantasma);

export const aspecto = (item: ItemId): (typeof AVISO_DE)[keyof typeof AVISO_DE] =>
  AVISO_DE[esEspecial(item) ? 'especial' : item === 'moneda' ? 'moneda' : 'normal'];

const duracion = ({ item, fase }: Aviso): number =>
  fase === 'espera' ? aspecto(item).esperaMs : fase === 'sube' ? AVISO.subeMs : AVISO.vuelaMs;

/**
 * Avisos en pantalla. Sobre el carro hay uno como mucho: lo que se recoge seguido del mismo item se suma en él,
 * y si es de otro, el anterior sale volando ya.
 */
export class Avisos {
  lista: Aviso[] = [];

  agregar(item: ItemId, cantidad: number): Aviso {
    const quieto = this.lista.find((a) => a.fase !== 'vuela');
    if (quieto?.item === item) {
      quieto.cantidad += cantidad;
      quieto.desdeSuma = 0;
      if (quieto.fase === 'espera') quieto.t = 0;
      return quieto;
    }
    if (quieto) Object.assign(quieto, { fase: 'vuela', t: 0 });
    const nuevo: Aviso = { item, cantidad, t: 0, fase: 'sube', desdeSuma: 0 };
    this.lista.push(nuevo);
    return nuevo;
  }

  /** Devuelve los que han llegado a su casilla, que ya no están en la lista. */
  avanzar(delta: number): Aviso[] {
    const llegados: Aviso[] = [];
    for (const a of this.lista) {
      a.t += delta;
      a.desdeSuma += delta;
      while (a.t >= duracion(a)) {
        a.t -= duracion(a);
        if (a.fase === 'vuela') {
          llegados.push(a);
          break;
        }
        a.fase = a.fase === 'sube' ? 'espera' : 'vuela';
      }
    }
    this.lista = this.lista.filter((a) => !llegados.includes(a));
    return llegados;
  }

  limpiar(): void {
    this.lista = [];
  }
}

/** De 0 a 1: cuánto de su fase lleva. */
export const avance = (a: Aviso): number => Math.min(1, a.t / duracion(a));
