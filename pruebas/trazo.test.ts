import { describe, expect, test } from 'vitest';
import { Documento } from '../src/editor/documento.ts';
import { queBorrar } from '../src/editor/sellos.ts';
import { ayudaBrazo, borrarCamino, ladoBajo, seguirCamino, tocarBrazo, trazar } from '../src/editor/trazo.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { escribirNivel, leerNivel, type Casilla, type PistaNivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1, LADOS, OPUESTO, VECINO } from '../src/nucleo/pistas.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const en = (x: number, y: number): Casilla => ({ x, y });
/** Camino por esas casillas: `'1,1 2,1 3,1'`. */
const ruta = (texto: string): Casilla[] => texto.split(' ').map((c) => en(...(c.split(',').map(Number) as [number, number])));
const brazos = (doc: Documento, x: number, y: number): string | undefined => doc.en(en(x, y))?.brazos.join('');

function trazado(pistas: PistaNivel[], texto: string, bloque = '1') {
  const doc = new Documento(nivel(pistas));
  const t = trazar((c) => doc.en(c), doc.nivel, ruta(texto), bloque);
  doc.aplicar(t.comandos);
  return { doc, ...t };
}

describe('trazar', () => {
  test.each(LADOS)('une hacia %s las dos pistas que cruza el cursor, y nada más', (l) => {
    const [dx, dy] = VECINO[l];
    // La vecina de al lado tiene un brazo que da al camino: pasar junto a ella no la une.
    const vecina = pista(5 + dy, 5 + dx, LADOS.join(''));
    const { doc } = trazado([vecina], `5,5 ${5 + dx},${5 + dy}`, '7');

    expect(doc.en(en(5, 5))).toStrictEqual(pista(5, 5, l, { bloque: '7' }));
    expect(doc.en(en(5 + dx, 5 + dy))).toStrictEqual(pista(5 + dx, 5 + dy, OPUESTO[l], { bloque: '7' }));
    expect(doc.en(vecina)).toStrictEqual(vecina);
  });

  test('un camino con curvas', () => {
    const { doc, nuevas } = trazado([], '1,1 2,1 3,1 3,2 2,2');

    expect([brazos(doc, 1, 1), brazos(doc, 2, 1), brazos(doc, 3, 1), brazos(doc, 3, 2), brazos(doc, 2, 2)]).toEqual(['E', 'EO', 'SO', 'NO', 'E']);
    expect(nuevas).toBe(5);
  });

  test('E6: cruzar una pista la convierte en cruce y conserva su bloque, item, secreto, flechas y compuertas', () => {
    const extra = { bloque: '9', item: 'llaveN', secreto: true, flechas: ['N'], compuertas: ['S'] } as const;
    const { doc, nuevas } = trazado([pista(5, 5, 'NS', extra)], '4,5 5,5 6,5');

    expect(doc.en(en(5, 5))).toStrictEqual(pista(5, 5, 'NSEO', extra));
    expect(nuevas).toBe(2);
  });

  test('empezar o acabar encima de una pista la une solo por ahí', () => {
    expect(brazos(trazado([pista(5, 5, 'EO')], '5,5 5,6').doc, 5, 5)).toBe('SEO');
    expect(brazos(trazado([pista(5, 5, 'EO')], '5,3 5,4 5,5').doc, 5, 5)).toBe('NEO');
  });

  test('repasar lo que ya está unido no cambia nada', () => {
    const { doc } = trazado([pista(1, 1, 'E'), pista(2, 1, 'O')], '1,1 2,1');
    expect(doc.puedeDeshacer).toBe(false);
  });

  test('un túnel, una rampa, un puente, un abismo y el agua no cambian: se unen por los brazos que tienen', () => {
    const rampa = pista(5, 5, 'NS', { tipo: 'rampa', rampa: 'N' });
    const puente: PistaNivel = { ...desdeModeloV1('pPuenteH'), x: 5, y: 5, bloque: '1' };
    const abismo: PistaNivel = { ...desdeModeloV1('pAbismo'), x: 5, y: 5, bloque: '1' };

    const alLargo = trazado([rampa], '5,6 5,5 5,4');
    expect([alLargo.doc.en(en(5, 5)), brazos(alLargo.doc, 5, 6), brazos(alLargo.doc, 5, 4), alLargo.cortes]).toEqual([rampa, 'N', 'S', []]);

    // De lado no se puede entrar. No queda ninguna pista sin brazos.
    const deLado = trazado([rampa], '3,5 4,5 5,5 6,5 7,5');
    expect(deLado.cortes).toEqual([{ casilla: en(4, 5), lado: 'E' }, { casilla: en(5, 5), lado: 'E' }]);
    expect([3, 4, 5, 6, 7].map((x) => brazos(deLado.doc, x, 5))).toEqual(['E', 'O', 'NS', 'E', 'O']);
    expect(brazos(trazado([rampa], '4,5 5,5 6,5').doc, 4, 5)).toBeUndefined();

    for (const p of [puente, abismo]) {
      const { doc, cortes } = trazado([p], '4,5 5,5 6,5');
      expect([doc.en(p), brazos(doc, 4, 5), brazos(doc, 6, 5), cortes]).toEqual([p, 'E', 'O', []]);
    }

    const tunel = trazado(eureka(4, 5), '3,5 4,5 5,5 6,5 7,5');
    expect([tunel.nuevas, tunel.cortes, brazos(tunel.doc, 3, 5), brazos(tunel.doc, 7, 5)]).toEqual([2, [], 'E', 'O']);
    const atraviesa = trazado(eureka(4, 5), '5,3 5,4 5,5 5,6 5,7');
    expect(atraviesa.cortes).toHaveLength(2);
    expect(atraviesa.doc.nivel.pistas.slice(0, 3)).toStrictEqual(eureka(4, 5));
  });

  test('salir de la rejilla y volver a entrar por otro sitio no une nada', () => {
    const { doc } = trazado([], '1,0 1,-1 2,-1 2,0 3,0');
    expect(doc.nivel.pistas).toStrictEqual([pista(2, 0, 'E'), pista(3, 0, 'O')]);
  });

  test('volver sobre los propios pasos los deshace sin soltar', () => {
    const doc = new Documento(nivel([pista(3, 1, 'NS')]));
    const inicial = doc.nivel;
    const antes = doc.texto;
    const gesto = Symbol('trazar');
    let camino = ruta('1,1');
    const seguir = (texto: string): void => {
      camino = seguirCamino(camino, ruta(texto));
      doc.sustituir(trazar((c) => inicial.pistas.find((p) => p.x === c.x && p.y === c.y), inicial, camino, '1').comandos, gesto);
    };
    seguir('2,1 3,1 4,1 4,2');
    expect(brazos(doc, 3, 1)).toBe('NSEO');
    seguir('4,1 3,1 2,1');
    expect(camino).toEqual(ruta('1,1 2,1'));
    expect([brazos(doc, 2, 1), brazos(doc, 3, 1), brazos(doc, 4, 1)]).toEqual(['O', 'NS', undefined]);
    seguir('1,1');
    expect(doc.texto).toBe(antes);
    expect(doc.puedeDeshacer).toBe(false);

    seguir('1,2 1,3');
    doc.deshacer();
    expect(doc.texto).toBe(antes);
  });

  test('cerrar una vuelta une el principio con el final', () => {
    const { doc } = trazado([], '1,1 2,1 2,2 1,2 1,1');
    expect([brazos(doc, 1, 1), brazos(doc, 2, 1), brazos(doc, 2, 2), brazos(doc, 1, 2)]).toEqual(['SE', 'SO', 'NO', 'NE']);
  });

  test('paseos al azar por n1: nada se pierde, todo se une a pares y un deshacer lo devuelve', () => {
    const serie = { azar: 11 };
    const inicial = original('n1');
    for (let vez = 0; vez < 150; vez++) {
      const doc = new Documento(inicial);
      let c = en(Math.floor(siguienteAzar(serie) * 23) - 1, Math.floor(siguienteAzar(serie) * 42) - 1);
      let camino = [c];
      for (let i = 0; i < 40; i++) {
        const [dx, dy] = VECINO[LADOS[Math.floor(siguienteAzar(serie) * 4)]!];
        c = en(c.x + dx, c.y + dy);
        camino = seguirCamino(camino, [c]);
      }
      const { comandos, cortes } = trazar((d) => doc.en(d), doc.nivel, camino, '99');
      doc.aplicar(comandos);
      expect(escribirNivel(leerNivel(doc.texto))).toBe(doc.texto);
      for (const p of inicial.pistas) {
        const q = doc.en(p)!;
        expect({ ...q, brazos: p.brazos }).toStrictEqual(p);
        expect(p.brazos.every((l) => q.brazos.includes(l))).toBe(true);
      }
      for (const p of doc.nivel.pistas.filter((q) => q.bloque === '99')) {
        expect(p.brazos.length).toBeGreaterThan(0);
        for (const l of p.brazos) expect(doc.en(en(p.x + VECINO[l][0], p.y + VECINO[l][1]))?.brazos).toContain(OPUESTO[l]);
      }
      expect(cortes.every(({ casilla: a, lado }) => [a, en(a.x + VECINO[lado][0], a.y + VECINO[lado][1])].some((d) => !['pista', undefined].includes(doc.en(d)?.tipo)))).toBe(true);
      doc.deshacer();
      expect(doc.texto).toBe(escribirNivel(inicial));
    }
  });

  test('borrar un camino es lo contrario de trazarlo', () => {
    const inicial = [pista(1, 1, 'EO'), pista(5, 1, 'NS')];
    const { doc } = trazado(inicial, '1,1 1,2 2,2');
    for (const c of ruta('2,2 1,2')) doc.aplicar(borrarCamino((d) => doc.en(d), c, queBorrar(doc.en(c))));
    expect(doc.nivel.pistas).toStrictEqual(inicial);

    // Si lleva un objeto, primero él; y a una rampa no se le quitan brazos.
    const otro = new Documento(nivel([pista(1, 1, 'E', { item: 'tnt' }), pista(2, 1, 'EO', { tipo: 'rampa', rampa: 'E' })]));
    otro.aplicar(borrarCamino((d) => otro.en(d), en(1, 1), 'objeto'));
    expect(brazos(otro, 1, 1)).toBe('E');
    otro.aplicar(borrarCamino((d) => otro.en(d), en(1, 1), 'pista'));
    expect(otro.nivel.pistas).toStrictEqual([pista(2, 1, 'EO', { tipo: 'rampa', rampa: 'E' })]);
  });
});

