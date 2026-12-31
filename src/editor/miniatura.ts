// Dibujo en pequeño de un nivel, para las listas (plan, T7.6 y T7.9).
import type { Nivel } from '../nucleo/nivel.ts';
import { pintarNivel, trazarPlano, type Imagenes } from './dibujo.ts';
import type { Medidas } from './vista.ts';

/** El nivel recortado a sus pistas, como en el juego. `medidas`: las del dibujo, en px de la página. */
export function pintarMiniatura(canvas: HTMLCanvasElement, nivel: Nivel, imagenes: Imagenes, medidas: Medidas): void {
  const escala = window.devicePixelRatio || 1;
  const [ancho, alto] = [Math.round(medidas.ancho * escala), Math.round(medidas.alto * escala)];
  Object.assign(canvas, { width: ancho, height: alto });
  const casillas = nivel.pistas.length ? nivel.pistas : [{ x: 0, y: 0 }, { x: nivel.ancho - 1, y: nivel.alto - 1 }];
  let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
  for (const { x, y } of casillas) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  const lado = Math.min(ancho / (x1 - x0 + 0.6), alto / (y1 - y0 + 0.6), (medidas.alto / 4) * escala);
  const encuadre = { x: Math.round(ancho / 2 - ((x0 + x1) / 2) * lado), y: Math.round(alto / 2 - ((y0 + y1) / 2) * lado), lado, escala };
  pintarNivel(canvas.getContext('2d')!, trazarPlano(nivel), imagenes, encuadre, { ancho, alto }, { colores: false, marcas: null, sinRejilla: true });
}
