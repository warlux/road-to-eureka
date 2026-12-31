import { describe, expect, test } from 'vitest';
import { CATALOGO, nombreItem } from '../src/editor/catalogo.ts';
import { dentro } from '../src/editor/comandos.ts';
import { Documento } from '../src/editor/documento.ts';
import { borrar, copiar, estampar, medidas, mover, porQueNo, queBorrar, sinPartirTuneles, sitio, type Sello } from '../src/editor/sellos.ts';
import { ajustar, alAbrir, ampliar, barra, BORDILLO, casillaDe, casillasEntre, centrar, desdeBarra, enReglas, enRejilla, LADO_MAX, LADO_MIN, LADO_NORMAL, limitar, pasoRegla, REGLA, reglas, zonaEntre, type Vista } from '../src/editor/vista.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { describirPista, leerCasilla, letraColumna, textoCasilla } from '../src/nucleo/descripcion.ts';
import { ITEMS, type ItemId } from '../src/nucleo/items.ts';
import { escribirNivel, leerNivel, type Casilla } from '../src/nucleo/nivel.ts';
import { eureka, nivel, original, pista, tunel } from './niveles.ts';

const en = (x: number, y: number): Casilla => ({ x, y });
const LIENZO = { ancho: 626, alto: 794 };
const N1 = { ancho: 21, alto: 40 };

