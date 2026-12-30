// Lee y escribe los archivos de los niveles (plan, T7.6). Lo usa el complemento de Vite, y nada de lo que recibe es de fiar:
// solo toca `<id>.json` dentro de la carpeta que se le da, y solo guarda lo que el juego sabe leer.
import { closeSync, existsSync, fsyncSync, lstatSync, openSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { ErrorNivel, escribirNivel, idValido, leerNivel } from '../src/nucleo/nivel.ts';

const ARCHIVO = /^([a-z0-9_-]+)\.json$/;

/** Texto de todos los niveles, por su id. Se leen también los estropeados. */
export function leerTodos(carpeta: string): Record<string, string> {
  const textos: Record<string, string> = {};
  for (const nombre of readdirSync(carpeta).sort()) {
    const id = ARCHIVO.exec(nombre)?.[1];
    if (id && lstatSync(`${carpeta}/${nombre}`).isFile()) textos[id] = readFileSync(`${carpeta}/${nombre}`, 'utf8');
  }
  return textos;
}

export type Guardado =
  | { readonly estado: 'guardado'; readonly texto: string }
  /** Ya hay uno, y quien guarda no lo sabía; o el que hay no es el que abrió. `texto`: el de ahora, o `null` si lo han borrado. */
  | { readonly estado: 'existe' | 'cambiado'; readonly texto: string | null }
  | { readonly estado: 'rechazado'; readonly motivo: string };

/** Git puede haber cambiado los finales de línea: eso no es otro nivel. */
const mismo = (a: string | null, b: string | null): boolean => a?.replaceAll('\r\n', '\n') === b?.replaceAll('\r\n', '\n');

let serie = 0;

/** `peticion`: `{ id, texto, base }`. `base` es lo que se cree que hay en el archivo, o `null` si se cree que no existe: para sustituir otra cosa hay que haberla visto. */
export function guardarNivel(carpeta: string, peticion: unknown): Guardado {
  const rechazar = (motivo: string): Guardado => ({ estado: 'rechazado', motivo });
  if (typeof peticion !== 'object' || peticion === null) return rechazar('la petición no se entiende');
  const { id, texto, base } = peticion as Record<string, unknown>;
  if (typeof id !== 'string' || !idValido(id)) return rechazar('el nombre no vale para un archivo');
  if (typeof texto !== 'string' || (base !== null && typeof base !== 'string')) return rechazar('la petición no se entiende');
  let limpio: string;
  try {
    const nivel = leerNivel(texto);
    if (nivel.id !== id) return rechazar(`el nivel dice llamarse "${nivel.id}" y se iba a guardar como "${id}"`);
    limpio = escribirNivel(nivel);
  } catch (error) {
    return rechazar(error instanceof ErrorNivel ? error.message : 'el nivel no se puede leer');
  }

  // Windows no distingue mayúsculas: `N2.json` es el mismo archivo que `n2.json`.
  const nombre = readdirSync(carpeta).find((n) => n.toLowerCase() === `${id}.json`);
  const ruta = `${carpeta}/${id}.json`;
  if (nombre !== undefined && (nombre !== `${id}.json` || !lstatSync(ruta).isFile())) return rechazar(`"${nombre}" no es un archivo de nivel normal`);
  const actual = nombre === undefined ? null : readFileSync(ruta, 'utf8');
  if (!mismo(actual, base as string | null)) return { estado: base === null ? 'existe' : 'cambiado', texto: actual };

  escribirEntero(ruta, limpio);
  return { estado: 'guardado', texto: limpio };
}

/** Windows no deja sustituir un archivo mientras otro programa lo lee, como un antivirus o el IDE. Dura un instante: se repite hasta un segundo. */
function sustituir(aparte: string, ruta: string): void {
  for (let quedan = 40; ; quedan--) {
    try {
      return renameSync(aparte, ruta);
    } catch (error) {
      if (!quedan || !['EPERM', 'EACCES', 'EBUSY'].includes((error as { code?: string }).code ?? '')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}

/** Escribe aparte y cambia el nombre al final: con un corte a medias queda el archivo de antes, entero. */
function escribirEntero(ruta: string, texto: string): void {
  const aparte = `${ruta}.${Date.now()}-${serie++}.tmp`;
  try {
    const archivo = openSync(aparte, 'wx');
    try {
      writeFileSync(archivo, texto);
      fsyncSync(archivo);
    } finally {
      closeSync(archivo);
    }
    sustituir(aparte, ruta);
  } finally {
    if (existsSync(aparte)) unlinkSync(aparte);
  }
}
