// Los niveles del jugador (plan, 5.22 y T7.9).
import { beforeEach, describe, expect, test } from 'vitest';
import { Borradores } from '../src/editor/borradores.ts';
import { Documento } from '../src/editor/documento.ts';
import { AlmacenEnMemoria } from '../src/juego/prueba.ts';
import { distanciaHacia } from '../src/juego/tarjetas.ts';
import { ErrorNivel, escribirNivel, leerNivel, type Nivel } from '../src/nucleo/nivel.ts';
import { limpiarNombre, NOMBRE_MAX } from '../src/nucleo/nombre.ts';
import { BorradoresPropios } from '../src/propios/BorradoresPropios.ts';
import { fallosDe, leerAjeno, nombreDeArchivo } from '../src/propios/importar.ts';
import { esIdPropio, nombreSiguiente, nuevoId, PAPELERA_MS, Propios, sueltos, textoPropio } from '../src/propios/Propios.ts';
import { BaseEnMemoria } from './baseEnMemoria.ts';
import { nivel, pista } from './niveles.ts';

const conNombre = (nombre: string, mas: Partial<Nivel> = {}): Nivel => ({ ...nivel([pista(0, 0, 'E'), pista(1, 0, 'O')], { id: 'x' }), nombre, ...mas });

let base: BaseEnMemoria;
let ahora: number;
let avisos: string[];
let propios: Propios;
beforeEach(() => {
  base = new BaseEnMemoria();
  ahora = 1_000_000;
  avisos = [];
  propios = new Propios(base, (id) => avisos.push(id), () => ahora++);
});
const nombres = async (): Promise<string[]> => (await propios.lista()).niveles.map((f) => f.nombre);

describe('nombre libre', () => {
  test('admite acentos, espacios, emojis y etiquetas: es solo texto', () => {
    for (const bueno of ['Ñandú en el río', '🚗💨 Pista 1', '👩‍👩‍👧', '<img src=x onerror=alert(1)>', '__proto__', 'مرحبا', '1']) expect(limpiarNombre(bueno)).toBe(bueno);
  });

  test('quita lo que no se ve o descoloca la página, y corta los larguísimos', () => {
    expect(limpiarNombre('  uno\n\tdos\u202e  tres\u0000 ')).toBe('uno dos tres');
    for (const vacio of ['', '   ', '\u200b\ufeff', '\n', '\ud800', '\u0301']) expect(limpiarNombre(vacio)).toBeUndefined();
    expect([...limpiarNombre('🚗'.repeat(500))!]).toHaveLength(NOMBRE_MAX);
    expect(limpiarNombre('a'.repeat(5_000_000))).toHaveLength(NOMBRE_MAX);
    expect(limpiarNombre(`a${'\u0301'.repeat(300)}`)!.length).toBeLessThan(6);
  });

  test('va en el archivo, y los que no lo llevan se escriben igual que siempre', () => {
    const n = conNombre('Río "Ñ" 🚗');
    expect(leerNivel(escribirNivel(n))).toEqual(n);
    const { nombre: _, ...sin } = n;
    expect(escribirNivel(sin)).not.toContain('nombre');
    expect(() => leerNivel(JSON.stringify({ version: 2, id: 'a', nombre: 3, ancho: 1, alto: 1, pistas: [] }))).toThrow('nombre: se esperaba un texto y hay 3');
  });

  test('cambiarlo en el editor se puede deshacer', () => {
    const doc = new Documento(conNombre('Uno'));
    doc.aplicar({ tipo: 'datos', nombre: 'Dos' });
    expect([doc.nivel.nombre, doc.conCambios]).toEqual(['Dos', true]);
    doc.aplicar({ tipo: 'datos', nombre: null });
    expect(doc.nivel.nombre).toBeUndefined();
    doc.deshacer();
    doc.deshacer();
    expect([doc.nivel.nombre, doc.conCambios]).toEqual(['Uno', false]);
  });

  test('las copias se numeran, sin pasarse de largo', () => {
    expect(nombreSiguiente('Lago', [])).toBe('Lago');
    expect(nombreSiguiente('Lago', ['Lago'])).toBe('Lago (2)');
    expect(nombreSiguiente('Lago (2)', ['Lago', 'Lago (2)'])).toBe('Lago (3)');
    const largo = 'x'.repeat(NOMBRE_MAX);
    expect(nombreSiguiente(largo, [largo])).toHaveLength(NOMBRE_MAX);
  });

  test('como nombre de archivo no lleva nada que Windows no admita', () => {
    expect(nombreDeArchivo('a/b\\c: ¿Ñ? 🚗...')).toBe('a b c ¿Ñ 🚗.json');
    expect(nombreDeArchivo('???')).toBe('nivel.json');
  });
});