describe('vista', () => {
  test('al abrir, un nivel que cabe se ve entero y uno grande se lee, con el inicio a la vista', () => {
    const lienzo = { ancho: 1294, alto: 790 };
    expect(alAbrir({ ancho: 5, alto: 4 }, lienzo, { x: 0, y: 0 })).toEqual(ajustar({ ancho: 5, alto: 4 }, lienzo));
    for (const foco of [{ x: 5, y: 37 }, { x: 0, y: 0 }, { x: 20, y: 39 }, { x: 10, y: 20 }]) {
      const v = alAbrir({ ancho: 21, alto: 40 }, lienzo, foco);
      expect(v.lado).toBe(LADO_NORMAL);
      const [px, py] = [(foco.x - v.x) * v.lado, (foco.y - v.y) * v.lado];
      expect(px).toBeGreaterThanOrEqual(REGLA);
      expect(py).toBeGreaterThanOrEqual(REGLA);
      expect(px + v.lado).toBeLessThanOrEqual(lienzo.ancho);
      expect(py + v.lado).toBeLessThanOrEqual(lienzo.alto);
    }
  });

  test('las barras salen solo si el nivel no cabe, recorren todo lo que se puede ver y se pueden arrastrar', () => {
    const lienzo = { ancho: 800, alto: 600 };
    const nivel = { ancho: 21, alto: 40 };
    expect(barra(0, 5, 800, 64)).toBeNull();
    for (const [y, extremo] of [[-1e6, 0], [1e6, 1]] as const) {
      const v = limitar({ x: 0, y, lado: 64 }, nivel, lienzo);
      const b = barra(v.y, nivel.alto, lienzo.alto, 64)!;
      expect(b.inicio + (extremo ? b.parte : 0)).toBeCloseTo(extremo);
    }
    for (const y of [-3, 0, 12.5, 30]) expect(desdeBarra(barra(y, 40, 600, 64)!.inicio, 40, 600, 64)).toBeCloseTo(y);
  });

  test('n1 entero cabe en una ventana de 980 × 890, y cada casilla se lee', () => {
    const v = ajustar(N1, LIENZO);
    const [a, b] = [en(-v.x * v.lado, -v.y * v.lado), en((21 - v.x) * v.lado, (40 - v.y) * v.lado)];

    expect(a.x).toBeGreaterThan(REGLA);
    expect(a.y).toBeGreaterThan(REGLA);
    expect(b.x).toBeLessThan(LIENZO.ancho);
    expect(b.y).toBeLessThan(LIENZO.alto);
    expect(v.lado).toBeGreaterThanOrEqual(16);
  });

  test('ampliar no mueve lo que hay bajo el cursor, y tiene topes', () => {
    const v: Vista = { x: 3, y: 5, lado: 20 };
    const antes = enRejilla(v, 311, 207);
    const w = ampliar(v, 1.7, 311, 207);
    const despues = enRejilla(w, 311, 207);

    expect(w.lado).toBeCloseTo(34);
    expect([despues.x, despues.y]).toEqual([expect.closeTo(antes.x), expect.closeTo(antes.y)]);
    expect(ampliar(v, 1e9, 0, 0).lado).toBe(LADO_MAX);
    expect(ampliar(v, 1e-9, 0, 0).lado).toBe(LADO_MIN);
  });

  test.each([en(6, 19), en(0, 0), en(20, 39)])('cualquier casilla se puede centrar con cualquier zoom: %o', (casilla) => {
    for (const lado of [LADO_MIN, 17.3, 48, LADO_MAX]) {
      const v = limitar(centrar({ x: 0, y: 0, lado }, casilla, LIENZO), N1, LIENZO);
      const centro = enRejilla(v, (LIENZO.ancho + REGLA) / 2, (LIENZO.alto + REGLA) / 2);

      expect([centro.x, centro.y]).toEqual([expect.closeTo(casilla.x + 0.5), expect.closeTo(casilla.y + 0.5)]);
    }
  });

  test('por mucho que se desplace, el nivel no se pierde de vista', () => {
    for (const lejos of [-1e6, 1e6]) {
      const v = limitar({ x: lejos, y: lejos, lado: 50 }, N1, LIENZO);
      const centro = enRejilla(v, (LIENZO.ancho + REGLA) / 2, (LIENZO.alto + REGLA) / 2);

      expect(centro.x === 0 || centro.x === 21).toBe(true);
      expect(centro.y === 0 || centro.y === 40).toBe(true);
    }
  });

  test('los números de las reglas no se amontonan', () => {
    expect([LADO_MIN, 11, 16, 22, LADO_MAX].map(pasoRegla)).toEqual([5, 5, 2, 2, 1]);
  });

  test('un arrastre rápido pisa todas las casillas de su recta', () => {
    expect(casillasEntre(en(0.5, 0.5), en(3.5, 0.5))).toEqual([en(0, 0), en(1, 0), en(2, 0), en(3, 0)]);
    expect(casillasEntre(en(1.5, 1.5), en(1.6, 1.4))).toEqual([en(1, 1)]);
    // Pasa por debajo de la esquina: primero la columna.
    expect(casillasEntre(en(0.9, 0.5), en(1.5, 1.1))).toEqual([en(0, 0), en(1, 0), en(1, 1)]);

    const serie = { azar: 7 };
    const azar = (): number => siguienteAzar(serie) * 30 - 10;
    for (let i = 0; i < 500; i++) {
      // También desde y hasta una línea justa de la rejilla.
      const [a, b] = [en(azar(), azar()), en(azar(), azar())].map((p, j) => ((i + j) % 3 ? p : casillaDe(p))) as [Casilla, Casilla];
      const casillas = casillasEntre(a, b);
      expect(casillas[0]).toEqual(casillaDe(a));
      expect(casillas.at(-1)).toEqual(casillaDe(b));
      casillas.slice(1).forEach((c, j) => expect(Math.abs(c.x - casillas[j]!.x) + Math.abs(c.y - casillas[j]!.y)).toBe(1));
    }
  });

  test.each([
    ['6,19', en(6, 19)],
    ['(6, 19)', en(6, 19)],
    [' 6 19 ', en(6, 19)],
    ['G20', { x: 6, y: 19 }],
    [' g 20 ', { x: 6, y: 19 }],
    ['aa1', { x: 26, y: 0 }],
    ['A0', null],
    ['20G', null],
    ['G', null],
    ['', null],
    ['6', null],
    ['a,b', null],
    ['-1,2', null],
    ['1.5,2', null],
    ['6,19,3', null],
  ])('«Ir a» entiende «%s»', (texto, casilla) => {
    expect(leerCasilla(texto)).toEqual(casilla);
  });

  test('las casillas se nombran como en el ajedrez, y al leerlas se vuelve a la misma', () => {
    expect([0, 25, 26, 51, 52, 199, 701, 702].map(letraColumna)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'GR', 'ZZ', 'AAA']);
    for (let x = 0; x < 800; x += 7) expect(leerCasilla(textoCasilla({ x, y: x % 13 }))).toEqual({ x, y: x % 13 });
  });

  test('las reglas van junto al tablero y, si ese borde no se ve, junto a la ventana', () => {
    const nivel = { ancho: 10, alto: 10 };
    const v = { x: -4, y: -2, lado: 64 };
    expect(reglas(v)).toEqual({ izquierda: 256 - BORDILLO - REGLA, arriba: 128 - BORDILLO - REGLA });
    expect(reglas({ ...v, x: 3, y: 0.2 })).toEqual({ izquierda: 0, arriba: 0 });
    expect(enReglas(v, nivel, 300, 128 - BORDILLO - 5)).toBe(true);
    expect(enReglas(v, nivel, 256 - BORDILLO - 5, 300)).toBe(true);
    expect(enReglas(v, nivel, 300, 200)).toBe(false);
    expect(enReglas(v, nivel, 300, 20)).toBe(false); // el campo de alrededor sirve para mover el mapa
    expect(enReglas({ ...v, y: 3 }, nivel, 300, 10)).toBe(true);
  });

  test('una zona se recorta a la rejilla, y fuera de ella no hay ninguna', () => {
    expect(zonaEntre(en(5, 3), en(-4, 60), N1)).toEqual({ x: 0, y: 3, ancho: 6, alto: 37 });
    expect(zonaEntre(en(-4, 0), en(-1, 5), N1)).toBeNull();
  });
});

