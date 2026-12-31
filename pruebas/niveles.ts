// Ayudas para armar niveles pequeños y para leer los de v1, que no cambian.
import { convertirNivel } from '../herramientas/niveles-v1.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import type { ItemId } from '../src/nucleo/items.ts';
import { LADOS, type Lado } from '../src/nucleo/pistas.ts';
import v1 from '../referencia/niveles.json';

type Extra = Partial<PistaNivel>;

export const pista = (x: number, y: number, brazos: string, extra: Extra = {}): PistaNivel => ({
  x,
  y,
  bloque: '1',
  tipo: 'pista',
  brazos: LADOS.filter((l) => brazos.includes(l)),
  flechas: [],
  ...extra,
});
export const tunel = (x: number, y: number, item?: PistaNivel['item'], extra: Extra = {}): PistaNivel =>
  pista(x, y, 'EO', { tipo: 'tunel', ...(item && { item }), ...extra });
export const eureka = (x: number, y: number, extra: Extra = {}): PistaNivel[] => [
  tunel(x, y, 'tunelMeta', extra),
  tunel(x + 1, y, 'pasarNivel', extra),
  tunel(x + 2, y, 'tunelSalida', extra),
];
export const nivel = (pistas: PistaNivel[], extra: Partial<Nivel> = {}): Nivel => ({
  id: 'caso',
  ancho: 20,
  alto: 20,
  inicio: { x: 0, y: 0 },
  pistas,
  ...extra,
});

/** El mismo nivel sin jefes, para probar solo el laberinto. */
export const sinJefes = (n: Nivel): Nivel => ({ ...n, pistas: n.pistas.map((p) => (p.item === 'jefe1' ? { ...p, item: undefined } : p)) });

/** Nivel de v1 convertido al vuelo. */
export const original = (id: string): Nivel => convertirNivel(v1.niveles.find((n) => n.idNivel === id)!);

/** Cambia filas por columnas: el oeste pasa a ser el norte, y el este, el sur. Hacerlo dos veces no cambia nada. */
export const TRASPUESTO: Readonly<Record<Lado, Lado>> = { N: 'O', O: 'N', S: 'E', E: 'S' };
const trasponerLados = (lados: readonly Lado[]): Lado[] => LADOS.filter((l) => lados.includes(TRASPUESTO[l]));

/** El mismo nivel cambiando filas por columnas. Sus pistas siguen en el mismo orden, así que tienen los mismos índices. */
export const traspuesto = (n: Nivel): Nivel => ({
  ...n,
  ancho: n.alto,
  alto: n.ancho,
  ...(n.inicio && { inicio: { x: n.inicio.y, y: n.inicio.x } }),
  pistas: n.pistas.map((p) => ({
    ...p,
    x: p.y,
    y: p.x,
    brazos: trasponerLados(p.brazos),
    flechas: trasponerLados(p.flechas),
    ...(p.compuertas && { compuertas: trasponerLados(p.compuertas) }),
    ...(p.rampa && { rampa: TRASPUESTO[p.rampa] }),
    ...(p.tablero && { tablero: p.tablero === 'H' ? 'V' : 'H' }),
  })),
});

/**
 * Nueve cruces unidos por tramos de tres pistas, muchos de ellos túneles, en horizontal y en vertical: con llave, EUREKA o a medias. Cada
 * cruce y lo que sale de él hacia el este y el sur es un bloque. `jefe`: hay uno en un cruce, y todo es su bloque.
 */
export function conTuneles(serie: { azar: number }, jefe = false): Nivel {
  const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
  const ITEMS_SUELTOS: readonly (ItemId | undefined)[] = ['moneda', 'salto', 'escudo', 'llaveN', 'llaveN', 'bomba', 'clavos', 'muro', 'robaObjetos', undefined, undefined, undefined];
  const pistas: PistaNivel[] = [];
  const brazos = new Map<string, Lado[]>();
  const anotar = (x: number, y: number, lado: Lado): void => void brazos.set(`${x},${y}`, [...(brazos.get(`${x},${y}`) ?? []), lado]);
  for (let fila = 0; fila < 3; fila++) {
    for (let columna = 0; columna < 3; columna++) {
      const bloque = jefe ? '1' : String(entero(4));
      for (const vertical of [false, true]) {
        if ((vertical ? fila : columna) === 2 || entero(10) === 0) continue;
        const [x, y] = [columna * 4, fila * 4];
        anotar(x, y, vertical ? 'S' : 'E');
        anotar(vertical ? x : x + 4, vertical ? y + 4 : y, vertical ? 'N' : 'O');
        const clase = entero(8);
        // De cada ocho tramos, dos son EUREKA, tres túneles con llave, uno está a medias y dos son una recta.
        const items: readonly (ItemId | undefined)[] =
          clase < 2 ? ['tunelMeta', 'pasarNivel', 'tunelSalida'] : clase < 5 ? ['tunel', undefined, 'tunelSalida'] : clase < 6 ? [undefined, undefined, 'tunelSalida'] : [0, 1, 2].map(() => ITEMS_SUELTOS[entero(ITEMS_SUELTOS.length)]);
        items.forEach((item, n) => {
          const [px, py] = vertical ? [x, y + 1 + n] : [x + 1 + n, y];
          pistas.push(pista(px, py, vertical ? 'NS' : 'EO', { bloque, tipo: clase < 6 ? 'tunel' : 'pista', ...(item && { item }) }));
        });
      }
      pistas.push(pista(columna * 4, fila * 4, '', { bloque }));
    }
  }
  const inicio = { x: 4 * entero(3), y: 4 * entero(3) };
  const casa = { x: (inicio.x + 4) % 12, y: inicio.y };
  const unidas = pistas.map((p) => (p.x % 4 || p.y % 4 ? p : { ...p, brazos: LADOS.filter((l) => brazos.get(`${p.x},${p.y}`)?.includes(l)), ...(jefe && p.x === casa.x && p.y === casa.y && { item: 'jefe1' as const }) }));
  return nivel(unidas, { id: 'conTuneles', ancho: 9, alto: 9, inicio });
}
