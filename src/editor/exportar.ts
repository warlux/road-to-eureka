// Lleva un nivel a las descargas.
import { elemento } from '../juego/dom.ts';

export function descargar(archivo: string, texto: string): void {
  const enlace = elemento('a');
  enlace.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  enlace.download = archivo;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
}

/** Deja elegir un archivo. Si se cancela, no pasa nada. */
export function pedirArchivo(alElegir: (archivo: File) => void): void {
  const campo = elemento('input');
  campo.type = 'file';
  campo.accept = '.json,application/json';
  campo.addEventListener('change', () => campo.files?.[0] && alElegir(campo.files[0]));
  campo.click();
}
