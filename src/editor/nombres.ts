// Nombres de los niveles del juego (plan, T7.10): se escribe el que se quiera, y de él sale el de su archivo. Sin DOM.
import { ID_MAX, idValido } from '../nucleo/nivel.ts';

/** «Nivel prueba» → `nivel-prueba`. Uno que ya vale se queda igual. */
export function archivoDe(nombre: string): string {
  if (idValido(nombre)) return nombre;
  const limpio = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9_]+/g, '-').slice(0, ID_MAX).replace(/^-+|-+$/g, '');
  return idValido(limpio) ? limpio : `nivel${limpio && `-${limpio}`}`.slice(0, ID_MAX);
}
