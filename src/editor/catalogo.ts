// Piezas de la paleta, en sus tres pestañas (plan, 9.1). Sin DOM.
import type { DibujoItem } from '../juego/imagenesItems.ts';
import { desdeModeloV1 } from '../nucleo/pistas.ts';
import type { ItemNivel } from './comandos.ts';
import type { Sello } from './sellos.ts';

export interface Pieza {
  readonly nombre: string;
  readonly sello: Sello;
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
