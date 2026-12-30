// Ayudas para crear los elementos HTML de la interfaz.

export function elemento<T extends keyof HTMLElementTagNameMap>(etiqueta: T, clase = '', texto = ''): HTMLElementTagNameMap[T] {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
}

/** Dibujo de un item o de un indicador. El tamaño lo da la hoja de estilo. */
export function icono(ruta: string, clase = ''): HTMLElement {
  const i = elemento('span', `icono ${clase}`.trim());
  i.style.backgroundImage = `url("${ruta}")`;
  return i;
}
