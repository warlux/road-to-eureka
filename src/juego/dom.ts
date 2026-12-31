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

/** Recuerda una tecla. Solo se ve con las ayudas encendidas: en Opciones, o en un nivel de práctica. */
export const ayudaTecla = (nombre: string): HTMLElement => elemento('kbd', 'solo-ayuda', nombre);

/** Botón que hace lo mismo que una tecla. No coge el foco: Espacio seguiría pulsándolo durante el juego. */
export function botonSuelto(texto: string, accion: () => void, { clase = '', tecla = '' } = {}): HTMLButtonElement {
  const boton = elemento('button', clase, texto);
  if (tecla) boton.append(ayudaTecla(tecla));
  boton.type = 'button';
  boton.tabIndex = -1;
  boton.addEventListener('pointerdown', (e) => e.preventDefault());
  boton.addEventListener('mousedown', (e) => e.preventDefault());
  boton.addEventListener('click', accion);
  return boton;
}

/** Botón del sonido: tachado si está en silencio. */
export function marcarSilencio(boton: HTMLElement, silencio: boolean): void {
  boton.classList.toggle('callado', silencio);
  boton.title = silencio ? 'Activar el sonido (N)' : 'Silenciar (N)';
}
