// Lo que escribe en el disco al guardar desde el editor (plan, T7.6). Todo en una carpeta temporal.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { guardarNivel, leerTodos } from '../herramientas/archivos-niveles.ts';
import { pluginNiveles, porQueNoSeAtiende } from '../herramientas/plugin-niveles.ts';
import { escribirNivel, type Nivel } from '../src/nucleo/nivel.ts';
import { nivel, original, pista } from './niveles.ts';

let raiz = '';
let carpeta = '';
beforeEach(() => {
  raiz = mkdtempSync(`${tmpdir()}/eureka-`);
  carpeta = `${raiz}/niveles`;
  mkdirSync(carpeta, { recursive: true });
});
afterEach(() => rmSync(raiz, { recursive: true }));

const texto = (id: string, cambios: Partial<Nivel> = {}): string => escribirNivel(nivel([pista(0, 0, 'E')], { id, ...cambios }));
const enDisco = (id: string): string => readFileSync(`${carpeta}/${id}.json`, 'utf8');
/** Todo lo que hay, para ver que un intento fallido no deja nada. */
const todo = (): string => JSON.stringify([readdirSync(raiz), readdirSync(carpeta), leerTodos(carpeta)]);

describe('guardarNivel', () => {
  test('crea el archivo, tal como lo escribe el núcleo, y no deja restos', () => {
    expect(guardarNivel(carpeta, { id: 'x1', texto: JSON.stringify(JSON.parse(texto('x1'))), base: null })).toEqual({ estado: 'guardado', texto: texto('x1') });
    expect(enDisco('x1')).toBe(texto('x1'));
    expect(readdirSync(carpeta)).toEqual(['x1.json']);
  });

  test('guardar n0 sin tocarlo no cambia ni un byte', () => {
    const n0 = escribirNivel(original('n0'));
    writeFileSync(`${carpeta}/n0.json`, n0);
    expect(guardarNivel(carpeta, { id: 'n0', texto: n0, base: n0 })).toMatchObject({ estado: 'guardado' });
    expect(enDisco('n0')).toBe(n0);
  });

  test('sobre uno que existe, o que cambió desde que se abrió, no escribe hasta que se le dice', () => {
    const [a, b, c] = [5, 6, 7].map((ancho) => texto('x1', { ancho })) as [string, string, string];
    writeFileSync(`${carpeta}/x1.json`, a);
    expect(guardarNivel(carpeta, { id: 'x1', texto: b, base: null })).toEqual({ estado: 'existe', texto: a });
    expect(guardarNivel(carpeta, { id: 'x1', texto: b, base: c })).toEqual({ estado: 'cambiado', texto: a });
    expect(enDisco('x1')).toBe(a);
    expect(guardarNivel(carpeta, { id: 'x1', texto: b, base: a })).toMatchObject({ estado: 'guardado' });
    expect(guardarNivel(carpeta, { id: 'x1', texto: c, base: a })).toMatchObject({ estado: 'cambiado' }); // ya no es el que vio
    expect(guardarNivel(carpeta, { id: 'x1', texto: c, base: b })).toMatchObject({ estado: 'guardado' });
    expect(enDisco('x1')).toBe(c);
  });

  test('si otro programa lo está leyendo, espera a que acabe', async () => {
    writeFileSync(`${carpeta}/x1.json`, texto('x1'));
    const turno = new Int32Array(new SharedArrayBuffer(8));
    const lector = new Worker(
      `const { workerData: { ruta, turno } } = require('node:worker_threads');
      const { openSync, closeSync } = require('node:fs');
      const archivo = openSync(ruta, 'r');
      Atomics.store(turno, 0, 1);
      Atomics.notify(turno, 0);
      Atomics.wait(turno, 1, 0, 200);
      closeSync(archivo);`,
      { eval: true, workerData: { ruta: `${carpeta}/x1.json`, turno } },
    );
    while (!Atomics.load(turno, 0)) await new Promise((r) => setTimeout(r, 5));
    const nuevo = texto('x1', { ancho: 9 });
    expect(guardarNivel(carpeta, { id: 'x1', texto: nuevo, base: texto('x1') })).toMatchObject({ estado: 'guardado' });
    expect(enDisco('x1')).toBe(nuevo);
    expect(readdirSync(carpeta)).toEqual(['x1.json']);
    await lector.terminate();
  });

  test('si lo han borrado, lo dice; y los finales de línea de Git no cuentan como cambio', () => {
    expect(guardarNivel(carpeta, { id: 'x1', texto: texto('x1'), base: texto('x1') })).toEqual({ estado: 'cambiado', texto: null });
    writeFileSync(`${carpeta}/x1.json`, texto('x1').replaceAll('\n', '\r\n'));
    expect(guardarNivel(carpeta, { id: 'x1', texto: texto('x1'), base: texto('x1') })).toMatchObject({ estado: 'guardado' });
  });

  test.each([
    '../fuera', '..', '.', '', '/x', '\\x', 'a/b', 'a\\b', '..\\fuera', '%2e%2e%2ffuera', 'C:x', 'C:\\x', 'x.json', 'x1.', 'x1 ', 'X1', 'ñ', 'a\0b', 'x1:flujo', 'a\nb',
    'con', 'nul', 'aux', 'prn', 'com1', 'lpt9', 'a'.repeat(41), '__proto__/x',
  ])('no escribe con el nombre %j', (id) => {
    const antes = todo();
    // También si el nivel lleva ese mismo nombre.
    const conId = texto('x1').replace('"x1"', JSON.stringify(id));
    for (const t of [texto('x1'), conId]) expect(guardarNivel(carpeta, { id, texto: t, base: null })).toMatchObject({ estado: 'rechazado' });
    expect(todo()).toBe(antes);
  });

  test.each([
    ['nada', null], ['una lista', []], ['sin base', { id: 'x1', texto: texto('x1') }], ['un nombre que no es texto', { id: ['x1'], texto: texto('x1'), base: null }],
    ['texto que no es JSON', { id: 'x1', texto: '{', base: null }], ['algo que no es un nivel', { id: 'x1', texto: '{"a":1}', base: null }],
    ['una pista fuera', { id: 'x1', texto: texto('x1').replace('"x": 0, "y": 0, "bloque"', '"x": 99, "y": 0, "bloque"'), base: null }],
    ['el nivel de otro nombre', { id: 'x1', texto: texto('x2'), base: null }],
  ])('rechaza %s', (_, peticion) => {
    expect(guardarNivel(carpeta, peticion)).toMatchObject({ estado: 'rechazado' });
    expect(readdirSync(carpeta)).toEqual([]);
  });

  test('un archivo con el nombre en mayúsculas o una carpeta no se pisan', () => {
    writeFileSync(`${carpeta}/X1.json`, 'mío');
    mkdirSync(`${carpeta}/x2.json`, { recursive: true });
    for (const id of ['x1', 'x2']) expect(guardarNivel(carpeta, { id, texto: texto(id), base: null })).toMatchObject({ estado: 'rechazado' });
    expect(readFileSync(`${carpeta}/X1.json`, 'utf8')).toBe('mío');
  });

  test('si no se puede escribir, el de antes sigue entero y no quedan restos', () => {
    expect(() => guardarNivel(`${raiz}/no-existe`, { id: 'x1', texto: texto('x1'), base: null })).toThrow();
    expect(existsSync(`${raiz}/no-existe`)).toBe(false);
  });

  test('la lista trae también los estropeados, y nada que no sea un nivel', () => {
    writeFileSync(`${carpeta}/roto.json`, '{');
    writeFileSync(`${carpeta}/x1.json.123.tmp`, 'a medias');
    writeFileSync(`${carpeta}/notas.txt`, 'hola');
    expect(leerTodos(carpeta)).toEqual({ roto: '{' });
  });
});

