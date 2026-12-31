// Carteles (plan, 5.23): qué se lee, cuánto se queda, dónde, y que no hacen nada más que decir algo.
import { describe, expect, test } from 'vitest';
import { hueco, Lectura, leerMs, sitioDe } from '../src/juego/carteles.ts';
import { CARTEL } from '../src/juego/ajustes.ts';
import { dibujoDe } from '../src/juego/CapaItems.ts';
import { ayudaCasilla } from '../src/editor/ayuda.ts';
import { CATALOGO, nombreItem } from '../src/editor/catalogo.ts';
import { Documento } from '../src/editor/documento.ts';
import { cajaObjeto, loQueHay, moverObjeto } from '../src/editor/seleccion.ts';
import { copiar, estampar, mover } from '../src/editor/sellos.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { ErrorNivel, escribirNivel, leerNivel, type Casilla } from '../src/nucleo/nivel.ts';
import { CARTEL_MAX, limpiarCartel, trozosDeCartel } from '../src/nucleo/nombre.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const cartel = (x: number, y: number, brazos: string, texto?: string, extra = {}) => pista(x, y, brazos, { item: 'cartel', ...(texto && { texto }), ...extra });

describe('en el juego', () => {
  test('ni frena, ni da nada, ni se gasta, ni cuenta como nada', () => {
    const con = [pista(0, 0, 'E'), cartel(1, 0, 'EO', 'Hola'), pista(2, 0, 'O')];
    const [a, b] = [new Conductor(nivel(con)), new Conductor(nivel(con.map(({ texto: _, ...p }) => (p.item === 'cartel' ? { ...p, item: undefined } : p))))];
    for (const lados of ['E', 'O', 'E']) for (const c of [a, b]) c.mover(lados, 90);
    expect(a.estado).toEqual(b.estado);
    expect(a.tipos()).toEqual([]);
    expect(dibujoDe(a.nivel.pistas, a.estado, 1)).toBe('cartel');
  });

  test('la sierra no lo rompe, y se puede saltar por encima', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E'), cartel(1, 0, 'EO', 'Hola'), pista(2, 0, 'O')]), jugadorInicial({ sierra: 1, salto: 1 }));
    c.usarItem('sierra', 'E');
    c.hastaPista('E', 2, 0);
    expect(c.estado.itemsGastados).toEqual({});
  });
});

describe('leer', () => {
  const uno = { pista: 1, texto: 'Hola, conductor' };
  const otro = { pista: 5, texto: 'Adiós' };
  const arriba = () => 'arriba' as const;

  test('se queda lo que se tarda en leerlo aunque se pase de largo, y luego se va', () => {
    const l = new Lectura();
    expect(l.avanzar(16, uno, arriba)).toBe(true);
    expect(l.avanzar(16, uno, arriba)).toBe(false);
    for (let t = 0; t < leerMs(uno.texto) - 100; t += 16) l.avanzar(16, null, arriba);
    expect(l.actual).toMatchObject({ texto: uno.texto, sale: null });
    for (let t = 0; t < 200 + CARTEL.saleMs; t += 16) l.avanzar(16, null, arriba);
    expect(l.actual).toBeNull();
  });

  test('parado en él no se va; el siguiente lo sustituye; y al volver se lee otra vez', () => {
    const l = new Lectura();
    l.avanzar(16, uno, arriba);
    for (let i = 0; i < 2000; i++) l.avanzar(16, uno, arriba);
    expect(l.actual?.sale).toBeNull();
    expect(l.avanzar(16, otro, arriba)).toBe(true);
    expect(l.actual).toMatchObject({ texto: 'Adiós', t: 0 });
    expect(l.avanzar(16, uno, arriba)).toBe(true);
  });

  test('con la pausa no corre el tiempo', () => {
    const l = new Lectura();
    l.avanzar(16, uno, arriba);
    for (let i = 0; i < 5000; i++) l.avanzar(0, null, arriba);
    expect(l.actual?.sale).toBeNull();
  });

  test('a una persona le da tiempo: más de 15 letras por segundo no se le piden, y ninguno se eterniza', () => {
    const largo = 'a'.repeat(CARTEL_MAX);
    for (const t of ['Hola', uno.texto, largo]) expect(([...t].length / leerMs(t)) * 1000).toBeLessThan(15.5);
    expect(leerMs(largo)).toBeLessThan(6000);
  });

  test('va donde no estorba: lejos de hacia donde se va, donde hay menos camino y donde no haya otro anuncio', () => {
    const nada = { arriba: false, abajo: false };
    expect(sitioDe('N', { arriba: 0, abajo: 9 }, nada)).toBe('abajo');
    expect(sitioDe('S', { arriba: 9, abajo: 0 }, nada)).toBe('arriba');
    expect(sitioDe('E', { arriba: 2, abajo: 1 }, nada)).toBe('abajo');
    expect(sitioDe(null, { arriba: 1, abajo: 1 }, nada)).toBe('arriba');
    expect(sitioDe('S', { arriba: 0, abajo: 0 }, { arriba: true, abajo: false })).toBe('abajo');
  });

  test('si arriba sale otro anuncio, baja y se lee desde el principio', () => {
    const l = new Lectura();
    l.avanzar(16, uno, arriba);
    l.avanzar(900, uno, arriba);
    l.apartar();
    expect(l.actual).toMatchObject({ sitio: 'abajo', t: 0 });
    l.avanzar(500, uno, arriba);
    l.apartar();
    expect(l.actual!.t).toBe(500);
  });

  test('cabe entre los marcadores', () => {
    const area = { x: 10, y: 10, ancho: 400, alto: 360 };
    const marcas = [{ x: 15, y: 15, ancho: 90, alto: 90 }, { x: 290, y: 15, ancho: 110, alto: 110 }];
    expect(hueco(area, 20, 50, marcas)).toEqual({ x: 105, ancho: 185 });
    expect(hueco(area, 200, 50, marcas)).toEqual({ x: 10, ancho: 400 });
  });
});

