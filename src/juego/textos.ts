// Textos que dependen de la partida. Sin DOM.

/** «Secretos: 1 de 2». Sin completar el nivel no se dice cuántos hay (5.11). */
export function textoSecretos({ encontrados, total }: { readonly encontrados: number; readonly total: number | null }): string {
  if (total === null) return encontrados ? `Secretos: ${encontrados} de ?` : '';
  return total ? `Secretos: ${encontrados} de ${total}` : '';
}
