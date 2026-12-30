// Guía hacia el jefe (plan, 5.14).
import { describe, expect, test } from 'vitest';
import { colocarGuia, fueraDeVista, type Rect } from '../src/juego/guia.ts';

const AREA: Rect = { x: 100, y: 0, ancho: 980, alto: 890 };
const R = 37;
/** Como a 980×890: estado, minimapa con sus botones, items y la vida del jefe. */
const MARCADORES: Rect[] = [
  { x: 112, y: 12, ancho: 158, alto: 145 }, { x: 884, y: 12, ancho: 184, alto: 184 }, { x: 884, y: 204, ancho: 184, alto: 26 },
  { x: 430, y: 780, ancho: 320, alto: 98 }, { x: 440, y: 12, ancho: 300, alto: 40 },
];

describe('guía hacia el jefe', () => {
  test('en el borde, en su dirección y apuntándole', () => {
    expect(colocarGuia(AREA, { x: 5000, y: 445 }, R, [])).toMatchObject({ x: 1080 - R - 6, y: 445, angulo: 0 });
    const abajo = colocarGuia(AREA, { x: 590, y: 5000 }, R, []);
    expect(abajo.y).toBe(890 - R - 6);
    expect(abajo.angulo).toBeCloseTo(Math.PI / 2);
  });

  test('en todas las direcciones cabe entera en el área, no tapa ningún marcador y apunta al jefe', () => {
    for (let g = 0; g < 360; g++) {
      const a = (g * Math.PI) / 180;
      for (const lejos of [650, 3000]) {
        const jefe = { x: 590 + lejos * Math.cos(a), y: 445 + lejos * Math.sin(a) };
        const { x, y, angulo } = colocarGuia(AREA, jefe, R, MARCADORES);
        expect(x - R >= AREA.x && x + R <= AREA.x + AREA.ancho && y - R >= AREA.y && y + R <= AREA.y + AREA.alto).toBe(true);
        for (const m of MARCADORES) expect(x + R <= m.x || x - R >= m.x + m.ancho || y + R <= m.y || y - R >= m.y + m.alto, `${g}°`).toBe(true);
        expect(Math.cos(angulo - Math.atan2(jefe.y - y, jefe.x - x))).toBeCloseTo(1);
      }
    }
  });

  test('solo cuando no se ve nada de él', () => {
    expect(fueraDeVista(AREA, { x: 1080 + 30, y: 400 }, 35)).toBe(false);
    expect(fueraDeVista(AREA, { x: 1080 + 40, y: 400 }, 35)).toBe(true);
  });
});
