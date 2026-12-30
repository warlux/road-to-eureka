// Analiza un nivel sin parar la página (plan, T7.5).
import { analizar } from '../nucleo/analisis.ts';
import type { Pedido, Respuesta } from './Validador.ts';

self.addEventListener('message', ({ data: { numero, nivel } }: MessageEvent<Pedido>) => {
  const { avisos, parcial } = analizar(nivel);
  self.postMessage({ numero, avisos, parcial } satisfies Respuesta);
});
