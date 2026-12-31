// Opciones que no son del sonido (plan, T6.2), y textos de los menús.
import { expect, test } from 'vitest';
import { CLAVE_PREFERENCIAS, guardarPreferencias, leerPreferencias, PREFERENCIAS_DE_FABRICA } from '../src/juego/preferencias.ts';
import { haAvanzado, partidaNueva } from '../src/nucleo/partida.ts';

const almacen = (inicial: string | null = null) => {
  const datos = new Map(inicial === null ? [] : [[CLAVE_PREFERENCIAS, inicial]]);
  return { getItem: (c: string) => datos.get(c) ?? null, setItem: (c: string, v: string) => void datos.set(c, v) };
};

test('se recuerdan', () => {
  const a = almacen();
  expect(leerPreferencias(() => a)).toEqual(PREFERENCIAS_DE_FABRICA);
  guardarPreferencias(() => a, { sacudida: false, estilo: 'clasico', ayudas: true });
  expect(leerPreferencias(() => a)).toEqual({ sacudida: false, estilo: 'clasico', ayudas: true });
});

test('datos estropeados, un estilo que no existe o no tener permiso no rompen nada', () => {
  for (const malo of ['{', 'null', '7', '{"sacudida":"no"}', '{"estilo":"toString"}']) expect(leerPreferencias(() => almacen(malo)), malo).toEqual(PREFERENCIAS_DE_FABRICA);
  const prohibido = (): never => {
    throw new Error('sin permiso');
  };
  expect(leerPreferencias(prohibido)).toEqual(PREFERENCIAS_DE_FABRICA);
  expect(() => guardarPreferencias(prohibido, PREFERENCIAS_DE_FABRICA)).not.toThrow();
});

test('empezar otra partida solo pregunta si hay algo que perder', () => {
  const p = partidaNueva('p0');
  expect(haAvanzado(p)).toBe(false);
  expect(haAvanzado({ ...p, nodo: 'n1' })).toBe(false); // haberse movido por el mapa no es nada
  expect(haAvanzado({ ...p, bolsa: { ...p.bolsa, llanta: 2 } })).toBe(false); // se reponen solas
  for (const cambio of [{ completados: ['autoescuela'] }, { dinero: 10_000 }, { vidas: 2 }, { secretos: { n1: ['9,24'] } }, { bolsa: { ...p.bolsa, salto: 1 } }, { bolsa: { ...p.bolsa, llanta: 5 } }]) {
    expect(haAvanzado({ ...p, ...cambio }), JSON.stringify(cambio)).toBe(true);
  }
});

test('de fábrica no se recuerdan las teclas en pantalla; si se piden, se guarda', () => {
  expect(PREFERENCIAS_DE_FABRICA.ayudas).toBe(false);
  expect(leerPreferencias(() => almacen('{"sacudida":true,"estilo":"clasico"}')).ayudas).toBe(false); // las de antes no lo decían
  expect(leerPreferencias(() => almacen('{"ayudas":true}')).ayudas).toBe(true);
});
