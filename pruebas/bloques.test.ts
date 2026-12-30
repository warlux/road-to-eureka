import { describe, expect, test } from 'vitest';
import { bloqueVecino, coloresDe, COLORES_BLOQUE, siguienteLibre, trozo } from '../src/editor/bloques.ts';
import { Documento } from '../src/editor/documento.ts';
import { ESTILO_V1 } from '../src/pintor/estilo.ts';
import { leerNivel, type Casilla, type PistaNivel } from '../src/nucleo/nivel.ts';
import pruebaJefe from '../src/datos/niveles/prueba-jefe.json';
import { nivel, original, pista } from './niveles.ts';

describe('colores', () => {
  test.each([original('n1'), original('prueba'), leerNivel(pruebaJefe)].map((n) => [n.id, n.pistas] as const))('en %s, dos bloques que se tocan nunca llevan el mismo', (_, pistas) => {
    const colores = coloresDe(pistas);
    for (const p of pistas) {
      for (const q of pistas) {
        if (p.bloque !== q.bloque && Math.abs(p.x - q.x) <= 1 && Math.abs(p.y - q.y) <= 1) expect(colores.get(p.bloque)).not.toBe(colores.get(q.bloque));
      }
    }
  });

  test('un nivel de un solo bloque 0 se ve como en el juego', () => {
    expect(new Set(coloresDe(original('n0').pistas).values())).toEqual(new Set([ESTILO_V1.pasillo.descubierto]));
  });

  test('el resto no cambia de color al añadir un bloque nuevo lejos', () => {
    const { pistas } = original('n1');
    const [antes, despues] = [coloresDe(pistas), coloresDe([...pistas, pista(0, 0, 'E', { bloque: '99' })])];
    for (const [bloque, color] of antes) expect(despues.get(bloque)).toBe(color);
  });

  test('se distinguen entre sí, y son claros para que se vea lo de encima', () => {
    const rgb = COLORES_BLOQUE.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]);
    rgb.forEach(([r, g, b], i) => {
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeGreaterThan(150);
      for (const [r2, g2, b2] of rgb.slice(i + 1)) expect(Math.hypot(r - r2, g - g2, b - b2)).toBeGreaterThan(50);
    });
  });

  test('un bloque puede llamarse de cualquier manera', () => {
    expect([...coloresDe([pista(0, 0, '', { bloque: 'zona a' }), pista(5, 5, '', { bloque: '' })]).values()].every((c) => COLORES_BLOQUE.includes(c))).toBe(true);
  });
});

describe('relleno', () => {
  const en = (pistas: PistaNivel[]) => (c: Casilla) => pistas.find((p) => p.x === c.x && p.y === c.y);
  const texto = (casillas: Casilla[]) => casillas.map((c) => `${c.x},${c.y}`).sort().join(' ');

  test('sigue los brazos que enlazan y se para en otro bloque', () => {
    const pistas = [
      pista(0, 0, 'E'), pista(1, 0, 'SEO'), pista(2, 0, 'EO', { bloque: '2' }), pista(3, 0, 'O'),
      pista(1, 1, 'NE'), pista(2, 1, 'N'), // al lado, pero sin brazo de vuelta
      pista(0, 1, 'N'), // al lado de (0, 0), que no tiene brazo sur
    ];
    expect(texto(trozo(en(pistas), { x: 1, y: 1 }))).toBe('0,0 1,0 1,1');
    expect(trozo(en(pistas), { x: 9, y: 9 })).toEqual([]);
  });

  test('en n1, los dos trozos del bloque 40 se rellenan por separado', () => {
    const { pistas } = original('n1');
    expect(trozo(en([...pistas]), { x: 15, y: 25 }).every((c) => c.y >= 24)).toBe(true);
  });

  test('20 pistas de un solo arrastre, en un paso de deshacer', () => {
    const doc = new Documento(nivel(Array.from({ length: 20 }, (_, x) => pista(x, 0, 'EO')), { ancho: 20 }));
    const gesto = Symbol('bloque');
    for (let x = 0; x < 20; x++) doc.aplicar({ tipo: 'cambiar', casillas: [{ x, y: 0 }], cambios: { bloque: '7' } }, gesto);
    expect(doc.nivel.pistas.every((p) => p.bloque === '7')).toBe(true);
    doc.deshacer();
    expect(doc.conCambios).toBe(false);
  });
});

test('siguiente bloque libre: el primer hueco desde 1', () => {
  expect(siguienteLibre([])).toBe('1');
  expect(siguienteLibre(['0', '1', '3'].map((bloque) => pista(0, 0, '', { bloque })))).toBe('2');
  expect(siguienteLibre(original('n1').pistas)).toBe('41');
});

test('bloque anterior y siguiente', () => {
  expect([bloqueVecino('7', 1), bloqueVecino('7', -1), bloqueVecino('0', -1), bloqueVecino('zona', 1)]).toEqual(['8', '6', '0', 'zona']);
});
