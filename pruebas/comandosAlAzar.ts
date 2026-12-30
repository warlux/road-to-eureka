import type { CambiosPista, Comando, ItemNivel } from '../src/editor/comandos.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { ITEMS } from '../src/nucleo/items.ts';
import type { Casilla, Nivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1, LADOS, MODELOS_V1, type FormaPista, type Lado } from '../src/nucleo/pistas.ts';
import { pista } from './niveles.ts';

const en = (x: number, y: number): Casilla => ({ x, y });

/** Comandos al azar de todas las clases, también con casillas fuera de la rejilla. */
export function crearAzar(semilla: number) {
  const serie = { azar: semilla };
  const entre = (a: number, b: number): number => a + Math.floor(siguienteAzar(serie) * (b - a + 1));
  const uno = <T>(lista: readonly T[]): T => lista[entre(0, lista.length - 1)]!;
  const lados = (): Lado[] => LADOS.filter(() => entre(0, 1));
  const items = Object.keys(ITEMS).filter((i) => i !== 'abismo') as ItemNivel[];
  const forma = (): FormaPista => desdeModeloV1(uno(MODELOS_V1));
  const casilla = ({ ancho, alto }: Nivel): Casilla => en(entre(-2, ancho + 1), entre(-2, alto + 1));
  const varias = (n: Nivel): Casilla[] => Array.from({ length: entre(1, 6) }, () => (n.pistas.length && entre(0, 3) ? uno(n.pistas) : casilla(n)));
  const cambios = (): CambiosPista =>
    uno<() => CambiosPista>([
      () => ({ bloque: String(entre(0, 40)) }),
      () => ({ item: entre(0, 2) ? uno(items) : null }),
      () => ({ secreto: !!entre(0, 1) }),
      () => ({ itemSecreto: !!entre(0, 1) }),
      () => ({ brazos: lados() }),
      () => ({ flechas: lados(), compuertas: lados() }),
      () => forma(),
    ])();
  const comando = (n: Nivel): Comando =>
    uno<() => Comando>([
      () => ({ tipo: 'forma', casilla: casilla(n), forma: forma(), bloque: String(entre(0, 9)) }),
      () => ({ tipo: 'forma', casilla: casilla(n), forma: forma(), bloque: String(entre(0, 9)) }),
      () => ({ tipo: 'poner', pistas: varias(n).map(({ x, y }) => ({ ...pista(x, y, lados().join('')), secreto: true as const, itemSecreto: true as const, item: uno(items) })) }),
      () => ({ tipo: 'cambiar', casillas: varias(n), cambios: cambios() }),
      () => ({ tipo: 'cambiar', casillas: varias(n), cambios: cambios() }),
      () => ({ tipo: 'borrar', casillas: varias(n) }),
      () => ({ tipo: 'inicio', casilla: entre(0, 4) ? casilla(n) : null }),
      () => ({ tipo: 'tamano', bordes: { [uno(LADOS)]: entre(-1, 1), [uno(LADOS)]: entre(-2, 2) } }),
      () => ({ tipo: 'datos', id: `n${entre(0, 9)}`, desarrollo: !!entre(0, 1) }),
    ])();
  return { entre, comando };
}
