// Piezas de la paleta, en sus tres pestañas (plan, 9.1). Sin DOM.
import type { DibujoItem } from '../juego/imagenesItems.ts';
import type { Muralla } from '../nucleo/muros.ts';
import type { ItemId } from '../nucleo/items.ts';
import { desdeModeloV1, type FormaPista, type Tablero } from '../nucleo/pistas.ts';
import type { ItemNivel } from './comandos.ts';
import type { Sello } from './sellos.ts';

export interface Pieza {
  readonly nombre: string;
  readonly sello: Sello;
  /** Solo sirve en los niveles del juego: en uno propio no hay partida a la que le valga. */
  readonly soloDelJuego?: true;
}

export interface Pestana {
  readonly nombre: 'Pistas' | 'Objetos' | 'Especiales';
  readonly piezas: readonly Pieza[];
}

const forma = (nombre: string, modelo: string): Pieza => ({ nombre, sello: { clase: 'pieza', partes: [{ forma: desdeModeloV1(modelo) }] } });
const objeto = (nombre: string, item: ItemNivel & (DibujoItem | Muralla) | 'jefe1'): Pieza => ({ nombre, sello: { clase: 'objeto', item } });
const TRAMO: Readonly<Record<Tablero, FormaPista>> = { H: desdeModeloV1('pRectaTunel'), V: { tipo: 'tunel', brazos: ['N', 'S'], flechas: [] } };
const tunel = (nombre: string, eje: Tablero, items: readonly (ItemNivel | null)[]): Pieza => ({
  nombre,
  sello: { clase: 'pieza', partes: items.map((item) => ({ forma: TRAMO[eje], item })) },
});
const [CON_LLAVE, EUREKA] = [['tunel', null, 'tunelSalida'], ['tunelMeta', 'pasarNivel', 'tunelSalida']] as const;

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
      { nombre: 'Solo entrar', sello: { clase: 'limite', cual: 'flechas' } },
      { nombre: 'Compuerta', sello: { clase: 'limite', cual: 'compuertas' } },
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
      objeto('Energía', 'reparacion'),
      objeto('Llave', 'llaveN'),
      objeto('Llave fantasma', 'llaveFantasma'),
      { ...objeto('Permiso de chatarrería', 'permiso'), soloDelJuego: true },
      { ...objeto('Pieza única', 'pieza'), soloDelJuego: true },
      objeto('Bomba', 'bomba'),
      objeto('Muro', 'muro'),
      objeto('Muro grande', 'muroGrande'),
      objeto('Clavos', 'clavos'),
      objeto('Peaje', 'peaje'),
      objeto('Ladrón', 'robaObjetos'),
      objeto('Jefe', 'jefe1'),
      objeto('Cartel', 'cartel'),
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
      tunel('Túnel con llave', 'H', CON_LLAVE),
      tunel('Túnel EUREKA', 'H', EUREKA),
      tunel('Túnel con llave vertical', 'V', CON_LLAVE),
      tunel('Túnel EUREKA vertical', 'V', EUREKA),
    ],
  },
];

const NOMBRES: ReadonlyMap<ItemId, string> = new Map(
  CATALOGO.flatMap(({ piezas }) => piezas.flatMap(({ nombre, sello }) => (sello.clase === 'objeto' ? [[sello.item, nombre] as const] : []))),
);
