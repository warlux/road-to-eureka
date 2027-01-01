// Sonido (plan, 5.12): qué suena con qué, y volumen y silencio. Los niveles se miden en el navegador, en `sonidos.html`.
import { describe, expect, test } from 'vitest';
import { ITEMS } from '../src/nucleo/items.ts';
import { hayMecha } from '../src/nucleo/sim/proyectiles.ts';
import type { Evento, Origen } from '../src/nucleo/sim/estado.ts';
import { CATALOGO, duracion } from '../src/sonido/catalogo.ts';
import { Cambios, enApuros, MUDO, SONIDO_DE_EVENTO, SONIDO_DE_ITEM, sonidosDe, volumenApuros } from '../src/sonido/eventos.ts';
import { CLAVE_SONIDO, conFraccion, conVolumen, guardarOpciones, leerOpciones, SONIDO_DE_FABRICA } from '../src/sonido/opciones.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';
import estado from '../src/nucleo/sim/estado.ts?raw';

const sonidos = Object.keys(CATALOGO);

describe('cada evento tiene su sonido o es mudo a propósito', () => {
  /** Leídos del código, para que uno nuevo sin decidir haga fallar la prueba y no solo la revisión de tipos. */
  const tipos = [...estado.slice(estado.indexOf('export type Evento =')).matchAll(/readonly tipo: '(\w+)'/g)].map((m) => m[1]!);

  test('la tabla los tiene todos y ninguno de más', () => {
    expect(tipos.length).toBeGreaterThan(18);
    expect(Object.keys(SONIDO_DE_EVENTO).sort()).toEqual([...new Set(tipos)].sort());
  });

  test('los que no dependen de nada apuntan a sonidos que existen', () => {
    for (const eleccion of Object.values(SONIDO_DE_EVENTO)) if (typeof eleccion === 'string') expect([...sonidos, MUDO]).toContain(eleccion);
  });

  test('los items también', () => {
    expect(Object.keys(SONIDO_DE_ITEM).sort()).toEqual(Object.keys(ITEMS).sort());
    for (const eleccion of Object.values(SONIDO_DE_ITEM)) expect([...sonidos, MUDO]).toContain(eleccion);
  });
});

describe('qué suena', () => {
  const de = (eventos: Evento[], cae: 'abismo' | 'agua' | null = null) => sonidosDe(eventos, { cae, carro: { x: 5, y: 5 } }, 420);
  const recogido = (item: 'llaveFantasma' | 'muro'): Evento => ({ tipo: 'itemRecogido', item, x: 0, y: 0 });
  const secreto: Evento = { tipo: 'secretoEncontrado', de: 'pista', pista: 0, x: 0, y: 0 };

  test('un choque suena una vez, no también por el daño', () => {
    expect(de([recogido('muro'), { tipo: 'golpe', origen: 'muro', unidades: 1 }])).toEqual([{ sonido: 'muro', retraso: 0 }]);
  });

  test('cada golpe del combate suena según de qué es', () => {
    const golpe = (origen: Origen): Evento => ({ tipo: 'golpe', origen, unidades: 1 });
    expect(de([golpe('jefe')])).toEqual([{ sonido: 'contacto', retraso: 0 }]);
    for (const origen of ['laser', 'bolaFuego', 'mortero', 'tnt'] as const) expect(de([golpe(origen)])).toEqual([{ sonido: 'impacto', retraso: 0 }]);
    expect(de([{ tipo: 'itemUsado', item: 'tnt' }])).toEqual([{ sonido: 'tntPoner', retraso: 0 }]);
    expect(de([{ tipo: 'itemUsado', item: 'salto' }])).toEqual([]);
  });

  test('lo que ocurre lejos del carro se oye menos, y muy lejos, nada', () => {
    const disparo = (casillas: number): Evento => ({ tipo: 'disparo', arma: 'laser', x: 500 + casillas * 100, y: 500 });
    expect(de([disparo(2.5)])).toEqual([{ sonido: 'laser', retraso: 0 }]);
    const { volumen } = de([disparo(5)])[0]!;
    expect(volumen).toBeGreaterThan(0.2);
    expect(volumen).toBeLessThan(0.8);
    expect(de([disparo(8)])).toEqual([]);
  });

  test('la mecha suena desde que se deja la TNT hasta que estalla', () => {
    const c = new Conductor(nivel([pista(0, 0, '')]), jugadorInicial({ tnt: 1 }));
    expect(hayMecha(c.estado)).toBe(false);
    c.usarItem('tnt');
    let n = 0;
    for (; hayMecha(c.estado); n++) c.paso();

    expect(n).toBe(180);
    expect(c.tipos()).toContain('explosion');
  });

  test('el aviso de poca energía: con la última unidad y sin coraza, hasta que se repone, muere o termina', () => {
    const de = (energia: number, coraza: number) => ({ jugador: { ...jugadorInicial(), energia, coraza }, fin: null, reapareceEn: null });
    expect([3, 2, 1, 0].map((e) => enApuros(de(e, 0)))).toEqual([false, false, true, false]);
    expect(enApuros(de(1, 1))).toBe(false); // el golpe se lo lleva la coraza
    expect(enApuros({ ...de(1, 0), reapareceEn: 90 })).toBe(false);
    expect(enApuros({ ...de(1, 0), fin: 'nivelCompleto' })).toBe(false);
    // Se oye bien al principio, y después menos, pero sin callarse.
    expect(volumenApuros(0)).toBe(1);
    expect(volumenApuros(20_000)).toBeGreaterThan(0.2);
    expect(volumenApuros(20_000)).toBeLessThan(0.6);
    // Entre un aviso y el siguiente hay más silencio que sonido.
    expect(CATALOGO.pocaEnergia.cadaMs).toBeGreaterThan(3 * duracion(CATALOGO.pocaEnergia));
  });

  test('caer y estallar son distintos, y estallar espera al estallido', () => {
    expect(de([{ tipo: 'muerte' }], 'abismo')).toEqual([{ sonido: 'caer', retraso: 0 }]);
    expect(de([{ tipo: 'muerte' }], 'agua')).toEqual([{ sonido: 'hundirse', retraso: 0 }]);
    expect(de([{ tipo: 'muerte' }])).toEqual([{ sonido: 'estallar', retraso: 420 }]);
  });

  test('el secreto deja oír antes el item con el que coincide', () => {
    expect(de([secreto])).toEqual([{ sonido: 'secreto', retraso: 0 }]);
    const [llave, hallazgo] = de([recogido('llaveFantasma'), secreto]);
    expect(llave).toEqual({ sonido: 'llaveFantasma', retraso: 0 });
    expect(hallazgo!.retraso).toBeGreaterThan(0);
    expect(de([secreto, { ...secreto, de: 'item' }])).toHaveLength(1); // dos a la vez, un solo sonido
  });

  test('el tope suena al empezar a tocar, y cambiar de item, al cambiar', () => {
    const c = new Cambios();
    expect(c.leer({ topes: [], seleccionado: 'salto' })).toEqual([]);
    expect(c.leer({ topes: ['N'], seleccionado: 'salto' })).toEqual(['tope']);
    expect(c.leer({ topes: ['N'], seleccionado: 'escudo' })).toEqual(['cambiar']);
    expect(c.leer({ topes: ['N', 'E'], seleccionado: 'escudo' })).toEqual(['tope']);
    c.olvidar();
    expect(c.leer({ topes: [], seleccionado: 'salto' })).toEqual([]);
  });

  test('usar algo que no se tiene avisa, y no gasta ni hace nada más', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E')]), jugadorInicial());
    const { bolsa } = c.estado.jugador;
    const antes = { ...bolsa };

    expect(c.usarItem('sierra')).toEqual([{ tipo: 'usoVacio', item: null }]);
    expect(bolsa).toEqual(antes);
  });
});