describe('paleta', () => {
  const piezas = CATALOGO.flatMap((p) => p.piezas);
  const item = (s: Sello) => (s.clase === 'objeto' ? [s.item] : s.clase === 'pieza' ? s.partes.map((p) => p.item) : []);

  test('están todos los items y todas las clases de pista', () => {
    expect(new Set(piezas.flatMap(({ sello }) => item(sello)).filter(Boolean))).toEqual(new Set(Object.keys(ITEMS).filter((i) => i !== 'abismo')));
    expect(new Set(piezas.flatMap(({ sello }) => (sello.clase === 'pieza' ? sello.partes.map((p) => p.forma.tipo) : [])))).toEqual(
      new Set(['pista', 'rampa', 'puente', 'tunel', 'abismo', 'agua']),
    );
  });

  test.each(piezas.map((p) => [p.nombre, p.sello] as const))('E9: %s se puede soltar en cualquier casilla y fuera', (_, sello) => {
    for (const tamano of [{ ancho: 5, alto: 4 }, { ancho: 1, alto: 1 }]) {
      for (let y = -2; y < 7; y++) {
        for (let x = -2; x < 8; x++) {
          const doc = new Documento(nivel([], tamano));
          const donde = sitio(sello, doc.nivel, en(x, y));
          expect(donde !== null).toBe(dentro(doc.nivel, en(x, y)));
          if (!donde) continue;
          doc.aplicar(estampar(sello, donde, '0', (c) => doc.en(c)));
          expect(escribirNivel(leerNivel(doc.texto))).toBe(doc.texto);
          if (sello.clase === 'pieza') expect(doc.nivel.pistas).toHaveLength(Math.min(medidas(sello).ancho, tamano.ancho));
        }
      }
    }
  });

  test('ningún item se nombra como en el código', () => {
    for (const item of Object.keys(ITEMS).filter((i) => i !== 'abismo') as ItemId[]) expect(nombreItem(item)).not.toBe(item);
    expect(describirPista(eureka(1, 1)[1]!, nombreItem)).toBe('C2 · zona 1 · túnel · meta EUREKA');
    expect(describirPista(pista(1, 1, 'NS', { item: 'robaObjetos' }), nombreItem)).toBe('B2 · zona 1 · pista · Ladrón');
    expect(describirPista(pista(1, 1, 'NS', { item: 'robaObjetos' }))).toContain('robaObjetos'); // el del juego no cambia
  });

  test('un objeto no quita ninguna parte de un túnel; en el centro del que lleva llave sí cabe', () => {
    const doc = new Documento(nivel([...eureka(1, 1), tunel(1, 3, 'tunel'), tunel(2, 3), tunel(3, 3, 'tunelSalida')]));
    const cabe = (x: number, y: number) => porQueNo({ clase: 'objeto', item: 'moneda' }, (d) => doc.en(d), en(x, y)) === null;
    expect([1, 2, 3].map((x) => cabe(x, 1))).toEqual([false, false, false]);
    expect([1, 2, 3].map((x) => cabe(x, 3))).toEqual([false, true, false]);
  });

  test('poner otra pista, pegar o mover sobre parte de un túnel se lo lleva entero, en un paso', () => {
    const curva = CATALOGO[0]!.piezas[3]!.sello;
    const otro = CATALOGO[2]!.piezas.at(-1)!.sello;
    for (const x of [1, 2, 3]) {
      const inicial = nivel([...eureka(1, 1, { bloque: '8' }), pista(4, 1, 'EO'), pista(9, 9, 'NS')]);
      const doc = new Documento(inicial);
      const buscar = (c: Casilla) => doc.en(c);
      doc.aplicar(estampar(curva, en(x, 1), '0', buscar));
      expect(doc.nivel.pistas).toHaveLength(3);
      expect(doc.en(en(x, 1))).toStrictEqual(pista(x, 1, 'NE', { bloque: '8' }));
      doc.deshacer();
      expect(doc.texto).toBe(escribirNivel(inicial));

      doc.aplicar(mover(doc.nivel, [en(9, 9)], en(x - 9, -8), buscar));
      expect(doc.nivel.pistas).toHaveLength(2);
      doc.deshacer();
      doc.aplicar(estampar(otro, en(x, 1), '0', buscar)); // otro túnel, corrido o en su sitio
      expect(doc.nivel.pistas.filter((p) => p.tipo === 'tunel')).toHaveLength(3);
    }
  });

  test('un túnel se puede mover encima de sí mismo, y una selección nunca lo parte', () => {
    const doc = new Documento(nivel([...eureka(1, 1), ...eureka(4, 1), pista(8, 1, 'EO')]));
    const buscar = (c: Casilla) => doc.en(c);
    expect(sinPartirTuneles(buscar, { x: 3, y: 0, ancho: 2, alto: 3 })).toEqual({ x: 1, y: 0, ancho: 6, alto: 3 });
    expect(sinPartirTuneles(buscar, { x: 7, y: 0, ancho: 2, alto: 3 })).toEqual({ x: 7, y: 0, ancho: 2, alto: 3 });
    doc.aplicar(mover(doc.nivel, [4, 5, 6].map((x) => en(x, 1)), en(1, 0), buscar));
    expect(doc.nivel.pistas.map((p) => [p.x, p.item])).toEqual(expect.arrayContaining([[5, 'tunelMeta'], [6, 'pasarNivel'], [7, 'tunelSalida']]));
    expect(doc.nivel.pistas).toHaveLength(7);
  });

  test('un objeto solo cabe sobre una pista, y no le cambia nada más', () => {
    const doc = new Documento(nivel([pista(1, 1, 'NS', { bloque: '4', secreto: true })]));
    const sello: Sello = { clase: 'objeto', item: 'tnt' };
    expect([en(1, 1), en(2, 1)].map((c) => porQueNo(sello, (d) => doc.en(d), c) === null)).toEqual([true, false]);

    doc.aplicar(estampar(sello, en(1, 1), '0', (c) => doc.en(c)));
    expect(doc.nivel.pistas).toStrictEqual([pista(1, 1, 'NS', { bloque: '4', secreto: true, item: 'tnt' })]);
  });
});

