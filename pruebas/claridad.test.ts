// El editor, más claro de entender (plan, T7.10 y T7.11).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Comando } from '../src/editor/comandos.ts';
import { Documento } from '../src/editor/documento.ts';
import { estadoNivel } from '../src/editor/estadoNivel.ts';
import { conInicio } from '../src/editor/inicio.ts';
import { archivoDe } from '../src/editor/nombres.ts';
import { CATALOGO } from '../src/editor/catalogo.ts';
import { copiar, estampar, unirPuntas, type Sello } from '../src/editor/sellos.ts';
import { limiteBajo, trazar } from '../src/editor/trazo.ts';
import { PASOS, pasoActual, type Momento } from '../src/editor/tutorial.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { idValido, type Casilla, type Nivel } from '../src/nucleo/nivel.ts';
import { nivel, original, pista } from './niveles.ts';

const vacio: Nivel = { id: 'x', ancho: 10, alto: 10, pistas: [] };
const pieza = (nombre: string): Sello => CATALOGO.flatMap((p) => p.piezas).find((p) => p.nombre === nombre)!.sello;
const estado = (n: Nivel) => estadoNivel(n, analizar(n));

describe('inicio automático', () => {
  const poner = (doc: Documento, comandos: readonly Comando[]): boolean => doc.aplicar(conInicio(doc.nivel, comandos));

  test('lo pone la primera pista, trazada, de la paleta o pegada, y se deshace con ella', () => {
    const recorte = copiar(original('n1'), { x: 4, y: 34, ancho: 3, alto: 3 })!;
    const maneras: ((doc: Documento) => readonly Comando[])[] = [
      (doc) => trazar((c) => doc.en(c), doc.nivel, [{ x: 2, y: 3 }, { x: 3, y: 3 }], '0').comandos,
      (doc) => estampar(pieza('Cruce'), { x: 2, y: 3 }, '0', (c) => doc.en(c)),
      (doc) => estampar(recorte, { x: 2, y: 3 }, '0', (c) => doc.en(c)),
    ];
    for (const manera of maneras) {
      const doc = new Documento(vacio);
      poner(doc, manera(doc));
      expect(doc.en(doc.nivel.inicio!)).toBeDefined();
      doc.deshacer();
      expect([doc.nivel.inicio, doc.nivel.pistas]).toEqual([undefined, []]);
    }
  });

  test('no en un abismo ni en un túnel, ni mueve el que ya hay', () => {
    const doc = new Documento(vacio);
    const en = (c: Casilla) => doc.en(c);
    poner(doc, estampar(pieza('Abismo'), { x: 1, y: 1 }, '0', en));
    poner(doc, estampar(pieza('Túnel EUREKA'), { x: 5, y: 5 }, '0', en));
    expect(doc.nivel.inicio).toBeUndefined();
    poner(doc, estampar(pieza('Cruce'), { x: 2, y: 2 }, '0', en));
    poner(doc, estampar(pieza('Cruce'), { x: 3, y: 2 }, '0', en));
    expect(doc.nivel.inicio).toEqual({ x: 2, y: 2 });
  });
});

describe('puntas', () => {
  test('un túnel puesto junto al final de un camino se une a él; una pista de paso no gana brazos', () => {
    const doc = new Documento({ ...vacio, pistas: [pista(1, 1, 'E'), pista(2, 1, 'O'), pista(5, 5, 'NS')] });
    const en = (c: Casilla) => doc.en(c);
    doc.aplicar(unirPuntas(pieza('Túnel EUREKA'), { x: 3, y: 1 }, en));
    expect(doc.en({ x: 2, y: 1 })!.brazos).toEqual(['E', 'O']);
    expect(unirPuntas(pieza('Recta horizontal'), { x: 6, y: 5 }, en)).toEqual([]);
  });
});

describe('límites', () => {
  const pistas = [pista(1, 1, 'NSE'), pista(2, 1, 'O', { item: 'moneda' })];
  const en = (c: Casilla) => pistas.find((p) => p.x === c.x && p.y === c.y);

  test('caen en el brazo más cercano, también desde el centro o desde un lado sin brazo', () => {
    const lado = (x: number, y: number) => limiteBajo(en, { x, y }, 'flechas')?.lado;
    expect([lado(1.5, 1.1), lado(1.5, 1.9), lado(1.95, 1.5), lado(2.9, 1.5)]).toEqual(['N', 'S', 'E', 'O']);
    expect(['N', 'S', 'E']).toContain(lado(1.05, 1.5));
    expect(lado(1.5, 1.5)).toBeDefined();
    expect(lado(4.5, 4.5)).toBeUndefined();
  });

  test('un clic lo pone y otro lo quita', () => {
    const doc = new Documento({ ...vacio, pistas });
    for (const cual of ['flechas', 'compuertas'] as const) {
      const clic = () => doc.aplicar(limiteBajo((c) => doc.en(c), { x: 1.5, y: 1.1 }, cual)!.toque.comando);
      clic();
      expect(doc.en({ x: 1, y: 1 })![cual]).toEqual(['N']);
      clic();
      expect(doc.en({ x: 1, y: 1 })![cual] ?? []).toEqual([]);
    }
  });
});

