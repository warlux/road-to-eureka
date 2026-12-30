import { describe, expect, test } from 'vitest';
import type { CambiosPista, Comando, ItemNivel } from '../src/editor/comandos.ts';
import { Documento } from '../src/editor/documento.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { ITEMS } from '../src/nucleo/items.ts';
import { escribirNivel, leerNivel, type Casilla, type Nivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1, LADOS, MODELOS_V1, type FormaPista, type Lado } from '../src/nucleo/pistas.ts';
import pruebaJefe from '../src/datos/niveles/prueba-jefe.json';
import { eureka, nivel, original, pista, tunel } from './niveles.ts';

const VACIO: Nivel = { id: 'nuevo', ancho: 10, alto: 10, pistas: [] };
const en = (x: number, y: number): Casilla => ({ x, y });
const RECTA = desdeModeloV1('pRectaH');
const CRUCE = desdeModeloV1('pCruce');

/** Comandos al azar de todas las clases, también con casillas fuera de la rejilla. */
function crearAzar(semilla: number) {
  const serie = { azar: semilla };
  const entre = (a: number, b: number): number => a + Math.floor(siguienteAzar(serie) * (b - a + 1));
  const uno = <T>(lista: readonly T[]): T => lista[entre(0, lista.length - 1)]!;
  const lados = (): Lado[] => LADOS.filter(() => entre(0, 1));
  const items = Object.keys(ITEMS).filter((i) => i !== 'abismo') as ItemNivel[];
  const forma = (): FormaPista => desdeModeloV1(uno(MODELOS_V1));
  const casilla = ({ ancho, alto }: Nivel): Casilla => en(entre(-2, ancho + 1), entre(-2, alto + 1));
  const varias = (n: Nivel): Casilla[] => Array.from({ length: entre(1, 6) }, () => (n.pistas.length && entre(0, 3) ? uno(n.pistas) : casilla(n)));
  const cambios = (): CambiosPista =>
    uno<() => CambiosPista>([
      () => ({ bloque: String(entre(0, 40)) }),
      () => ({ item: entre(0, 2) ? uno(items) : null }),
      () => ({ secreto: !!entre(0, 1) }),
      () => ({ brazos: lados() }),
      () => ({ flechas: lados(), compuertas: lados() }),
      () => forma(),
    ])();
  const comando = (n: Nivel): Comando =>
    uno<() => Comando>([
      () => ({ tipo: 'forma', casilla: casilla(n), forma: forma(), bloque: String(entre(0, 9)) }),
      () => ({ tipo: 'forma', casilla: casilla(n), forma: forma(), bloque: String(entre(0, 9)) }),
      () => ({ tipo: 'poner', pistas: varias(n).map(({ x, y }) => ({ ...pista(x, y, lados().join('')), secreto: true as const, item: uno(items) })) }),
      () => ({ tipo: 'cambiar', casillas: varias(n), cambios: cambios() }),
      () => ({ tipo: 'cambiar', casillas: varias(n), cambios: cambios() }),
      () => ({ tipo: 'borrar', casillas: varias(n) }),
      () => ({ tipo: 'inicio', casilla: entre(0, 4) ? casilla(n) : null }),
      () => ({ tipo: 'tamano', bordes: { [uno(LADOS)]: entre(-1, 1), [uno(LADOS)]: entre(-2, 2) } }),
      () => ({ tipo: 'datos', id: `n${entre(0, 9)}`, desarrollo: !!entre(0, 1) }),
    ])();
  return { entre, comando };
}

describe('500 comandos al azar', () => {
  const niveles: [string, Nivel][] = [
    ['vacío', VACIO],
    ['n0', original('n0')],
    ['n1', original('n1')],
    ['prueba-jefe', leerNivel(pruebaJefe)],
  ];
  const casos = niveles.flatMap(([nombre, n]) => [1, 2, 3, 4, 5].map((semilla) => [nombre, semilla, n] as const));

  test.each(casos)('%s, semilla %i: deshacer y rehacer pasan por los mismos textos', (_, semilla, inicial) => {
    const azar = crearAzar(semilla);
    const doc = new Documento(inicial);
    const sueltos: string[] = [];
    let gesto: symbol | null = null;
    let hechos = 0;
    for (let i = 0; i < 500; i++) {
      // Rachas de comandos sueltos y de arrastres.
      if (!azar.entre(0, 5)) gesto = azar.entre(0, 1) ? Symbol('arrastre') : null;
      const lista = Array.from({ length: azar.entre(1, 2) }, () => azar.comando(doc.nivel));
      const antes = doc.texto;
      if (!doc.aplicar(lista, gesto)) expect(doc.texto).toBe(antes);
      else {
        hechos++;
        if (!gesto) sueltos.push(doc.texto);
      }
      // Lo que queda es siempre un nivel que el juego sabe leer, y que se vuelve a escribir igual.
      expect(escribirNivel(leerNivel(doc.texto))).toBe(doc.texto);
    }
    const final = doc.texto;
    expect(hechos).toBeGreaterThan(250);

    const vuelta = [final];
    while (doc.deshacer()) vuelta.push(doc.texto);
    expect(doc.texto).toBe(escribirNivel(inicial));
    expect(doc.conCambios).toBe(false);
    expect(sueltos.filter((t) => !vuelta.includes(t))).toEqual([]);
    expect(vuelta.length).toBeLessThan(hechos); // los arrastres se han unido

    const ida = [doc.texto];
    while (doc.rehacer()) ida.push(doc.texto);
    expect(doc.texto).toBe(final);
    expect(ida).toEqual(vuelta.reverse());
  });
});

