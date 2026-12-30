import { describe, expect, test } from 'vitest';
import { Borradores, convertirEn, cuandoFue, nombreLibre } from '../src/editor/borradores.ts';
import { Documento } from '../src/editor/documento.ts';
import { AlmacenEnMemoria } from '../src/juego/prueba.ts';
import { escribirNivel, idValido, leerNivel } from '../src/nucleo/nivel.ts';
import pruebaJefe from './copias/prueba-jefe.json';
import { nivel, original, pista } from './niveles.ts';

const uno = nivel([pista(0, 0, 'E')], { id: 'x' });

describe('Borradores', () => {
  test('lo que deja una página lo encuentra la siguiente, y cada una escribe solo lo suyo', () => {
    const almacen = new AlmacenEnMemoria({ partida: 'la del jugador' });
    const [a, b] = ['a', 'b'].map((s) => new Borradores(() => almacen, s)) as [Borradores, Borradores];
    expect(a.poner('n1', original('n1'), 'base', 1000)).toBe(true);
    a.poner('x', uno, null, 3000);
    b.poner('n1', uno, null, 2000);

    expect(a.ajenos().map((d) => [d.sesion, d.nombre, d.base, d.cuando])).toEqual([['b', 'n1', null, 2000]]);
    const [x, n1] = b.ajenos();
    expect([x!.nombre, n1!.nombre, n1!.base]).toEqual(['x', 'n1', 'base']);
    expect(escribirNivel(n1!.nivel)).toBe(escribirNivel(original('n1')));
    b.quitar('n1');
    expect(b.ajenos()).toHaveLength(2);
    b.descartar(n1!.clave);
    expect(b.ajenos().map((d) => d.nombre)).toEqual(['x']);
    expect(almacen.getItem('partida')).toBe('la del jugador');
  });

  test('los estropeados no se ofrecen ni impiden ver los demás', () => {
    const almacen = new AlmacenEnMemoria({ 'editor:borrador:z:1': '{', 'editor:borrador:z:2': '{"nombre":"a","texto":"{}","base":null,"cuando":1}', 'editor:borrador:z:3': 'null' });
    new Borradores(() => almacen, 'a').poner('x', uno, null, 1);
    expect(new Borradores(() => almacen, 'b').ajenos().map((d) => d.nombre)).toEqual(['x']);
    expect(almacen.length).toBe(4);
  });

  test('con el almacén lleno o bloqueado se dice, sin lanzar nada', () => {
    const lleno = new AlmacenEnMemoria();
    lleno.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const bloqueado = (): Storage => {
      throw new Error('SecurityError');
    };
    for (const almacen of [() => lleno, bloqueado]) {
      const b = new Borradores(almacen, 'a');
      expect(b.poner('x', uno, null, 1)).toBe(false);
      expect(b.ajenos()).toEqual([]);
      expect(() => b.quitar('x')).not.toThrow();
    }
  });
});

test('un nivel se convierte en cualquier otro en un solo paso, y se deshace', () => {
  const niveles = [original('n0'), original('n1'), original('prueba'), leerNivel(pruebaJefe), nivel([], { inicio: undefined, ancho: 1, alto: 1 })];
  for (const de of niveles) {
    for (const a of niveles) {
      const doc = new Documento(de);
      doc.aplicar(convertirEn(de, a));
      expect(doc.texto).toBe(escribirNivel({ ...a, id: de.id }));
      while (doc.deshacer());
      expect(doc.texto).toBe(escribirNivel(de));
    }
  }
});

test('renombrar no es un paso: al deshacer y rehacer se conserva el nombre nuevo', () => {
  const doc = new Documento(uno);
  doc.aplicar({ tipo: 'inicio', casilla: { x: 3, y: 3 } });
  doc.aplicar({ tipo: 'inicio', casilla: { x: 4, y: 4 } });
  doc.deshacer();
  doc.renombrar('y');
  doc.marcarGuardado();
  expect([doc.nivel.id, doc.conCambios]).toEqual(['y', false]);
  doc.rehacer();
  expect([doc.nivel.id, doc.nivel.inicio, doc.conCambios]).toEqual(['y', { x: 4, y: 4 }, true]);
  doc.deshacer();
  expect(doc.conCambios).toBe(false);
  doc.deshacer();
  expect([doc.nivel.id, doc.puedeDeshacer]).toEqual(['y', false]);
});

test('lo cambiado mientras se guardaba sigue pendiente', () => {
  const doc = new Documento(uno);
  doc.aplicar({ tipo: 'inicio', casilla: { x: 3, y: 3 } });
  const enviado = doc.texto;
  doc.aplicar({ tipo: 'inicio', casilla: { x: 4, y: 4 } });
  doc.marcarGuardado(enviado);
  expect(doc.conCambios).toBe(true);
  doc.deshacer();
  expect(doc.conCambios).toBe(false);
});

test('cuándo fue', () => {
  const ahora = new Date(2026, 0, 1, 0, 30).getTime();
  const fue = (...f: [number, number, number, number, number]): string => cuandoFue(new Date(...f).getTime(), ahora);
  expect(fue(2026, 0, 1, 0, 5)).toBe('hoy a las 0:05');
  expect(fue(2025, 11, 31, 23, 59)).toBe('ayer a las 23:59');
  expect(fue(2025, 11, 28, 9, 5)).toBe('el 28 de diciembre de 2025 a las 9:05');
});

test('nombres', () => {
  expect(nombreLibre('n1', (n) => ['n1', 'n1-2'].includes(n))).toBe('n1-3');
  expect(['n2', 'mi_nivel-3', 'a'.repeat(40)].every(idValido)).toBe(true);
  expect(['', 'N2', 'ñu', 'a b', 'con', 'lpt1', 'a'.repeat(41), '../x'].some(idValido)).toBe(false);
});
