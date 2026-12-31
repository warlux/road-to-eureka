// Textos libres que pone quien hace un nivel: su nombre (plan, 5.22) y lo que dicen sus carteles (5.23). Con acentos, espacios y emojis.
// Son solo texto, y pueden venir de un archivo ajeno.

export const NOMBRE_MAX = 60;
/** Lo que se alcanza a leer al pasar. */
export const CARTEL_MAX = 80;

/** Lo que parte la línea, lo que cambia el sentido de la lectura y las mitades de un carácter roto. */
const PROHIBIDO = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const INVISIBLE = /[\u200b\u2060\ufeff]/gu;
/** Muchos acentos sobre una letra se salen de su línea. */
const AMONTONADO = /(\p{M}{4})\p{M}+/gu;
const SE_VE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** En una línea, sin nada raro y con `max` caracteres como mucho. `undefined` si no queda nada que leer. */
function limpiar(texto: string, max: number): string | undefined {
  // Se corta antes de repasarlo: uno enorme no cuesta más que uno largo.
  const limpio = texto.slice(0, max * 20).replace(INVISIBLE, '').replace(PROHIBIDO, ' ').replace(/\s+/gu, ' ').trim().replace(AMONTONADO, '$1');
  const corto = [...limpio].slice(0, max).join('').trimEnd();
  return SE_VE.test(corto) ? corto : undefined;
}

/** El nombre de un nivel que se puede enseñar y guardar. */
export const limpiarNombre = (texto: string): string | undefined => limpiar(texto, NOMBRE_MAX);
/** Lo que dice un cartel. */
export const limpiarCartel = (texto: string): string | undefined => limpiar(texto, CARTEL_MAX);

/** Un trozo de lo que dice un cartel. `tecla`: va dibujado como una tecla. */
export interface Trozo {
  readonly texto: string;
  readonly tecla: boolean;
}

/** Parte un cartel en texto y teclas: lo que va entre corchetes, si es corto, es una tecla. Un corchete suelto es solo un corchete. */
export function trozosDeCartel(texto: string): Trozo[] {
  const partes = texto.split(/\[([^[\]\s][^[\]]{0,11})\]/u);
  return partes.map((t, i) => ({ texto: t, tecla: i % 2 === 1 })).filter((t) => t.texto);
}
