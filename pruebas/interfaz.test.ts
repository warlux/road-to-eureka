// Tamaño de la interfaz (plan, 5.19).
import { expect, test } from 'vitest';
import { areaDeJuego, escalaInterfaz, esCompacta } from '../src/juego/ajustes.ts';

test('en la ventana del autor nada cambia; en una menor encoge, y en una mayor no crece sin límite', () => {
  const escala = (ancho: number, alto: number): number => escalaInterfaz(areaDeJuego(ancho, alto).ancho);
  expect(escala(980, 890)).toBe(1);
  expect(escala(1280, 720)).toBeCloseTo(0.81, 2);
  expect(escala(400, 360)).toBe(0.62);
  expect(escala(1920, 1080)).toBe(1.15);
  expect(escala(3840, 2160)).toBe(1.15);
  expect([[400, 360], [640, 480], [1280, 720], [980, 890]].map(([w, h]) => esCompacta(areaDeJuego(w!, h!).ancho))).toEqual([true, true, false, false]);
});