describe('guardar', () => {
  test('dos pueden llamarse igual, y cada uno tiene su id', async () => {
    const [a, b] = [nuevoId(), nuevoId()];
    expect([esIdPropio(a), esIdPropio('n1'), esIdPropio('prueba-jefe')]).toEqual([true, false, false]);
    for (const id of [a, b]) expect((await propios.guardar(id, textoPropio(conNombre('Igual'), id), null)).estado).toBe('guardado');
    expect(await nombres()).toEqual(['Igual', 'Igual']);
    expect(leerNivel(await propios.leer(a))).toMatchObject({ id: a, nombre: 'Igual' });
    expect(avisos).toEqual([a, b]);
  });

  test('lo que se cambió o se borró en otra pestaña no se pisa sin preguntar', async () => {
    const { id } = await propios.agregar(conNombre('Uno'));
    const mio = (await propios.leer(id))!;
    const [tuyo, otro] = ['Tuyo', 'Otro'].map((n) => textoPropio(conNombre(n), id)) as [string, string];
    await propios.guardar(id, otro, mio);
    expect(await propios.guardar(id, tuyo, mio)).toEqual({ estado: 'cambiado', texto: otro });
    expect(await propios.guardar(id, tuyo, null)).toEqual({ estado: 'existe', texto: otro });
    await propios.borrar(id);
    expect(await propios.guardar(id, tuyo, otro)).toEqual({ estado: 'cambiado', texto: null });
    expect((await propios.guardar(id, tuyo, null)).estado).toBe('guardado'); // se ha aceptado: vuelve
    expect(await nombres()).toEqual(['Tuyo']);
  });

  test('sin sitio tira antes la papelera; si aun así no cabe, lo dice y deja lo que había', async () => {
    const texto = (id: string): string => textoPropio(conNombre('Uno'), id);
    const [a, b, c] = [nuevoId(), nuevoId(), nuevoId()];
    base.sitio = texto(a).length * 2.5;
    await propios.guardar(a, texto(a), null);
    await propios.guardar(b, texto(b), null);
    expect(await propios.guardar(c, texto(c), null)).toEqual({ estado: 'rechazado', motivo: 'no queda sitio en el navegador' });
    expect((await propios.lista()).niveles.map((f) => f.id)).toEqual([b, a]);
    await propios.borrar(a);
    expect((await propios.guardar(c, texto(c), null)).estado).toBe('guardado');
    expect((await propios.lista()).borrados).toEqual([]);
  });

  test('con la base bloqueada se explica, sin lanzar nada', async () => {
    base.bloqueada = true;
    const r = await propios.guardar(nuevoId(), textoPropio(conNombre('Uno'), 'x'), null);
    expect(r).toMatchObject({ estado: 'rechazado', motivo: expect.stringContaining('no deja guardar') });
    const borradores = new BorradoresPropios(propios, 'a');
    expect(await borradores.poner('x', conNombre('Uno'), null, 1)).toBe(false);
    expect(await borradores.ajenos()).toEqual([]);
    borradores.quitar('x');
  });

  test('un nivel del juego copiado aquí deja de ser de desarrollo', async () => {
    const { id } = await propios.agregar({ ...conNombre('Uno'), desarrollo: true });
    expect(leerNivel(await propios.leer(id)).desarrollo).toBeUndefined();
  });
});