describe('copiar, mover y borrar', () => {
  test('una zona se copia con todo y se pega en otro nivel', () => {
    const recorte = copiar(original('n1'), { x: 4, y: 16, ancho: 6, alto: 6 })!;
    const doc = new Documento(nivel([], { inicio: undefined }));
    doc.aplicar(estampar(recorte, en(10, 2), '0', (c) => doc.en(c)));

    const esperado = original('n1').pistas.filter((p) => p.x >= 4 && p.x < 10 && p.y >= 16 && p.y < 22);
    expect(doc.texto).toBe(escribirNivel(nivel(esperado.map((p) => ({ ...p, x: p.x + 6, y: p.y - 14 })), { inicio: undefined })));
    expect(copiar(original('n1'), { x: 0, y: 0, ancho: 3, alto: 3 })).toBeNull();
  });

  test('al mover se va también el inicio, y vale pisarse a sí mismo', () => {
    const inicial = nivel([pista(1, 1, 'E', { item: 'tnt' }), pista(2, 1, 'EO', { bloque: '2' }), pista(3, 1, 'O')], { inicio: en(2, 1) });
    const doc = new Documento(inicial);
    doc.aplicar(mover(doc.nivel, [en(1, 1), en(2, 1)], en(1, 0), (c) => doc.en(c)));

    expect(doc.texto).toBe(escribirNivel(nivel([pista(2, 1, 'E', { item: 'tnt' }), pista(3, 1, 'EO', { bloque: '2' })], { inicio: en(3, 1) })));
    doc.deshacer();
    expect(doc.texto).toBe(escribirNivel(inicial));
  });

  test('borrar quita primero el objeto y luego la pista', () => {
    const doc = new Documento(nivel([pista(1, 1, 'NS', { item: 'moneda' }), pista(2, 1, 'NS')]));
    const uno = en(1, 1);
    expect(queBorrar(doc.en(uno))).toBe('objeto');
    doc.aplicar(borrar((c) => doc.en(c), uno, 'objeto'));
    expect(doc.en(uno)).toStrictEqual(pista(1, 1, 'NS'));
    // Un arrastre que empezó quitando objetos no se lleva las pistas.
    expect(borrar((c) => doc.en(c), en(2, 1), 'objeto')).toEqual([]);

    expect(queBorrar(doc.en(uno))).toBe('pista');
    doc.aplicar(borrar((c) => doc.en(c), uno, 'pista'));
    expect(doc.en(uno)).toBeUndefined();
    expect(borrar((c) => doc.en(c), en(-1, 99), 'pista')).toEqual([]);
  });

  test('un túnel se borra entero desde cualquiera de sus tres pistas; una pieza suelta, sola', () => {
    for (const x of [1, 2, 3]) {
      const doc = new Documento(nivel([...eureka(1, 1), pista(4, 1, 'EO')]));
      expect(queBorrar(doc.en(en(x, 1)))).toBe('pista');
      doc.aplicar(borrar((c) => doc.en(c), en(x, 1), 'pista'));
      expect(doc.nivel.pistas).toStrictEqual([pista(4, 1, 'EO')]);
    }
    const doc = new Documento(nivel([tunel(1, 1), tunel(2, 1, 'tunelSalida')]));
    doc.aplicar(borrar((c) => doc.en(c), en(2, 1), 'pista'));
    expect(doc.nivel.pistas).toStrictEqual([tunel(1, 1)]);
  });
});