describe('cómo está el nivel', () => {
  test('a medio hacer dice qué falta, sin marcas ni otros avisos', () => {
    expect(estadoNivel(vacio, null)).toMatchObject({ tono: 'falta', texto: 'Traza un camino para empezar' });
    const camino = nivel([pista(0, 0, 'E'), pista(1, 0, 'O'), pista(5, 0, 'E', { bloque: '7' })]);
    expect(estado(camino)).toMatchObject({ tono: 'falta', texto: 'Para jugarlo falta: el túnel EUREKA', marcas: [] });
    expect(estadoNivel(camino, null).tono).toBe('mirando');
  });

  test('completable, y con avisos que señalan su casilla', () => {
    const n1 = original('n1');
    const { tono, texto, marcas } = estado(n1);
    expect([tono, texto]).toEqual(['avisos', 'Se puede completar · 2 avisos']);
    expect(marcas.length).toBeGreaterThan(0);
    expect(estado({ ...n1, desarrollo: true }).texto).toMatch(/^Nivel de desarrollo/);
  });
});

test('el archivo de un nivel sale de su nombre', () => {
  expect(['Nivel prueba', 'n2', 'Ñandú: el río (2)', '  A  b ', '🚗', 'CON', '-_-'].map(archivoDe)).toEqual(['nivel-prueba', 'n2', 'nandu-el-rio-2', 'a-b', 'nivel', 'nivel-con', '-_-']);
  for (const t of ['x'.repeat(200), `${'x'.repeat(39)} y`, 'con', 'aux ', '...', '日本']) expect(idValido(archivoDe(t))).toBe(true);
});

describe('tutorial', () => {
  test('cada paso se cumple al hacerlo, y deshacer devuelve al anterior', () => {
    const doc = new Documento(vacio);
    const en = (c: Casilla) => doc.en(c);
    const c = (x: number): Casilla => ({ x, y: 4 });
    let resto: Pick<Momento, 'bloque' | 'probado' | 'completado'> = { bloque: '0', probado: false, completado: false };
    const paso = (): number => pasoActual({ ...resto, nivel: doc.nivel, usando: null, avisos: analizar(doc.nivel).avisos.map((a) => a.codigo) });
    const pasar = (de: number, a: number): void => void doc.aplicar(conInicio(doc.nivel, trazar(en, doc.nivel, Array.from({ length: a - de + 1 }, (_, i) => c(de + i)), resto.bloque).comandos));

    expect(paso()).toBe(0);
    pasar(1, 3);
    expect(paso()).toBe(1);
    resto = { ...resto, probado: true };
    expect(paso()).toBe(2);
    resto = { ...resto, bloque: '1' };
    expect(paso()).toBe(3);
    pasar(3, 5);
    expect(paso()).toBe(4);
    const eureka = pieza('Túnel EUREKA');
    doc.aplicar([...unirPuntas(eureka, c(6), en), ...estampar(eureka, c(6), '1', en)]);
    expect(paso()).toBe(5);
    doc.aplicar(estampar(pieza('Llave'), c(2), '1', en));
    expect(paso()).toBe(6);
    expect(estado(doc.nivel)).toMatchObject({ tono: 'bien', texto: 'Se puede completar' });
    doc.deshacer();
    expect(paso()).toBe(5);
    doc.rehacer();
    resto = { ...resto, completado: true };
    expect(paso()).toBe(PASOS.length);
  });

  test('sus frases caben en un vistazo', () => {
    const m: Momento = { nivel: vacio, bloque: '0', avisos: [], usando: null, probado: false, completado: false };
    for (const p of PASOS) expect(p.texto(m).length).toBeLessThan(170);
  });
});

test('ningún texto para el usuario dice «bloque» ni nombra una casilla como (6, 19)', () => {
  const carpetas = ['src/editor', 'src/juego', 'src/nucleo', 'src/propios'];
  const archivos = carpetas.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
  const malos = archivos.flatMap((ruta) => {
    const codigo = readFileSync(ruta, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    // Textos con algún espacio: los sueltos son nombres internos. Lo que va dentro de `${}` es código.
    const textos = [...codigo.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, ''));
    return textos.filter((t) => /\s/.test(t) && (/\bbloques?\b/i.test(t) || /\(\d+, \d+\)/.test(t))).map((t) => `${ruta}: ${t}`);
  });
  expect(malos).toEqual([]);
});