describe('comandos', () => {
  test('reconstruye n1 y prueba-jefe pista a pista, con todo lo que llevan', () => {
    for (const modelo of [original('n1'), original('prueba'), leerNivel(pruebaJefe)]) {
      const { ancho, alto, id, desarrollo, inicio } = modelo;
      const doc = new Documento(VACIO);
      doc.aplicar({ tipo: 'tamano', bordes: { E: ancho - 10, S: alto - 10 } });
      doc.aplicar({ tipo: 'datos', id, desarrollo: !!desarrollo });
      doc.aplicar({ tipo: 'inicio', casilla: inicio ?? null });
      for (const { x, y, bloque, item, secreto, compuertas = [], ...forma } of modelo.pistas) {
        doc.aplicar({ tipo: 'forma', casilla: { x, y }, forma, bloque });
        doc.aplicar({ tipo: 'cambiar', casillas: [{ x, y }], cambios: { item: (item as ItemNivel | undefined) ?? null, secreto: !!secreto, compuertas } });
      }
      expect(doc.texto).toBe(escribirNivel(modelo));
    }
  });

  test('E6: cambiar la forma de una pista conserva su bloque, su item, su secreto y las compuertas que quepan', () => {
    const doc = new Documento(nivel([pista(2, 3, 'NSE', { bloque: '7', item: 'llaveN', secreto: true, flechas: ['N'], compuertas: ['N', 'E'] })]));
    doc.aplicar({ tipo: 'forma', casilla: en(2, 3), forma: RECTA, bloque: '1' });

    expect(doc.en(en(2, 3))).toStrictEqual(pista(2, 3, 'EO', { bloque: '7', item: 'llaveN', secreto: true, compuertas: ['E'] }));
  });

  test('una pista nueva lleva el bloque que se le da', () => {
    const doc = new Documento(VACIO);
    doc.aplicar({ tipo: 'forma', casilla: en(2, 3), forma: RECTA, bloque: '12' });

    expect(doc.nivel.pistas).toStrictEqual([pista(2, 3, 'EO', { bloque: '12' })]);
  });

  test('las piezas de un túnel no se quedan en otra clase de pista', () => {
    const doc = new Documento(nivel(eureka(1, 1)));
    for (const x of [1, 2, 3]) doc.aplicar({ tipo: 'forma', casilla: en(x, 1), forma: RECTA, bloque: '1' });

    expect(doc.nivel.pistas.map((p) => p.item)).toEqual([undefined, undefined, undefined]);
  });

  test('un túnel de otra clase encima de otro sí las cambia', () => {
    const doc = new Documento(nivel([tunel(1, 1, 'tunel')]));
    doc.aplicar({ tipo: 'cambiar', casillas: [en(1, 1)], cambios: { item: 'tunelMeta' } });

    expect(doc.en(en(1, 1))?.item).toBe('tunelMeta');
  });

  test('quitar un brazo se lleva su flecha y su compuerta', () => {
    const doc = new Documento(nivel([pista(2, 3, 'NSE', { flechas: ['N', 'E'], compuertas: ['N'] })]));
    doc.aplicar({ tipo: 'cambiar', casillas: [en(2, 3)], cambios: { brazos: ['E', 'S'] } });

    expect(doc.en(en(2, 3))).toStrictEqual(pista(2, 3, 'SE', { flechas: ['E'] }));
  });

  test('un cambio sin valor no toca nada', () => {
    const doc = new Documento(nivel([pista(2, 3, 'NS')]));

    expect(doc.aplicar({ tipo: 'cambiar', casillas: [en(2, 3)], cambios: { brazos: undefined, bloque: undefined } })).toBe(false);
  });

  test('crecer por arriba y por la izquierda corre las pistas y el inicio', () => {
    const doc = new Documento(nivel([pista(2, 3, 'NS')], { inicio: en(2, 3) }));
    doc.aplicar({ tipo: 'tamano', bordes: { N: 2, O: 1 } });

    expect(doc.nivel).toMatchObject({ ancho: 21, alto: 22, inicio: en(3, 5), pistas: [{ x: 3, y: 5 }] });
  });

  test('encoger recorta las pistas y el inicio de fuera, y deshacer los devuelve', () => {
    const inicial = nivel([pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(19, 0, 'O')]);
    const doc = new Documento(inicial);
    doc.aplicar({ tipo: 'tamano', bordes: { O: -1, E: -1 } });
    expect(doc.nivel).toStrictEqual({ id: 'caso', ancho: 18, alto: 20, pistas: [pista(0, 0, 'EO')] });

    doc.deshacer();
    expect(doc.texto).toBe(escribirNivel(inicial));
  });

  test('E9: fuera de la rejilla no pasa nada, ni un nivel se queda sin tamaño', () => {
    const doc = new Documento(nivel([pista(0, 0, 'E')]));
    const fuera = [en(-1, 0), en(20, 0), en(0, 20), en(0.5, 0), en(NaN, 0), en(Infinity, 0)];
    const comandos: Comando[] = [
      ...fuera.flatMap((casilla): Comando[] => [{ tipo: 'forma', casilla, forma: CRUCE, bloque: '1' }, { tipo: 'inicio', casilla }]),
      { tipo: 'poner', pistas: fuera.map(({ x, y }) => pista(x, y, 'NS')) },
      { tipo: 'borrar', casillas: [...fuera, en(5, 5)] },
      { tipo: 'cambiar', casillas: [...fuera, en(5, 5)], cambios: { item: 'tnt' } },
      { tipo: 'tamano', bordes: { E: -20 } },
      { tipo: 'tamano', bordes: { S: -50 } },
      { tipo: 'tamano', bordes: { S: 0.5 } },
    ];

    for (const c of comandos) expect(doc.aplicar(c)).toBe(false);
    expect(doc.puedeDeshacer).toBe(false);
  });
});

