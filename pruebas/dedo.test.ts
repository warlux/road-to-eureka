// Jugar con el dedo (plan, 5.27): la palanca, los botones que hacen de tecla y los signos de los carteles.
import { describe, expect, test } from 'vitest';
import { areaDeJuego, FRANJA_DE_PIE } from '../src/juego/ajustes.ts';
import { dedoSegun } from '../src/juego/dedo.ts';
import { ladosDe, PALANCA, seguir } from '../src/juego/palanca.ts';
import { conSignos } from '../src/juego/signos.ts';
import { Teclas } from '../src/juego/teclas.ts';
import { trozosDeCartel } from '../src/nucleo/nombre.ts';
import type { Lado } from '../src/nucleo/pistas.ts';

/** Empuja con ese ángulo, en grados: 0 es a la derecha y 90, hacia abajo. */
const hacia = (grados: number, antes: readonly Lado[] = [], fuerza = 40): Lado[] =>
  ladosDe(Math.cos((grados * Math.PI) / 180) * fuerza, Math.sin((grados * Math.PI) / 180) * fuerza, antes);

describe('con qué se juega', () => {
  test('un toque pasa al dedo, y pulsar o mover el ratón, de vuelta', () => {
    expect(dedoSegun({ type: 'pointerdown', pointerType: 'touch' })).toBe(true);
    expect(dedoSegun({ type: 'pointerdown', pointerType: 'mouse' })).toBe(false);
    expect(dedoSegun({ type: 'pointerdown', pointerType: 'pen' })).toBe(false);
    expect(dedoSegun({ type: 'pointermove', pointerType: 'mouse', movementX: 3, movementY: 0 })).toBe(false);
  });

  test('arrastrar el dedo no cambia nada, ni un movimiento que nadie ha hecho', () => {
    expect(dedoSegun({ type: 'pointermove', pointerType: 'touch', movementX: 9, movementY: 9 })).toBeNull();
    expect(dedoSegun({ type: 'pointermove', pointerType: 'mouse', movementX: 0, movementY: 0 })).toBeNull();
    expect(dedoSegun({ type: 'pointermove', pointerType: 'mouse' })).toBeNull();
  });
});

describe('la palanca', () => {
  test('hacia cada lado va solo a ese lado, aunque el pulgar no sea exacto', () => {
    for (const [grados, lado] of [[0, 'E'], [90, 'S'], [180, 'O'], [270, 'N']] as const) {
      for (const error of [-25, -10, 0, 10, 25]) expect(hacia(grados + error), `${lado} ${error}`).toEqual([lado]);
    }
  });

  test('en diagonal empuja hacia los dos, y mira hacia el que más', () => {
    expect(hacia(35)).toEqual(['S', 'E']);
    expect(hacia(55)).toEqual(['E', 'S']);
    expect(hacia(215)).toEqual(['N', 'O']);
    expect(hacia(305)).toEqual(['E', 'N']);
  });

  test('apoyar el pulgar sin moverlo no hace nada', () => {
    expect(ladosDe(0, 0)).toEqual([]);
    for (let g = 0; g < 360; g += 15) expect(hacia(g, ['E'], PALANCA.quieta - 1)).toEqual([]);
  });

  test('un pulgar que tiembla en el límite no cambia de lado a cada momento', () => {
    let lados = hacia(43);
    expect(lados.at(-1)).toBe('E');
    for (const g of [46, 44, 47, 43, 46]) {
      lados = hacia(g, lados);
      expect(lados.at(-1)).toBe('E');
    }
    expect(hacia(60, lados).at(-1)).toBe('S');
    // Lo mismo al entrar y salir de la diagonal.
    expect(hacia(27)).toEqual(['E']);
    expect(hacia(27, ['S', 'E'])).toEqual(['S', 'E']);
    expect(hacia(15, ['S', 'E'])).toEqual(['E']);
  });

  test('sigue al pulgar cuando se aleja: dar la vuelta cuesta siempre lo mismo', () => {
    const centro = { x: 100, y: 100 };
    expect(seguir(centro, { x: 100 + PALANCA.radio, y: 100 })).toEqual(centro);
    const lejos = seguir(centro, { x: 300, y: 100 });
    expect(lejos).toEqual({ x: 300 - PALANCA.radio, y: 100 });
    // Desde ahí, basta con volver algo más que el radio para ir hacia el otro lado.
    const vuelve = { x: 300 - PALANCA.radio - PALANCA.quieta - 1, y: 100 };
    expect(ladosDe(vuelve.x - lejos.x, vuelve.y - lejos.y, ['E'])).toEqual(['O']);
  });
});

describe('lo que llega al juego', () => {
  test('la palanca vale lo mismo que las flechas, y al soltarla el carro se para', () => {
    const teclas = new Teclas();
    teclas.dirigir(['N', 'E']);
    expect(teclas.leer()).toMatchObject({ dx: 1, dy: -1, mira: 'E' });
    expect(teclas.leer()).toMatchObject({ dx: 1, dy: -1, mira: 'E' }); // mientras no se suelte
    teclas.dirigir([]);
    expect(teclas.leer()).toMatchObject({ dx: 0, dy: 0, mira: null });
    teclas.dirigir(['O']);
    teclas.soltarTodo();
    expect(teclas.leer()).toMatchObject({ dx: 0, dy: 0 });
  });

  test('un botón cuenta una sola vez, también mientras se conduce', () => {
    const teclas = new Teclas();
    teclas.dirigir(['O']);
    teclas.toque('Space');
    teclas.toque('Digit3');
    expect(teclas.leer()).toMatchObject({ dx: -1, usarItem: true, elegir: 'sierra' });
    expect(teclas.leer()).toMatchObject({ dx: -1, usarItem: false, elegir: null });
    teclas.toque('Space');
    expect(teclas.leer().usarItem).toBe(true);
  });
});

test('los carteles enseñan los mandos donde había teclas, y una flecha sola sigue diciendo hacia dónde', () => {
  const de = (texto: string) => conSignos(trozosDeCartel(texto)).map((t) => (typeof t === 'string' ? `<${t}>` : t.texto)).join('');
  expect(de('Se conduce con [←] [↑] [↓] [→]')).toBe('Se conduce con <palanca>');
  expect(de('Se conduce con [←][↑][↓][→], fácil')).toContain('fácil');
  expect(de('Elígela con [5] y usa [Espacio] en el túnel.')).toBe('Elígela con <llaveN> y usa <usar> en el túnel.');
  expect(de('La llave está por [↑]. Por [↓] hay monedas')).toBe('La llave está por ↑. Por ↓ hay monedas');
  expect(de('Pulsa [9] o [Z]')).toBe('Pulsa 9 o Z');
});

test('con el teléfono de pie, el juego va arriba y lo demás queda para los pulgares', () => {
  for (const [ancho, alto] of [[390, 664], [375, 812], [360, 560], [412, 780]] as const) {
    const area = areaDeJuego(ancho, alto, FRANJA_DE_PIE);
    expect(area.y).toBe(FRANJA_DE_PIE);
    expect(area).toMatchObject({ lado: areaDeJuego(ancho, alto).lado, ancho: areaDeJuego(ancho, alto).ancho });
    expect(alto - area.y - area.alto).toBeGreaterThan(150);
  }
  // Si casi no sobra, se reparte, y nunca se sale.
  expect(areaDeJuego(390, 380, FRANJA_DE_PIE).y).toBeLessThan(FRANJA_DE_PIE);
});
