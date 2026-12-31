// Nombre libre de un nivel (plan, 5.22): con acentos, espacios y emojis. Es solo texto, y puede venir de un archivo ajeno.

export const NOMBRE_MAX = 60;

/** Lo que parte la línea, lo que cambia el sentido de la lectura y las mitades de un carácter roto. */
const PROHIBIDO = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const INVISIBLE = /[\u200b\u2060\ufeff]/gu;
/** Muchos acentos sobre una letra se salen de su línea. */
const AMONTONADO = /(\p{M}{4})\p{M}+/gu;
const SE_VE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** El nombre que se puede enseñar y guardar. `undefined` si no queda nada que leer. */
export function limpiarNombre(texto: string): string | undefined {
  // Se corta antes de repasarlo: uno enorme no cuesta más que uno largo.
  const limpio = texto.slice(0, NOMBRE_MAX * 20).replace(INVISIBLE, '').replace(PROHIBIDO, ' ').replace(/\s+/gu, ' ').trim().replace(AMONTONADO, '$1');
  const corto = [...limpio].slice(0, NOMBRE_MAX).join('').trimEnd();
  return SE_VE.test(corto) ? corto : undefined;
}
