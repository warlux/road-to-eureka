// La versión del juego y sus novedades (plan, 5.26). Salen de `package.json` y de `CHANGELOG.md`: aquí no se escribe ninguna de las dos.
import { version } from '../../package.json';
import registro from '../../CHANGELOG.md?raw';

export const VERSION: string = version;
/** Quien hace el juego. Es su seudónimo. */
export const AUTOR = 'Warlux';

/** Lo que cambió en una versión. */
export interface Edicion {
  readonly version: string;
  readonly fecha: string;
  readonly resumen: string;
  readonly partes: readonly { readonly titulo: string; readonly puntos: readonly string[] }[];
}

/** Lee el registro: `## versión · fecha`, un párrafo, y partes `###` con sus puntos. Lo que hay antes de la primera versión no cuenta. */
export function leerCambios(texto: string): Edicion[] {
  const [, ...ediciones] = texto.replaceAll('\r\n', '\n').split(/^## /m);
  return ediciones.map((edicion) => {
    const [cabecera = '', ...partes] = edicion.split(/^### /m);
    const [titulo = '', ...resto] = cabecera.split('\n');
    const [numero = '', fecha = ''] = titulo.split(' · ');
    return {
      version: numero.trim(),
      fecha: fecha.trim(),
      resumen: resto.join(' ').trim(),
      partes: partes.map((parte) => {
        const [nombre = '', ...lineas] = parte.split('\n');
        return { titulo: nombre.trim(), puntos: lineas.filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()) };
      }),
    };
  });
}

export const CAMBIOS: readonly Edicion[] = leerCambios(registro);
