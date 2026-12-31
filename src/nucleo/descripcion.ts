// Texto que describe una casilla, igual en el juego y en el editor (plan, 9.1).
import type { ItemId } from './items.ts';
import { ejeTunel, type Casilla, type PistaNivel } from './nivel.ts';
import { ZONA } from './palabras.ts';
import type { Lado } from './pistas.ts';

export const NOMBRE_LADO: Readonly<Record<Lado, string>> = { N: 'norte', S: 'sur', E: 'este', O: 'oeste' };

/** Letra de una columna: `A` a `Z`, `AA`, `AB`… */
export function letraColumna(x: number): string {
  let letras = '';
  for (let n = x + 1; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras;
}

/** Como en el ajedrez: letra de columna y número de fila desde 1. La `x: 6, y: 19` de un archivo es `G20`. */
export const textoCasilla = ({ x, y }: Casilla): string => `${letraColumna(x)}${y + 1}`;

/** Al revés: admite `G20`, `g 20` y, como en los archivos, `6,19` y `(6, 19)`. `null` si no es una casilla. */
export function leerCasilla(texto: string): Casilla | null {
  const letras = /^\s*([a-z]{1,3})\s*[-,;]?\s*(\d{1,6})\s*$/i.exec(texto);
  if (letras) {
    const y = Number(letras[2]) - 1;
    const x = [...letras[1]!.toUpperCase()].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
    return y < 0 ? null : { x, y };
  }
  const partes = /^\s*\(?\s*(\d{1,6})\s*[\s,;]\s*(\d{1,6})\s*\)?\s*$/.exec(texto);
  return partes ? { x: Number(partes[1]), y: Number(partes[2]) } : null;
}

const lados = (cuales: readonly Lado[]): string => cuales.map((l) => NOMBRE_LADO[l]).join(' y ');

function pieza(p: PistaNivel): string[] {
  const { tipo, flechas, compuertas = [], rampa, tablero } = p;
  const que = rampa ? `rampa ${NOMBRE_LADO[rampa]}` : tablero ? `puente ${tablero === 'H' ? 'horizontal' : 'vertical'}` : tipo === 'tunel' ? (ejeTunel(p) === 'V' ? 'túnel vertical' : 'túnel') : tipo;
  return [que, ...(flechas.length ? [`solo entrar: ${lados(flechas)}`] : []), ...(compuertas.length ? [`compuerta: ${lados(compuertas)}`] : [])];
}

/** Por ejemplo, `G20 · zona 25 · rampa norte`. Añade el item si lo hay, con el nombre que se le dé. */
export function describirPista(p: PistaNivel, nombrar: (item: ItemId) => string = (item) => item): string {
  return [textoCasilla(p), `${ZONA.uno} ${p.bloque}`, ...pieza(p), ...(p.item ? [nombrar(p.item)] : [])].join(' · ');
}
