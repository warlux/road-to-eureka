// Tamaño de la interfaz y rótulos del mapa (plan, 5.19).
import { expect, test } from 'vitest';
import { areaDeJuego, escalaInterfaz, esCompacta } from '../src/juego/ajustes.ts';
import { cajaRotulo, colocarRotulo, seTocan } from '../src/juego/rotulos.ts';
import { LADOS } from '../src/nucleo/pistas.ts';

test('en la ventana del autor nada cambia; en una menor encoge, y en una mayor no crece sin límite', () => {
  const escala = (ancho: number, alto: number): number => escalaInterfaz(areaDeJuego(ancho, alto).ancho);
  expect(escala(980, 890)).toBe(1);
  expect(escala(1280, 720)).toBeCloseTo(0.81, 2);
  expect(escala(400, 360)).toBe(0.62);
  expect(escala(1920, 1080)).toBe(1.15);
  expect(escala(3840, 2160)).toBe(1.15);
  expect([[400, 360], [640, 480], [1280, 720], [980, 890]].map(([w, h]) => esCompacta(areaDeJuego(w!, h!).ancho))).toEqual([true, true, false, false]);
});

const area = { x: 0, y: 0, ancho: 400, alto: 300 };
const medidas = { ancho: 80, alto: 30 };
const centro = { x: 200, y: 150 };

test('cada lado coloca el rótulo fuera del nodo y centrado con él', () => {
  expect(LADOS.map((l) => cajaRotulo(centro, 40, medidas, l))).toEqual([
    { x: 160, y: 80, ...medidas }, { x: 160, y: 190, ...medidas }, { x: 240, y: 135, ...medidas }, { x: 80, y: 135, ...medidas },
  ]);
});

test('va a su lado preferido; si lo tapa un marcador o se sale, a otro; y si no cabe en ninguno, no se ve', () => {
  expect(colocarRotulo(centro, 40, medidas, 'N', area, [])).toEqual(cajaRotulo(centro, 40, medidas, 'N'));
  const panel = { x: 0, y: 0, ancho: 400, alto: 100 };
  const movido = colocarRotulo(centro, 40, medidas, 'N', area, [panel])!;
  expect(movido).toEqual(cajaRotulo(centro, 40, medidas, 'S'));
  expect(seTocan(movido, panel)).toBe(false);
  expect(colocarRotulo({ x: 200, y: 20 }, 40, medidas, 'N', area, [])).toEqual(cajaRotulo({ x: 200, y: 20 }, 40, medidas, 'S'));
  expect(colocarRotulo(centro, 40, medidas, 'N', area, [area])).toBeNull();
  expect(colocarRotulo({ x: -300, y: 150 }, 40, medidas, 'E', area, [])).toBeNull();
});
