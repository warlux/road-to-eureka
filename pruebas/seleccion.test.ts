import { describe, expect, test } from 'vitest';
import { Documento } from '../src/editor/documento.ts';
import { bloquesVecinos, cajaObjeto, comun, contiene, loQueHay, moverObjeto, pistasDe, revisar, seleccionarZona, tope, type Seleccion } from '../src/editor/seleccion.ts';
import { conTuneles, mover } from '../src/editor/sellos.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { escribirNivel, type Casilla } from '../src/nucleo/nivel.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const en = (x: number, y: number): Casilla => ({ x, y });
const abrir = (n: ReturnType<typeof nivel>) => {
  const doc = new Documento(n);
  return { doc, buscar: (c: Casilla) => doc.en(c) };
};

describe('qué hay bajo el cursor', () => {
  const { buscar } = abrir(nivel([pista(2, 2, 'EO', { item: 'moneda' }), pista(3, 2, 'EO', { item: 'muroGrande' }), pista(4, 2, 'EO'), ...eureka(5, 2)]));
  const que = (x: number, y: number) => loQueHay(buscar, en(x, y)).clase;

  test('dentro del dibujo, el objeto; fuera, su pista', () => {
    expect([que(2.5, 2.5), que(2.3, 2.7), que(2.1, 2.5), que(2.5, 2.05), que(2.75, 2.5)]).toEqual(['objeto', 'objeto', 'pista', 'pista', 'pista']);
    // Un muro cruza el camino: es más alto que ancho en una pista de este a oeste.
    expect([que(3.5, 2.25), que(3.5, 2.75), que(3.2, 2.5), que(3.5, 2.15)]).toEqual(['objeto', 'objeto', 'pista', 'pista']);
  });

  test('sin objeto, la pista; un túnel no lleva objetos; sin pista, un hueco', () => {
    expect([que(4.5, 2.5), que(6.5, 2.5), que(0.5, 0.5), que(-3.2, 99)]).toEqual(['pista', 'pista', 'hueco', 'hueco']);
  });

  test('siempre queda pista alrededor de un objeto para poder elegirla', () => {
    for (const item of ['moneda', 'muro', 'muroGrande', 'peaje', 'jefe1'] as const) {
      for (const brazos of [['E', 'O'], ['N', 'S'], ['N', 'E']] as const) {
        const { x, y } = cajaObjeto(item, { brazos });
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

describe('selecciones', () => {
  const inicial = nivel([pista(0, 0, 'E', { bloque: '1' }), pista(1, 0, 'EO', { bloque: '1', item: 'tnt' }), ...eureka(2, 0, { bloque: '2' }), pista(9, 9, 'N', { bloque: '1' })]);

  test('un bloque son todas sus pistas, estén donde estén, y un túnel, las tres', () => {
    const { doc, buscar } = abrir(inicial);
    const cuantas = (s: Seleccion) => pistasDe(s, doc.nivel, buscar).length;
    expect([cuantas({ clase: 'bloque', bloque: '1' }), cuantas({ clase: 'pista', casilla: en(3, 0) }), cuantas({ clase: 'pista', casilla: en(1, 0) }), cuantas({ clase: 'objeto', casilla: en(1, 0) })]).toEqual([3, 3, 1, 1]);
    expect(contiene({ clase: 'bloque', bloque: '1' }, doc.nivel, buscar, en(9, 9))).toBe(true);
    expect(contiene({ clase: 'bloque', bloque: '1' }, doc.nivel, buscar, en(2, 0))).toBe(false);
  });

  test('un rectángulo no parte túneles; uno de una casilla con pista es esa pista', () => {
    const { doc, buscar } = abrir(inicial);
    expect(seleccionarZona(en(1, 0), en(2, 3), doc.nivel, buscar)).toEqual({ clase: 'zona', zona: { x: 1, y: 0, ancho: 4, alto: 4 } });
    expect(seleccionarZona(en(1, 0), en(1, 0), doc.nivel, buscar)).toEqual({ clase: 'pista', casilla: en(1, 0) });
    expect(seleccionarZona(en(-5, 0), en(-2, 3), doc.nivel, buscar)).toBeNull();
  });

  test('al cambiar el nivel sigue a lo suyo: si se quita el objeto queda la pista, y si se quita la pista, nada', () => {
    const { doc, buscar } = abrir(inicial);
    const tras = (s: Seleccion, corrido = en(0, 0)) => revisar(s, doc.nivel, buscar, corrido);
    doc.aplicar({ tipo: 'tamano', bordes: { O: 2 } });
    expect(tras({ clase: 'objeto', casilla: en(1, 0) }, en(2, 0))).toEqual({ clase: 'objeto', casilla: en(3, 0) });
    doc.aplicar({ tipo: 'cambiar', casillas: [en(3, 0)], cambios: { item: null } });
    expect(tras({ clase: 'objeto', casilla: en(3, 0) })).toEqual({ clase: 'pista', casilla: en(3, 0) });
    doc.aplicar({ tipo: 'borrar', casillas: [en(3, 0)] });
    expect([tras({ clase: 'pista', casilla: en(3, 0) }), tras({ clase: 'pista', casilla: en(-1, 0) }), tras({ clase: 'bloque', bloque: '77' })]).toEqual([null, null, null]);
  });

  test('lo que tienen en común', () => {
    expect([comun(inicial.pistas, (p) => p.bloque), comun(inicial.pistas.slice(0, 2), (p) => p.bloque)]).toEqual(['varios', '1']);
  });
});

describe('mover', () => {
  test('un objeto va con su secreto y deja la pista como estaba; con otro, se cambian el sitio', () => {
    const { doc, buscar } = abrir(nivel([pista(0, 0, 'E', { item: 'llaveN', itemSecreto: true, secreto: true }), pista(1, 0, 'EO'), pista(2, 0, 'O', { item: 'muro' })]));
    doc.aplicar(moverObjeto(buscar, en(0, 0), en(1, 0)));
    expect(doc.nivel.pistas).toEqual(expect.arrayContaining([pista(0, 0, 'E', { secreto: true }), pista(1, 0, 'EO', { item: 'llaveN', itemSecreto: true })]));
    doc.aplicar(moverObjeto(buscar, en(1, 0), en(2, 0)));
    expect([doc.en(en(1, 0)), doc.en(en(2, 0))]).toStrictEqual([pista(1, 0, 'EO', { item: 'muro' }), pista(2, 0, 'O', { item: 'llaveN', itemSecreto: true })]);
    expect([moverObjeto(buscar, en(2, 0), en(5, 5)), moverObjeto(buscar, en(2, 0), en(2, 0)), moverObjeto(buscar, en(0, 0), en(1, 0))]).toEqual([[], [], []]);
  });

  test('un objeto no quita una parte de un túnel', () => {
    const { buscar } = abrir(nivel([pista(0, 0, 'E', { item: 'moneda' }), ...eureka(1, 0)]));
    for (const x of [1, 2, 3]) expect(moverObjeto(buscar, en(0, 0), en(x, 0))).toEqual([]);
  });

  test('un bloque suelto se mueve sin llevarse lo que hay entre sus pistas', () => {
    const { doc, buscar } = abrir(nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2' }), pista(2, 0, 'O')], { inicio: en(2, 0) }));
    const suyas = pistasDe({ clase: 'bloque', bloque: '1' }, doc.nivel, buscar);
    doc.aplicar(mover(doc.nivel, suyas, en(0, 3), buscar));
    expect(doc.texto).toBe(escribirNivel(nivel([pista(0, 3, 'E'), pista(1, 0, 'EO', { bloque: '2' }), pista(2, 3, 'O')], { inicio: en(2, 3) })));
  });

  test('un túnel entre dos bloques va entero con cualquiera de ellos', () => {
    const [a, b, c] = eureka(1, 0);
    const { doc, buscar } = abrir(nivel([pista(0, 0, 'E'), a!, { ...b!, bloque: '2' }, { ...c!, bloque: '3' }, pista(4, 0, 'O', { bloque: '3' })]));
    for (const [bloque, cuantas] of [['1', 4], ['2', 3], ['3', 4]] as const) {
      const suyas = conTuneles(buscar, pistasDe({ clase: 'bloque', bloque }, doc.nivel, buscar));
      expect(suyas).toHaveLength(cuantas);
      doc.aplicar(mover(doc.nivel, suyas, en(0, 2), buscar));
      expect([1, 2, 3].map((x) => doc.en(en(x, 2))?.item)).toEqual(['tunelMeta', 'pasarNivel', 'tunelSalida']);
      doc.deshacer();
    }
  });

  test('nada se sale de la rejilla: se para en el borde', () => {
    expect(tope([en(2, 3), en(5, 4)], { ancho: 10, alto: 10 }, -9, 99)).toEqual(en(-2, 5));
    expect(tope([en(0, 0)], { ancho: 1, alto: 1 }, 5, -5)).toEqual(en(0, 0));
  });

  test('bloques de n1 al azar: no se pierde ninguna pista de los demás salvo las que quedan debajo, y se deshace', () => {
    const serie = { azar: 5 };
    const n1 = original('n1');
    const bloques = [...new Set(n1.pistas.map((p) => p.bloque))];
    for (let vez = 0; vez < 120; vez++) {
      const { doc, buscar } = abrir(n1);
      const bloque = bloques[Math.floor(siguienteAzar(serie) * bloques.length)]!;
      const suyas = pistasDe({ clase: 'bloque', bloque }, n1, buscar);
      const corrida = tope(suyas, n1, Math.floor(siguienteAzar(serie) * 15) - 7, Math.floor(siguienteAzar(serie) * 15) - 7);
      doc.aplicar(mover(n1, suyas, corrida, buscar));
      expect(doc.nivel.pistas.filter((p) => p.bloque === bloque).length).toBe(suyas.length);
      for (const p of suyas) expect(doc.en(en(p.x + corrida.x, p.y + corrida.y))).toStrictEqual({ ...p, x: p.x + corrida.x, y: p.y + corrida.y });
      doc.deshacer();
      expect(doc.texto).toBe(escribirNivel(n1));
    }
  });
});

test('los vecinos de un bloque, para unirlos', () => {
  const n = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '12' }), pista(0, 1, 'N', { bloque: '3' }), pista(1, 1, '', { bloque: '9' }), pista(2, 0, 'O', { bloque: '12' })]);
  expect(bloquesVecinos(n, '1')).toEqual([{ bloque: '3', pistas: 1 }, { bloque: '12', pistas: 2 }]);
});