describe('historia', () => {
  const poner = (x: number): Comando => ({ tipo: 'forma', casilla: en(x, 0), forma: RECTA, bloque: '1' });

  test('un arrastre es un solo paso, y el siguiente es otro', () => {
    const doc = new Documento(VACIO);
    const [a, b] = [Symbol('a'), Symbol('b')];
    for (let x = 0; x < 5; x++) doc.aplicar(poner(x), a);
    for (let x = 5; x < 10; x++) doc.aplicar(poner(x), b);

    doc.deshacer();
    expect(doc.nivel.pistas).toHaveLength(5);
    doc.deshacer();
    expect(doc.nivel.pistas).toHaveLength(0);
    expect(doc.puedeDeshacer).toBe(false);
    doc.rehacer();
    doc.rehacer();
    expect(doc.nivel.pistas).toHaveLength(10);
  });

  test('un arrastre que lo deja todo igual no cuenta', () => {
    const doc = new Documento(VACIO);
    const gesto = Symbol('gesto');
    doc.aplicar(poner(0), gesto);
    doc.aplicar({ tipo: 'borrar', casillas: [en(0, 0)] }, gesto);

    expect(doc.puedeDeshacer).toBe(false);
  });

  test('cancelar un arrastre deja el nivel como estaba y conserva lo anterior', () => {
    const doc = new Documento(VACIO);
    const gesto = Symbol('gesto');
    doc.aplicar(poner(0));
    const antes = doc.texto;
    doc.aplicar(poner(1), gesto);
    doc.aplicar(poner(2), gesto);
    doc.cancelar(gesto);
    expect(doc.texto).toBe(antes);

    doc.cancelar(gesto);
    expect(doc.texto).toBe(antes);
    expect(doc.puedeRehacer).toBe(false);
  });

  test('un cambio nuevo olvida lo deshecho; uno que no cambia nada, no', () => {
    const doc = new Documento(VACIO);
    doc.aplicar(poner(0));
    doc.aplicar(poner(1));
    doc.deshacer();
    doc.aplicar(poner(0));
    expect(doc.puedeRehacer).toBe(true);
    doc.aplicar(poner(2));
    expect(doc.puedeRehacer).toBe(false);
  });

  test('avisa solo cuando algo cambia, y sabe si queda algo sin guardar', () => {
    const doc = new Documento(VACIO);
    let avisos = 0;
    const dejar = doc.alCambiar(() => avisos++);
    doc.aplicar(poner(0));
    doc.aplicar(poner(0));
    expect([avisos, doc.conCambios]).toEqual([1, true]);

    doc.marcarGuardado();
    expect(doc.conCambios).toBe(false);
    doc.deshacer();
    expect(doc.conCambios).toBe(true);
    dejar();
    doc.rehacer();
    expect([avisos, doc.conCambios]).toEqual([3, false]);
  });

  test('dice cuánto se ha corrido todo, también al deshacer y en un arrastre', () => {
    const doc = new Documento(VACIO);
    const corridos: Casilla[] = [];
    doc.alCambiar((c) => corridos.push(c));
    const gesto = Symbol('gesto');
    doc.aplicar({ tipo: 'tamano', bordes: { O: 2, E: 1 } }, gesto);
    doc.aplicar({ tipo: 'tamano', bordes: { N: 3, O: -1 } }, gesto);
    doc.deshacer();
    doc.rehacer();
    doc.aplicar(poner(0));

    expect(corridos).toEqual([en(2, 0), en(-1, 3), en(-1, -3), en(1, 3), en(0, 0)]);
  });

  test('el nivel que se abrió no se toca', () => {
    const inicial = original('n0');
    const texto = escribirNivel(inicial);
    const doc = new Documento(inicial);
    doc.aplicar({ tipo: 'borrar', casillas: inicial.pistas });

    expect(doc.nivel.pistas).toHaveLength(0);
    expect(escribirNivel(inicial)).toBe(texto);
  });
});
