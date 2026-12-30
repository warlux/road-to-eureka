// Opciones que no son del sonido (plan, T6.2), y textos de los menús.
import { expect, test } from 'vitest';
import { CLAVE_PREFERENCIAS, guardarPreferencias, leerPreferencias, PREFERENCIAS_DE_FABRICA } from '../src/juego/preferencias.ts';
import { MUNDO } from '../src/juego/niveles.ts';
import { resumenPartida } from '../src/juego/textos.ts';
import { partidaNueva } from '../src/nucleo/partida.ts';

const almacen = (inicial: string | null = null) => {
  const datos = new Map(inicial === null ? [] : [[CLAVE_PREFERENCIAS, inicial]]);
  return { getItem: (c: string) => datos.get(c) ?? null, setItem: (c: string, v: string) => void datos.set(c, v) };
};

test('se recuerdan', () => {
  const a = almacen();
  expect(leerPreferencias(() => a)).toEqual(PREFERENCIAS_DE_FABRICA);
  guardarPreferencias(() => a, { sacudida: false, estilo: 'clasico' });
  expect(leerPreferencias(() => a)).toEqual({ sacudida: false, estilo: 'clasico' });
});

test('datos estropeados, un estilo que no existe o no tener permiso no rompen nada', () => {
  for (const malo of ['{', 'null', '7', '{"sacudida":"no"}', '{"estilo":"toString"}']) expect(leerPreferencias(() => almacen(malo)), malo).toEqual(PREFERENCIAS_DE_FABRICA);
  const prohibido = (): never => {
    throw new Error('sin permiso');
  };
  expect(leerPreferencias(prohibido)).toEqual(PREFERENCIAS_DE_FABRICA);
  expect(() => guardarPreferencias(prohibido, PREFERENCIAS_DE_FABRICA)).not.toThrow();
});

test('al empezar de cero se dice qué se pierde', () => {
  const p = partidaNueva('p0');
  expect(resumenPartida(p, MUNDO)).toBe('0 niveles completados · 3 vidas');
  expect(resumenPartida({ ...p, vidas: 0, dinero: 120_000, completados: ['n0', 'n1'], secretos: { n1: ['9,24'] }, bolsa: { ...p.bolsa, salto: 2, llaveFantasma: 1 } }, MUNDO)).toBe(
    '1 nivel completado · 1 secreto · 120.000 de dinero · 3 items · última vida',
  );
});