describe('texto de cualquiera', () => {
  test('en una línea, sin caracteres raros y con su límite', () => {
    expect(limpiarCartel('  Hola\n\n\tmundo \u202e\u200b ')).toBe('Hola mundo');
    expect(limpiarCartel(' \n ')).toBeUndefined();
    expect([...limpiarCartel('🚗'.repeat(500))!]).toHaveLength(CARTEL_MAX);
    expect(limpiarCartel('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>'); // es texto: se enseña tal cual
  });

  test('entre corchetes, una tecla; lo demás, corchetes', () => {
    expect(trozosDeCartel('Pulsa [Espacio] o [Q].')).toEqual([
      { texto: 'Pulsa ', tecla: false }, { texto: 'Espacio', tecla: true }, { texto: ' o ', tecla: false }, { texto: 'Q', tecla: true }, { texto: '.', tecla: false },
    ]);
    for (const raro of ['[', ']', '[]', '[ ]', 'a [b', 'a] b', '[esto es demasiado largo para una tecla]']) {
      expect(trozosDeCartel(raro)).toEqual([{ texto: raro, tecla: false }]);
    }
    expect(trozosDeCartel('[[A]]').map((t) => t.texto).join('')).toBe('[A]');
  });
});

describe('formato', () => {
  const con = (campos: object): unknown => ({ version: 2, id: 'x', ancho: 3, alto: 3, pistas: [{ x: 0, y: 0, bloque: '1', brazos: 'E', ...campos }] });

  test('se guarda y se lee igual, con comillas y acentos', () => {
    const n = nivel([cartel(0, 0, 'E', 'Dijo: «¡"Ahí" va!» \\ [Espacio]')]);
    const texto = escribirNivel(n);
    expect(leerNivel(texto).pistas).toEqual(n.pistas);
    expect(escribirNivel(leerNivel(texto))).toBe(texto);
  });

  test('uno sin texto vale, y se limpia lo que venga de fuera', () => {
    expect(leerNivel(con({ item: 'cartel' })).pistas[0]).not.toHaveProperty('texto');
    expect(leerNivel(con({ item: 'cartel', texto: ' a \n b ' })).pistas[0]!.texto).toBe('a b');
    expect(leerNivel(con({ item: 'cartel', texto: '' })).pistas[0]).not.toHaveProperty('texto');
  });

  test('un texto donde no toca se rechaza con su motivo', () => {
    for (const malo of [{ texto: 'hola' }, { item: 'moneda', texto: 'hola' }, { item: 'cartel', texto: 7 }, { item: 'cartel', texto: null }]) {
      expect(() => leerNivel(con(malo))).toThrow(ErrorNivel);
    }
  });

  test('los niveles que no llevan se escriben con los mismos bytes', () => {
    for (const id of ['n0', 'n1', 'prueba']) expect(escribirNivel(original(id))).not.toContain('texto');
  });

  test('el validador avisa del que no dice nada, y de nada más', () => {
    const base = [pista(0, 0, 'E', { item: 'llaveN' }), ...eureka(2, 0)];
    const codigos = (texto?: string) => analizar(nivel([...base, cartel(1, 0, 'EO', texto)])).avisos.map((a) => a.codigo);
    expect(codigos()).toEqual(['cartelVacio']);
    expect(codigos('Hola')).toEqual([]);
  });
});

describe('en el editor', () => {
  const abrir = () => {
    const doc = new Documento(nivel([pista(0, 0, 'E'), cartel(1, 0, 'EO', 'Hola'), pista(2, 0, 'O', { item: 'moneda' })]));
    return { doc, en: (c: Casilla) => doc.en(c) };
  };
  const de = (x: number): Casilla => ({ x, y: 0 });
  const escribe = (texto: string | null) => ({ tipo: 'cambiar', casillas: [de(1)], cambios: { texto } }) as const;

  test('se pone vacío, se escribe de una vez y se deshace de una vez', () => {
    const { doc, en } = abrir();
    const { sello } = CATALOGO.flatMap((p) => p.piezas).find((p) => p.nombre === 'Cartel')!;
    doc.aplicar(estampar(sello, de(0), '1', en));
    expect(doc.en(de(0))).toMatchObject({ item: 'cartel' });
    const gesto = Symbol('escribir');
    for (const t of ['A', 'Ad', 'Adi', 'Adiós ', 'Adiós  mundo']) doc.aplicar(escribe(t), gesto);
    expect(doc.en(de(1))!.texto).toBe('Adiós mundo');
    doc.deshacer();
    expect(doc.en(de(1))!.texto).toBe('Hola');
    doc.aplicar(escribe('   '));
    expect(doc.en(de(1))).toEqual(cartel(1, 0, 'EO'));
  });

  test('el texto va con su cartel al moverlo, cambiarlo de sitio, copiarlo o darle otra forma a la pista, y se pierde si se quita', () => {
    const { doc, en } = abrir();
    doc.aplicar(moverObjeto(en, de(1), de(2)));
    expect([doc.en(de(1)), doc.en(de(2))]).toEqual([pista(1, 0, 'EO', { item: 'moneda' }), cartel(2, 0, 'O', 'Hola')]);
    doc.deshacer();
    doc.aplicar(mover(doc.nivel, [de(1)], { x: 0, y: 2 }, en));
    expect(doc.en({ x: 1, y: 2 })!.texto).toBe('Hola');
    expect(copiar(doc.nivel, { x: 0, y: 2, ancho: 3, alto: 1 })!.pistas[0]!.texto).toBe('Hola');
    doc.deshacer();
    doc.aplicar({ tipo: 'forma', casilla: de(1), forma: { tipo: 'pista', brazos: ['N', 'E', 'O'], flechas: [] }, bloque: '1' });
    expect(doc.en(de(1))!.texto).toBe('Hola');
    doc.aplicar({ tipo: 'cambiar', casillas: [de(1)], cambios: { item: 'tnt' } });
    expect(doc.en(de(1))).not.toHaveProperty('texto');
    expect(escribirNivel(leerNivel(doc.texto))).toBe(doc.texto);
  });

  test('se pulsa donde está plantado, y la ayuda lee lo que pone', () => {
    const { en } = abrir();
    expect(loQueHay(en, { x: 1.85, y: 0.15 }).clase).toBe('objeto');
    expect(loQueHay(en, { x: 1.5, y: 0.5 }).clase).toBe('pista');
    const { x, w } = cajaObjeto('cartel', { brazos: ['E', 'O'] });
    expect(x + w).toBeLessThanOrEqual(100);
    expect(nombreItem('cartel')).toBe('Cartel');
    expect(ayudaCasilla(de(1), en(de(1)))).toMatchObject({ nombre: 'Cartel', ademas: [{ texto: '«Hola»' }, {}] });
  });
});
