// Preguntas en una ventana encima del editor. Escape es siempre la respuesta que no cambia nada.
import { elemento } from '../juego/dom.ts';

export interface Respuesta<T> {
  readonly texto: string;
  readonly valor: T;
  /** Se pierde algo. */
  readonly peligro?: boolean;
}

/** Abre una ventana y espera a que se cierre. `null`: se ha cancelado. Quien la llena recibe cómo cerrarla. */
export function abrirVentana<T>(titulo: string, clase: string, llenar: (cerrar: (valor: T | null) => void) => readonly Node[]): Promise<T | null> {
  return new Promise((resolver) => {
    const ventana = elemento('dialog', `dialogo ${clase}`.trim());
    let valor: T | null = null;
    const cerrar = (v: T | null): void => {
      valor = v;
      ventana.close();
    };
    ventana.setAttribute('aria-label', titulo);
    ventana.append(elemento('h2', '', titulo), ...llenar(cerrar));
    // Un clic fuera de la ventana cancela.
    ventana.addEventListener('pointerdown', (e) => {
      const { left, right, top, bottom } = ventana.getBoundingClientRect();
      if (e.target === ventana && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)) cerrar(null);
    });
    ventana.addEventListener('close', () => {
      ventana.remove();
      resolver(valor);
    });
    document.querySelector('#editor')!.append(ventana);
    ventana.showModal();
  });
}

/** Sin respuestas, solo informa. El foco va a la primera que no haga perder nada: un Enter de más no puede borrar. */
export function preguntar<T>(titulo: string, lineas: readonly string[], respuestas: readonly Respuesta<T>[], cancelar = respuestas.length ? 'Cancelar' : 'Entendido'): Promise<T | null> {
  return abrirVentana<T>(titulo, '', (cerrar) => {
    const botones = elemento('div', 'botones');
    for (const { texto, valor, peligro } of respuestas) botones.append(boton(texto, () => cerrar(valor), peligro ? 'peligro' : ''));
    botones.append(boton(cancelar, () => cerrar(null)));
    botones.querySelector<HTMLButtonElement>('button:not(.peligro)')!.autofocus = true;
    return [...lineas.map((l) => elemento('p', '', l)), botones];
  });
}

/** Pide un texto. `revisar` devuelve por qué no vale, o `''`. `segun`: lo que se dice debajo mientras se escribe. */
export function pedirTexto(titulo: string, ayuda: string, inicial: string, aceptar: string, revisar: (texto: string) => string, segun?: (texto: string) => string): Promise<string | null> {
  return abrirVentana<string>(titulo, '', (cerrar) => {
    const formulario = elemento('form');
    const campo = elemento('input');
    campo.value = inicial;
    campo.setAttribute('aria-label', titulo);
    campo.spellcheck = false;
    const fallo = elemento('p', 'fallo');
    fallo.setAttribute('role', 'alert');
    const botones = elemento('div', 'botones');
    const si = elemento('button', '', aceptar);
    botones.append(si, boton('Cancelar', () => cerrar(null)));
    const nota = elemento('p', 'segun');
    const anotar = (): void => void (nota.textContent = segun?.(campo.value.trim()) ?? '');
    anotar();
    formulario.append(elemento('p', '', ayuda), campo, ...(segun ? [nota] : []), fallo, botones);
    campo.addEventListener('input', () => {
      fallo.textContent = '';
      anotar();
    });
    formulario.addEventListener('submit', (e) => {
      e.preventDefault();
      const texto = campo.value.trim();
      const motivo = revisar(texto);
      if (motivo) fallo.textContent = motivo;
      else cerrar(texto);
    });
    requestAnimationFrame(() => campo.select());
    return [formulario];
  });
}

export function boton(texto: string, accion: () => void, clase = ''): HTMLButtonElement {
  const b = elemento('button', clase, texto);
  b.type = 'button';
  b.addEventListener('click', accion);
  return b;
}

/** Hay una ventana abierta: los atajos del editor no valen. */
export const hayDialogo = (): boolean => document.querySelector('dialog[open]') !== null;
