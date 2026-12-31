// Lee un nivel que viene de fuera (plan, 5.22). Nada de lo que trae es de fiar: puede estar roto, ser enorme o buscar que algo falle.
import { textoCasilla } from '../nucleo/descripcion.ts';
import { ZONA } from '../nucleo/palabras.ts';
import { ErrorNivel, leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { limpiarNombre } from '../nucleo/nombre.ts';

/** Un nivel de 200 × 200 lleno ocupa unos 4 MB. */
export const PESO_MAX = 8_000_000;
/** Casillas por lado, como en el editor. */
export const LADO_MAX = 200;
const BLOQUE_MAX = 40;
/** Fallos que se enseñan. */
const FALLOS_MAX = 6;

export function leerAjeno(texto: string): Nivel {
  if (texto.length > PESO_MAX) throw new ErrorNivel(['el archivo es demasiado grande para ser un nivel']);
  const nivel = leerNivel(texto.replace(/^\uFEFF/, ''));
  if (nivel.ancho > LADO_MAX || nivel.alto > LADO_MAX) throw new ErrorNivel([`mide ${nivel.ancho} × ${nivel.alto}, y un nivel tiene como mucho ${LADO_MAX} casillas por lado`]);
  const raro = nivel.pistas.find((p) => p.bloque.length > BLOQUE_MAX);
  if (raro) throw new ErrorNivel([`la casilla ${textoCasilla(raro)} tiene un nombre de ${ZONA.uno} demasiado largo`]);
  return nivel;
}

/** Lo mismo, desde el archivo que se ha elegido. Uno enorme ni se lee. Sin nombre propio, vale el del archivo. */
export async function leerArchivo(archivo: File): Promise<Nivel> {
  if (archivo.size > PESO_MAX) throw new ErrorNivel(['el archivo es demasiado grande para ser un nivel']);
  const nivel = leerAjeno(await archivo.text());
  const nombre = nivel.nombre ?? limpiarNombre(archivo.name.replace(/\.json$/i, ''));
  return { ...nivel, ...(nombre !== undefined && { nombre }) };
}

/** Lo que dice el lector habla de columnas, filas y campos del archivo; aquí se dice como en el editor. */
const enCristiano = (fallo: string): string =>
  fallo.replace(/casilla \((\d+), (\d+)\)/g, (_, x: string, y: string) => `casilla ${textoCasilla({ x: Number(x), y: Number(y) })}`).replace(/, bloque: /, `, ${ZONA.uno}: `);

/** Por qué no se ha podido, en unas líneas cortas. */
export function fallosDe(error: unknown): string[] {
  const fallos = (error instanceof ErrorNivel ? error.errores : [error instanceof Error ? error.message : String(error)]).map(enCristiano).map((f) => (f.length > 200 ? `${f.slice(0, 200)}…` : f));
  return [...fallos.slice(0, FALLOS_MAX), ...(fallos.length > FALLOS_MAX ? [`Y ${fallos.length - FALLOS_MAX} fallos más.`] : [])];
}

/** Nombre del archivo al exportar: el del nivel, sin lo que Windows no admite. */
export const nombreDeArchivo = (nombre: string): string => `${nombre.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'nivel'}.json`;