describe('borrar, copiar y completar', () => {
  test('un borrado se recupera durante un día, con todo', async () => {
    const { id } = await propios.agregar(conNombre('Uno'));
    const texto = (await propios.leer(id))!;
    await propios.completar(id, texto);
    await propios.borrar(id);
    expect([await propios.leer(id), await nombres(), (await propios.lista()).borrados.map((f) => f.id)]).toEqual([null, [], [id]]);
    await propios.recuperar(id);
    expect(await propios.leer(id)).toBe(texto);
    expect((await propios.lista()).niveles[0]).toMatchObject({ id, completado: true });
    await propios.borrar(id);
    ahora += PAPELERA_MS + 10;
    expect((await propios.lista()).borrados).toEqual([]);
    expect(await propios.vaciarPapelera()).toBe(1);
    expect(base.cajas.textos.size).toBe(0);
  });

  test('una copia es otro nivel, sin completar', async () => {
    const uno = await propios.agregar(conNombre('Uno'));
    await propios.completar(uno.id, (await propios.leer(uno.id))!);
    const copia = await propios.agregar(leerNivel(await propios.leer(uno.id)));
    expect(copia).toMatchObject({ nombre: 'Uno (2)', completado: false });
    expect(copia.id).not.toBe(uno.id);
    expect(leerNivel(await propios.leer(copia.id)).id).toBe(copia.id);
  });

  test('completado vale para ese recorrido: cambiarle el nombre lo conserva, y tocar las pistas, no', async () => {
    const { id } = await propios.agregar(conNombre('Uno'));
    const [uno, dos, tres] = [(await propios.leer(id))!, textoPropio(conNombre('Dos'), id), textoPropio(conNombre('Dos', { ancho: 3 }), id)];
    const completado = async (): Promise<boolean> => (await propios.lista()).niveles[0]!.completado;
    await propios.completar(id, uno);
    await propios.guardar(id, dos, uno);
    expect(await completado()).toBe(true);
    await propios.guardar(id, tres, dos);
    expect(await completado()).toBe(false);
    await propios.completar(id, dos); // se jugaba el de antes
    expect(await completado()).toBe(false);
  });
});

describe('importar', () => {
  const crudo = (cambios: object): string => JSON.stringify({ version: 2, id: 'a', ancho: 2, alto: 2, pistas: [], ...cambios });

  test('lo roto, lo enorme y lo malicioso se rechaza con un motivo corto', () => {
    const malos = [
      '', 'hola', 'null', '[]', '{}', '"x"', crudo({ ancho: 1e9 }), crudo({ alto: 201 }), crudo({ ancho: 1e999 }), crudo({ pistas: {} }), crudo({ version: 9 }),
      crudo({ id: '../../n1' }), crudo({ pistas: [{ x: 0, y: 0, bloque: 'b'.repeat(1000), brazos: 'N' }] }), crudo({ pistas: Array(5000).fill({ x: 'a'.repeat(50) }) }),
      crudo({ pistas: [{ x: 'a'.repeat(300_000), ...Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, 1])) }] }),
      crudo({ pistas: [{ x: 0, y: 0, bloque: '0', brazos: 'X'.repeat(500_000) + 'N'.repeat(500_000) }] }), ' '.repeat(8_000_001), '['.repeat(100_000) + ']'.repeat(100_000),
    ];
    const antes = performance.now();
    for (const malo of malos) {
      let fallos: string[] = [];
      try {
        leerAjeno(malo);
      } catch (error) {
        fallos = fallosDe(error);
      }
      expect(fallos.length).toBeGreaterThan(0);
      expect(fallos.length).toBeLessThanOrEqual(7);
      for (const f of fallos) expect(f.length).toBeLessThan(220);
    }
    expect(performance.now() - antes).toBeLessThan(3000);
  });

  test('`__proto__` no cambia nada de los demás objetos', () => {
    expect(() => leerAjeno('{"version":2,"id":"a","ancho":1,"alto":1,"pistas":[],"__proto__":{"roto":true}}')).toThrow(ErrorNivel);
    expect(({} as Record<string, unknown>).roto).toBeUndefined();
  });

  test('uno bueno entra como nuevo, aunque ya esté', async () => {
    const bueno = leerAjeno(`\uFEFF${escribirNivel(conNombre('Uno'))}`);
    await propios.agregar(bueno);
    await propios.agregar(bueno);
    expect(await nombres()).toEqual(['Uno (2)', 'Uno']);
  });
});

