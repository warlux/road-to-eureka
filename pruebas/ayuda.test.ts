// El modo de ayuda del editor (plan, T7.12): todo tiene su explicación, y se dice en cristiano.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ayudaCasilla, ayudaPieza, type Ayuda, type AyudaCasilla, FRANJA, LIMITES, MANDOS, OBJETOS } from '../src/editor/ayuda.ts';
import { CATALOGO } from '../src/editor/catalogo.ts';
import { ITEMS } from '../src/nucleo/items.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import { pista } from './niveles.ts';

const codigo = (f: string): string => readFileSync(`src/editor/${f}`, 'utf8');
/** Con el modo puesto no se llega a ellas: son ventanas encima del editor, o el propio modo. */
const APARTE = ['Dialogo.ts', 'ListaNiveles.ts', 'Prueba.ts', 'ModoAyuda.ts', 'exportar.ts'];
const archivos = readdirSync('src/editor').filter((f) => f.endsWith('.ts') && !APARTE.includes(f));

const piezas = CATALOGO.flatMap((p) => p.piezas).map(({ nombre, sello }) => ayudaPieza(nombre, sello));
const casillas = [
  ayudaCasilla({ x: 6, y: 19 }, undefined),
  ...['', 'N', 'NS', 'NE', 'NSE', 'NSEO'].map((brazos) => ayudaCasilla({ x: 1, y: 1 }, pista(1, 1, brazos), { esInicio: true })),
];

describe('ayuda', () => {
  test('ningún mando del editor se crea sin su explicación, y no queda ninguno al dejar el ratón quieto', () => {
    const sin = archivos.flatMap((f) => [...codigo(f).matchAll(/^.*(?<!explicado\()\b(?:elemento\('(?:button|input|select|textarea)'|(?<!#)boton\().*$/gm)]
      .map(([linea]) => `${f}: ${linea.trim()}`)
      .filter((l) => !/\bboton\(cual: /.test(l) && !/#paleta\.boton\(/.test(l)));
    expect(sin).toEqual([]);
    const quietos = readdirSync('src/editor').filter((f) => f.endsWith('.ts')).flatMap((f) => [...codigo(f).matchAll(/^.*(?<!document)(?:\.title\b|\btitle:|'title').*$/gm)].map(([l]) => `${f}: ${l.trim()}`));
    expect(quietos).toEqual([]);
  });

  test('ninguna explicación sobra', () => {
    const todo = archivos.filter((f) => f !== 'ayuda.ts').map(codigo).join('\n');
    const sobran = Object.keys(MANDOS).filter((k) => !new RegExp(`'${k}'|MANDOS\\.${k}\\b`).test(todo) && !k.startsWith('pestana'));
    expect(sobran).toEqual([]);
    for (const { nombre } of CATALOGO) expect(MANDOS).toHaveProperty(`pestana${nombre}`);
  });

  test('cada pieza y cada objeto tienen la suya', () => {
    for (const { nombre, texto } of piezas) expect(texto, nombre).not.toBe('');
    for (const item of Object.keys(ITEMS)) if (item !== 'abismo') expect(OBJETOS).toHaveProperty(item);
  });

  test('caben de un vistazo, y no dicen «bloque» ni (6, 19)', () => {
    const todas: readonly (Ayuda | AyudaCasilla)[] = [...Object.values(MANDOS), ...piezas, ...casillas];
    const textos = todas.flatMap((x) => [x.nombre, x.texto, ...('ademas' in x ? x.ademas.map((y) => y.texto) : [])]).concat(Object.values(OBJETOS), Object.values(LIMITES), Object.values(FRANJA));
    for (const t of textos) {
      expect(t.length, t).toBeGreaterThan(0);
      expect(t.length, t).toBeLessThan(190);
      expect(t).not.toMatch(/\bbloques?\b|\(\d+, ?\d+\)|undefined/i);
    }
  });

  test('una casilla cuenta todo lo que hay en ella', () => {
    const p = { ...pista(6, 19, 'NSE', { item: 'muro', bloque: '3', secreto: true }), flechas: ['N'] as const, compuertas: ['S'] as const };
    const { nombre, donde, ademas } = ayudaCasilla(p, p, { esInicio: true });
    expect([nombre, donde]).toEqual(['Muro', 'G20 · zona 3']);
    expect(ademas.map((x) => x.nombre)).toEqual(['Cruce en T', 'Inicio', 'Solo entrar: norte', 'Compuerta: sur', 'Pista secreta']);
  });

  test('de un túnel se explica cuál es, se pulse la parte que se pulse', () => {
    const tunel = (['tunelMeta', 'pasarNivel', 'tunelSalida'] as const).map((item, i) => ({ ...pista(i, 0, 'EO', { item }), tipo: 'tunel' as const }));
    for (const p of tunel) expect(ayudaCasilla(p, p, { tunel }).nombre).toBe('Túnel EUREKA');
    const conLlave = tunel.map((p, i) => ({ ...p, item: i === 1 ? undefined : i ? ('tunelSalida' as const) : ('tunel' as const) }));
    for (const p of conLlave) expect(ayudaCasilla(p, p, { tunel: conLlave }).nombre).toBe('Túnel con llave');
    const dePie = (t: readonly PistaNivel[]) => t.map((p) => ({ ...p, x: p.y, y: p.x, brazos: ['N', 'S'] as const }));
    for (const p of dePie(tunel)) expect(ayudaCasilla(p, p, { tunel: dePie(tunel) }).nombre).toBe('Túnel EUREKA vertical');
    for (const p of dePie(conLlave)) expect(ayudaCasilla(p, p, { tunel: dePie(conLlave) })).toMatchObject({ nombre: 'Túnel con llave vertical', texto: expect.stringContaining('de arriba abajo') });
  });
});