describe('recetas', () => {
  test('son cortas, y las que más se repiten, las más breves', () => {
    // El del viaje por la meta dura lo que el viaje.
    for (const [nombre, receta] of Object.entries(CATALOGO)) expect(duracion(receta), nombre).toBeLessThanOrEqual(nombre === 'tunelViaje' ? 6000 : 1900);
    for (const nombre of ['tope', 'cambiar', 'menuMover', 'puerta'] as const) expect(duracion(CATALOGO[nombre]), nombre).toBeLessThanOrEqual(100);
  });

  test('sus valores se pueden sintetizar: ningún tono ni volumen es 0', () => {
    for (const [nombre, { capas }] of Object.entries(CATALOGO)) {
      for (const { tono, vol, dura, filtro } of capas) {
        for (const v of [tono, vol, dura, filtro?.hz ?? 1].flat()) expect(v, nombre).toBeGreaterThan(0);
        expect(vol, nombre).toBeLessThan(1);
      }
    }
  });
});

describe('volumen y silencio', () => {
  const almacen = (inicial?: string) => {
    let dato = inicial ?? null;
    return { getItem: (clave: string) => (clave === CLAVE_SONIDO ? dato : null), setItem: (_: string, v: string) => void (dato = v) };
  };

  test('se recuerdan', () => {
    const a = almacen();
    expect(leerOpciones(() => a)).toEqual(SONIDO_DE_FABRICA);
    guardarOpciones(() => a, { volumen: 30, silencio: true });

    expect(leerOpciones(() => a)).toEqual({ volumen: 30, silencio: true });
  });

  test('datos estropeados o sin permiso no rompen nada', () => {
    for (const malo of ['{', 'null', '7', '{"volumen":"alto","silencio":1}', '{"volumen":900}']) expect(leerOpciones(() => almacen(malo))).toEqual(SONIDO_DE_FABRICA);
    const prohibido = (): never => {
      throw new Error('sin permiso');
    };
    expect(leerOpciones(prohibido)).toEqual(SONIDO_DE_FABRICA);
    expect(() => guardarOpciones(prohibido, SONIDO_DE_FABRICA)).not.toThrow();
  });

  test('arrastrar la barra se ajusta al paso más cercano, sin salirse', () => {
    expect([-1, 0, 0.04, 0.06, 0.5, 0.97, 2].map((f) => conFraccion(f).volumen)).toEqual([0, 0, 0, 10, 50, 100, 100]);
    expect(conFraccion(0.3).silencio).toBe(false);
  });

  test('mover el volumen no sale de 0 a 100 y quita el silencio', () => {
    expect(conVolumen({ volumen: 100, silencio: true }, 1)).toEqual({ volumen: 100, silencio: false });
    expect(conVolumen({ volumen: 0, silencio: false }, -1).volumen).toBe(0);
    expect(conVolumen({ volumen: 60, silencio: false }, -1).volumen).toBe(50);
  });
});