test('las flechas van a la tarjeta de al lado y a la de la fila siguiente, también si está incompleta', () => {
  const caja = (columna: number, fila: number) => ({ left: columna * 100, right: columna * 100 + 90, top: fila * 100, bottom: fila * 100 + 90 });
  const cajas = [caja(0, 0), caja(1, 0), caja(2, 0), caja(0, 1), caja(1, 1)];
  const desde = (i: number, hacia: readonly [number, number]): number | undefined =>
    cajas.flatMap((c, j) => {
      const d = j === i ? null : distanciaHacia(cajas[i]!, c, hacia);
      return d === null ? [] : [{ j, d }];
    }).sort((x, y) => x.d - y.d)[0]?.j;
  expect([desde(0, [1, 0]), desde(2, [1, 0]), desde(2, [-1, 0]), desde(2, [0, 1]), desde(4, [0, -1]), desde(0, [0, -1])]).toEqual([1, undefined, 1, 4, 1, undefined]);
});

describe('borradores', () => {
  test('en la lista sale lo que nunca se guardó, y lo que se siguió editando después de borrarlo; lo demás no', async () => {
    const [vivo, borrado] = [await propios.agregar(conNombre('Vivo')), await propios.agregar(conNombre('Borrado'))];
    const de = new BorradoresPropios(propios, 'a');
    await de.poner('p-nuevo-1', conNombre('Nuevo'), null, 1);
    await de.poner(vivo.id, conNombre('Vivo'), 'algo', 2);
    await de.poner(borrado.id, conNombre('Borrado'), 'algo', 3);
    await propios.borrar(borrado.id);
    const ver = async () => sueltos(await propios.borradores(), await propios.lista());
    expect((await ver()).nuevos.map((b) => b.nombre)).toEqual(['p-nuevo-1']);
    expect([...(await ver()).conCambios]).toEqual([vivo.id]);
    await new BorradoresPropios(propios, 'b').poner(borrado.id, conNombre('Borrado'), 'algo', ahora + 5);
    expect((await ver()).nuevos.map((b) => b.nombre)).toEqual([borrado.id, 'p-nuevo-1']);
    // Al vaciar la papelera se va lo anterior al borrado, y lo de después se queda.
    await propios.vaciarPapelera(true);
    expect((await propios.borradores()).map((b) => [b.sesion, b.nombre])).toEqual([['b', borrado.id], ['a', vivo.id], ['a', 'p-nuevo-1']]);
  });

  test('los de los niveles propios no se mezclan con los del juego ni usan su almacén', async () => {
    const almacen = new AlmacenEnMemoria({ partida: 'la del jugador' });
    new Borradores(() => almacen, 'vieja').poner('n1', nivel([pista(0, 0, 'E')], { id: 'n1' }), 'base', 1);
    const copia = JSON.stringify(almacen.copia);
    const [a, b] = ['a', 'b'].map((s) => new BorradoresPropios(propios, s)) as [BorradoresPropios, BorradoresPropios];
    expect(await a.poner('p-1-a', conNombre('Uno'), null, 5)).toBe(true);
    expect(await a.ajenos()).toEqual([]);
    const [suyo] = await b.ajenos();
    expect(suyo).toMatchObject({ sesion: 'a', nombre: 'p-1-a', base: null, cuando: 5, nivel: { nombre: 'Uno' } });
    expect(JSON.stringify(almacen.copia)).toBe(copia);
    expect(new Borradores(() => almacen, 'b').ajenos().map((d) => d.nombre)).toEqual(['n1']);
    b.descartar(suyo!.clave);
    expect(await b.ajenos()).toEqual([]);
  });

  test('uno del juego que dejaría a la partida sin sitio no se apunta, y queda el anterior', () => {
    const almacen = new AlmacenEnMemoria();
    const poner = almacen.setItem.bind(almacen);
    let cabe = 5_000_000;
    almacen.setItem = (k, v) => {
      if (Object.entries(almacen.copia).reduce((n, [c, t]) => n + (c === k ? 0 : t.length), v.length) > cabe) throw new DOMException('lleno', 'QuotaExceededError');
      poner(k, v);
    };
    const borradores = new Borradores(() => almacen, 'a');
    const n = nivel([pista(0, 0, 'E')], { id: 'n1' });
    expect(borradores.poner('n1', n, null, 1)).toBe(true);
    const antes = JSON.stringify(almacen.copia);
    cabe = 100_000;
    expect(borradores.poner('n1', n, null, 2)).toBe(false);
    expect(JSON.stringify(almacen.copia)).toBe(antes);
  });
});