describe('peticiones', () => {
  const buenas = { host: '[::1]:5173', origin: 'http://[::1]:5173', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };

  test('solo se atiende a una página de este servidor', () => {
    expect(porQueNoSeAtiende('POST', buenas)).toBeNull();
    expect(porQueNoSeAtiende('GET', { host: buenas.host, 'sec-fetch-site': 'same-origin' })).toBeNull();
  });

  test.each([
    ['otro sitio', { ...buenas, origin: 'http://malo.example', 'sec-fetch-site': 'cross-site' }],
    ['otro puerto de este equipo', { ...buenas, origin: 'http://localhost:9999', 'sec-fetch-site': 'same-site' }],
    ['un origen falso', { ...buenas, origin: 'http://malo.example' }],
    ['sin origen', { ...buenas, origin: undefined }],
    ['origen nulo', { ...buenas, origin: 'null' }],
    ['sin cabeceras de navegador', { host: buenas.host, 'content-type': 'application/json' }],
    ['un formulario', { ...buenas, 'content-type': 'text/plain' }],
  ])('rechaza %s', (_, cabeceras) => expect(porQueNoSeAtiende('POST', cabeceras)).not.toBeNull());

  test.each(['PUT', 'DELETE', 'OPTIONS', 'HEAD', ''])('rechaza el método «%s»', (metodo) => expect(porQueNoSeAtiende(metodo, buenas)).not.toBeNull());
});

describe('módulos', () => {
  /** Lo que daría `virtual:niveles/…` con esta carpeta. */
  const cargar = (cual: 'mapa' | 'todos', command: 'build' | 'serve'): string[] => {
    const sitio = `${raiz}/src/datos`;
    mkdirSync(`${sitio}/niveles`, { recursive: true });
    for (const id of ['n1', 'n2', 'prueba']) writeFileSync(`${sitio}/niveles/${id}.json`, id === 'n2' ? '{ roto' : texto(id));
    writeFileSync(`${sitio}/overworld.json`, JSON.stringify({ nodos: [{ id: 'p' }, { nivel: 'n1' }, { nivel: 'n2' }, { nivel: 'n3' }] }));
    const plugin = pluginNiveles() as unknown as { configResolved(c: object): void; load(id: string): string };
    plugin.configResolved({ root: raiz, command });
    return Object.keys(JSON.parse(plugin.load(`\0virtual:niveles/${cual}`).slice('export default '.length, -1)) as object);
  };

  test('se publican solo los del mapa que existan, aunque estén rotos; al desarrollar, todos', () => {
    expect(cargar('mapa', 'build')).toEqual(['n1', 'n2']);
    expect(cargar('todos', 'build')).toEqual(['n1', 'n2']);
    expect(cargar('todos', 'serve')).toEqual(['n1', 'n2', 'prueba']);
  });
});
