// Cómo está el nivel, en una línea (plan, T7.10). Sin DOM. A medio hacer no se riñe: se dice qué falta para poder jugarlo.
import type { Aviso, CodigoAviso } from '../nucleo/analisis.ts';
import type { Casilla, Nivel } from '../nucleo/nivel.ts';

export interface EstadoNivel {
  readonly tono: 'bien' | 'falta' | 'avisos' | 'mirando';
  readonly texto: string;
  /** Lo que se ve al abrirla. */
  readonly avisos: readonly Aviso[];
  /** Casillas con algo que ya se puede arreglar ahí mismo. */
  readonly marcas: readonly Casilla[];
}

/** Lo que impide llegar al final, dicho como lo que falta por hacer. */
const FALTA: Partial<Record<CodigoAviso, string>> = {
  sinInicio: 'el inicio',
  sinMeta: 'el túnel EUREKA',
  sinRuta: 'unir el camino con EUREKA',
  faltaLlave: 'una llave',
  tunelIncompleto: 'completar un túnel',
};
/** De eso, lo que ya señala una casilla. */
const EN_SU_SITIO: ReadonlySet<CodigoAviso> = new Set(['tunelIncompleto', 'sinInicio']);

const enumerar = (cosas: readonly string[]): string => (cosas.length < 2 ? cosas.join('') : `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}`);

/** `respuesta`: el último análisis, o `null` si aún no hay ninguno. */
export function estadoNivel({ pistas, desarrollo }: Nivel, respuesta: { readonly avisos: readonly Aviso[]; readonly parcial: boolean } | null): EstadoNivel {
  if (!pistas.length) return { tono: 'falta', texto: 'Traza un camino para empezar', avisos: [], marcas: [] };
  if (!respuesta) return { tono: 'mirando', texto: 'Mirando cómo está…', avisos: [], marcas: [] };
  const faltan = respuesta.avisos.filter((a) => FALTA[a.codigo]);
  if (faltan.length) {
    return {
      tono: 'falta',
      texto: `Para jugarlo falta: ${enumerar(faltan.map((a) => FALTA[a.codigo]!))}`,
      avisos: faltan,
      marcas: faltan.filter((a) => EN_SU_SITIO.has(a.codigo)).flatMap((a) => a.casillas),
    };
  }
  const { avisos, parcial } = respuesta;
  const base = desarrollo ? 'Nivel de desarrollo' : parcial ? 'Es muy grande para comprobarlo entero' : 'Se puede completar';
  const cuantos = avisos.length === 1 ? '1 aviso' : `${avisos.length} avisos`;
  return { tono: avisos.length ? 'avisos' : 'bien', texto: avisos.length ? `${base} · ${cuantos}` : base, avisos, marcas: avisos.flatMap((a) => a.casillas) };
}