describe('brazos', () => {
  test('en qué parte de la casilla está el cursor', () => {
    expect([en(5.5, 5.5), en(5.31, 5.69), en(5.5, 5.1), en(5.4, 5.95), en(5.9, 5.6), en(5.02, 5.1)].map(ladoBajo)).toEqual([null, null, 'N', 'S', 'E', 'O']);
  });

  const tras = (p: PistaNivel, ...toques: Parameters<typeof tocarBrazo> extends [unknown, ...infer R] ? R[] : never): PistaNivel => {
    const doc = new Documento(nivel([p]));
    for (const [lado, como] of toques) doc.aplicar(tocarBrazo(doc.en(p)!, lado, como)!.comando);
    return doc.en(p)!;
  };

  test.each(LADOS)('%s: el clic alterna la flecha, Control la compuerta y Mayúsculas quita el brazo', (l) => {
    const p = pista(1, 1, 'NSEO');
    expect(tras(p, [l, 'clic'])).toStrictEqual({ ...p, flechas: [l] });
    expect(tras(p, [l, 'control'])).toStrictEqual({ ...p, compuertas: [l] });
    expect(tras(p, [l, 'clic'], [l, 'control'], [l, 'clic'], [l, 'control'])).toStrictEqual(p);
    expect(tras(p, [l, 'clic'], [l, 'mayusculas'])).toStrictEqual({ ...p, brazos: LADOS.filter((b) => b !== l) });
    expect(tras(p, [l, 'mayusculas'], [l, 'clic'])).toStrictEqual(p);
  });

  test('en rampas, túneles y huecos solo se toca lo que se vería y tendría efecto', () => {
    const rampa = pista(1, 1, 'NS', { tipo: 'rampa', rampa: 'N' });
    const [entrada, centro, salida] = eureka(1, 1) as [PistaNivel, PistaNivel, PistaNivel];
    const abismo: PistaNivel = { ...desdeModeloV1('pAbismo'), x: 1, y: 1, bloque: '1' };
    const texto = (p: PistaNivel) => LADOS.filter((l) => ayudaBrazo(p, l)).join('');

    expect([rampa, entrada, centro, salida, abismo].map(texto)).toEqual(['S', 'O', '', 'E', '']);
    expect(tocarBrazo(rampa, 'S', 'mayusculas')).toBeNull();
  });

  test('la barra dice qué hará el clic', () => {
    const p = pista(1, 1, 'NS', { flechas: ['N'] });
    expect(ayudaBrazo(p, 'N')).toBe('Brazo norte: clic, quitar «solo entrar» · Ctrl+clic, poner la compuerta · Mayús+clic, quitar el brazo');
    expect(ayudaBrazo(p, 'E')).toBe('Lado este: clic, poner un brazo');
  });
});
