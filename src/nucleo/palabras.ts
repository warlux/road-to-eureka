// Cómo se le llama al usuario a lo que el código llama `bloque` (plan, D34). Está solo aquí: para cambiar la palabra en todo el
// juego y en el editor basta con estas tres líneas.
const PALABRA = { uno: 'zona', varios: 'zonas', femenina: true };

const { uno, varios, femenina: f } = PALABRA;
const mayuscula = (t: string): string => t[0]!.toUpperCase() + t.slice(1);

export const ZONA = {
  uno,
  varios,
  Uno: mayuscula(uno),
  Varios: mayuscula(varios),
  /** «la zona», «una zona», «otra zona»… */
  el: `${f ? 'la' : 'el'} ${uno}`,
  El: `${f ? 'La' : 'El'} ${uno}`,
  los: `${f ? 'las' : 'los'} ${varios}`,
  un: `${f ? 'una' : 'un'} ${uno}`,
  Un: `${f ? 'Una' : 'Un'} ${uno}`,
  otro: `${f ? 'otra' : 'otro'} ${uno}`,
  al: `${f ? 'a la' : 'al'} ${uno}`,
  /** Para lo que concuerda con ella: `enter${ZONA.o}`, `nuev${ZONA.o}`. */
  o: f ? 'a' : 'o',
  /** «la 3», «a la 3». */
  elDe: (nombre: string): string => `${f ? 'la' : 'el'} ${nombre}`,
  alDe: (nombre: string): string => `${f ? 'a la' : 'al'} ${nombre}`,
  /** Qué es, en una línea. */
  que: `${f ? 'Una' : 'Un'} ${uno} se descubre enter${f ? 'a' : 'o'} al entrar en ${f ? 'ella' : 'él'}.`,
} as const;
