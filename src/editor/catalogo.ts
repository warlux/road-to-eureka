// Piezas de la paleta, en sus tres pestañas (plan, 9.1). Sin DOM.
import type { DibujoItem } from '../juego/imagenesItems.ts';
import type { ItemId } from '../nucleo/items.ts';
import { desdeModeloV1 } from '../nucleo/pistas.ts';
import type { ItemNivel } from './comandos.ts';
import type { Sello } from './sellos.ts';

export interface Pieza {
  readonly nombre: string;
  readonly sello: Sello;
  /** Qué hace, si el nombre no basta. */
  readonly ayuda?: string;
}

export interface Pestana {
  readonly nombre: string;
  readonly piezas: readonly Pieza[];
}

const forma = (nombre: string, modelo: string): Pieza => ({ nombre, sello: { clase: 'pieza', partes: [{ forma: desdeModeloV1(modelo) }] } });
const objeto = (nombre: string, item: ItemNivel & DibujoItem | 'jefe1'): Pieza => ({ nombre, sello: { clase: 'objeto', item } });
const tunel = (nombre: string, items: readonly (ItemNivel | null)[]): Pieza => ({
  nombre,
  sello: { clase: 'pieza', partes: items.map((item) => ({ forma: desdeModeloV1('pRectaTunel'), item })) },
});

/** Las piezas de un túnel no están sueltas en la paleta. */
const PARTES_TUNEL: Partial<Record<ItemId, string>> = { tunel: 'entrada con llave', tunelMeta: 'entrada EUREKA', pasarNivel: 'meta EUREKA', tunelSalida: 'salida' };

/** Nombre de un item para el autor: el de la paleta, nunca el interno. */
export const nombreItem = (item: ItemId): string => PARTES_TUNEL[item] ?? NOMBRES.get(item) ?? item;

export const CATALOGO: readonly Pestana[] = [
  {
    nombre: 'Pistas',
    piezas: [
      forma('Recta horizontal', 'pRectaH'),
      forma('Recta vertical', 'pRectaV'),
      forma('Cruce', 'pCruce'),
      forma('Curva norte y este', 'pCurvaNE'),
      forma('Curva norte y oeste', 'pCurvaNO'),
      forma('Curva sur y este', 'pCurvaSE'),
      forma('Curva sur y oeste', 'pCurvaSO'),
      forma('T hacia el este', 'pInterseccionTE'),
      forma('T hacia el oeste', 'pInterseccionTO'),
      forma('T hacia el norte', 'pInterseccionTN'),
      forma('T hacia el sur', 'pInterseccionTS'),
      { nombre: 'Solo entrar', sello: { clase: 'limite', cual: 'flechas' }, ayuda: 'Por ahí se entra, pero no se sale. Clic en el brazo de una pista para ponerlo o quitarlo' },
      { nombre: 'Compuerta', sello: { clase: 'limite', cual: 'compuertas' }, ayuda: 'Se cierra mientras dura la pelea con el jefe. Clic en el brazo de una pista para ponerla o quitarla' },
    ],
  },
  {
    nombre: 'Objetos',
    piezas: [
      objeto('Moneda', 'moneda'),
      objeto('Diamante', 'diamante'),
      objeto('Salto', 'salto'),
      objeto('Escudo', 'escudo'),
      objeto('Sierra', 'sierra'),
      objeto('TNT', 'tnt'),
      objeto('Llanta', 'llanta'),
      objeto('Llave', 'llaveN'),
      objeto('Llave fantasma', 'llaveFantasma'),
      objeto('Bomba', 'bomba'),
      objeto('Muro', 'muro'),
      objeto('Muro grande', 'muroGrande'),
      objeto('Clavos', 'clavos'),
      objeto('Peaje', 'peaje'),
      objeto('Ladrón', 'robaObjetos'),
      objeto('Jefe', 'jefe1'),
    ],
  },
  {
    nombre: 'Especiales',
    piezas: [
      { nombre: 'Inicio', sello: { clase: 'inicio' } },
      forma('Abismo', 'pAbismo'),
      forma('Agua', 'pAgua'),
      forma('Rampa norte', 'pSaltoN'),
      forma('Rampa sur', 'pSaltoS'),
      forma('Rampa este', 'pSaltoE'),
      forma('Rampa oeste', 'pSaltoO'),
      forma('Puente horizontal', 'pPuenteH'),
      forma('Puente vertical', 'pPuenteV'),
      tunel('Túnel con llave', ['tunel', null, 'tunelSalida']),
      tunel('Túnel EUREKA', ['tunelMeta', 'pasarNivel', 'tunelSalida']),
    ],
  },
];

const NOMBRES: ReadonlyMap<ItemId, string> = new Map(
  CATALOGO.flatMap(({ piezas }) => piezas.flatMap(({ nombre, sello }) => (sello.clase === 'objeto' ? [[sello.item, nombre] as const] : []))),
);
