// La autoescuela (plan, T6.7): se completa, no se puede nadie quedar atascado haciéndolo mal, y no toca la partida.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { leerMs } from '../src/juego/carteles.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import { PASOS_POR_SEGUNDO } from '../src/nucleo/constantes.ts';
import { ITEMS, SELECTOR } from '../src/nucleo/items.ts';
import { escribirNivel, indexar, leerNivel } from '../src/nucleo/nivel.ts';
import { CARTEL_MAX, trozosDeCartel } from '../src/nucleo/nombre.ts';
import { LADOS } from '../src/nucleo/pistas.ts';
import { jugadorInicial, type EstadoSim } from '../src/nucleo/sim/estado.ts';
import { Conductor, hacia, seguirRuta } from './conductor.ts';

const texto = readFileSync('src/datos/niveles/autoescuela.json', 'utf8').replaceAll('\r\n', '\n');
const nivel = leerNivel(texto);
const en = indexar(nivel.pistas);
const carteles = nivel.pistas.filter((p) => p.item === 'cartel');

describe('el nivel', () => {
  test('está bien escrito, y el validador no tiene nada que decir', () => {
    expect(escribirNivel(nivel)).toBe(texto);
    expect(analizar(nivel)).toMatchObject({ avisos: [], parcial: false });
    expect(nivel.desarrollo).toBeUndefined();
  });

  test('enseña todo lo que hay que saber', () => {
    const items = new Set(nivel.pistas.map((p) => p.item));
    for (const item of ['moneda', 'salto', 'clavos', 'llanta', 'sierra', 'muro', 'bomba', 'robaObjetos', 'llaveN', 'tunelMeta', 'cartel'] as const) expect(items, item).toContain(item);
    expect(nivel.pistas.some((p) => p.tipo === 'rampa')).toBe(true);
    expect(new Set(nivel.pistas.map((p) => p.bloque)).size).toBeGreaterThan(3);
    expect(nivel.pistas.some((p) => p.itemSecreto)).toBe(true);
  });

  test('nada de párrafos: cada cartel se lee de un vistazo', () => {
    expect(carteles.length).toBeLessThan(20);
    for (const { texto: t } of carteles) {
      expect([...t!].length).toBeLessThanOrEqual(CARTEL_MAX - 10);
      expect(leerMs(t!)).toBeLessThan(5000);
      expect(t).not.toMatch(/\bbloques?\b/i);
    }
    // Las teclas que nombra existen, y dan a la casilla que dicen.
    const teclas = carteles.flatMap(({ texto: t }) => trozosDeCartel(t!).filter((x) => x.tecla).map((x) => x.texto));
    expect(new Set(teclas)).toEqual(new Set(['←', '↑', '↓', '→', 'Espacio', 'Q', '3', '5']));
    expect([SELECTOR[2], SELECTOR[4]]).toEqual(['sierra', 'llaveN']);
  });

  test('las primeras púas no se pueden esquivar, porque antes no hay ningún salto; las segundas, sí', () => {
    const ruta = analizar(nivel).ruta!.map(({ x, y }) => nivel.pistas[en(x, y)!]!.item);
    const puas = ruta.flatMap((item, i) => (item === 'clavos' ? [i] : []));
    expect(puas).toHaveLength(2);
    expect(ruta.slice(0, puas[0])).not.toContain('salto');
    expect(ruta.slice(puas[0], puas[1])).toContain('salto');
  });

  test('se lee como habla una persona: sin dos puntos', () => {
    for (const { texto: t } of carteles) expect(t).not.toContain(':');
  });

  test('equivocarse no castiga: chocando con todo lo que hay, se sigue vivo', () => {
    const danio = nivel.pistas.reduce((n, { item }) => n + (item && ITEMS[item].efecto.tipo === 'danio' ? ITEMS[item].efecto.unidades : 0), 0);
    expect(danio).toBeLessThan(jugadorInicial().energia);
    expect(nivel.pistas.some((p) => ['abismo', 'agua'].includes(p.tipo) || p.item === 'jefe1')).toBe(false);
  });
});

describe('un piloto lo completa', () => {
  test('por la ruta más corta, llevándose por delante lo que haya', () => {
    const c = new Conductor(nivel);
    const pasos = seguirRuta(c, analizar(nivel).ruta!);
    expect(c.estado.fin).toBe('nivelCompleto');
    expect(pasos / PASOS_POR_SEGUNDO).toBeLessThan(60);
  });

  test('como se enseña: cae en las primeras púas, salta las segundas, corta el muro, rodea la bomba, vuela al diamante, visita al ladrón y abre EUREKA, en unos dos minutos aunque se pare a leer cada cartel', () => {
    const c = new Conductor(nivel);
    let leyendo = 0;
    let anterior = -1;
    const ir = (lados: string, x: number, y: number): void => {
      c.hasta(lados, () => {
        const { actual } = c.estado;
        // Quien lee se para en cada cartel lo que tarda en leerlo.
        if (actual !== anterior && nivel.pistas[actual]!.texto) leyendo += leerMs(nivel.pistas[actual]!.texto!);
        anterior = actual;
        return c.casilla[0] === x && c.casilla[1] === y;
      });
    };
    const centrar = (x: number, y: number, lado: string): void => void c.hasta(lado, () => (lado === 'E' ? c.local(x, y).x >= 36 : lado === 'O' ? c.local(x, y).x <= 44 : lado === 'S' ? c.local(x, y).y >= 36 : c.local(x, y).y <= 44));
    const girar = (lado: string, x: number, y: number, llega: string): void => {
      ir(lado, x, y);
      centrar(x, y, llega);
    };
    girar('E', 4, 1, 'E');
    girar('S', 4, 5, 'S');
    ir('E', 14, 5);
    expect(c.estado.jugador.bolsa).toMatchObject({ salto: 0, llanta: 4 });
    girar('E', 18, 5, 'E');
    expect(c.estado.jugador.bolsa.llanta).toBe(3); // no hay cómo esquivarlas
    ir('S', 18, 8);
    c.hasta('S', () => c.local(18, 8).y >= 5);
    c.usarItem('salto', 'S');
    c.aterrizar();
    expect(c.estado.jugador.bolsa.llanta).toBe(3);
    girar('S', 18, 12, 'S');
    expect(c.estado.jugador.bolsa.llanta).toBe(4); // una, y la otra se queda
    ir('O', 14, 12);
    c.usarItem('sierra', 'O');
    girar('O', 9, 12, 'O');
    expect(c.estado.itemsGastados[en(13, 12)!]).toBe('destruido');
    girar('S', 9, 13, 'S');
    girar('O', 7, 13, 'O');
    girar('N', 7, 12, 'N');
    girar('O', 2, 12, 'O');
    girar('N', 2, 7, 'N');
    ir('E', 5, 7);
    centrar(5, 7, 'E');
    c.usarItem('salto', 'E');
    c.aterrizar();
    expect(c.casilla).toEqual([7, 7]);
    expect(c.estado.jugador.energia).toBe(3);
    c.hasta('E', () => c.estado.hallados.diamante === 1);
    centrar(7, 7, 'E');
    girar('S', 7, 8, 'S');
    ir('E', 12, 8);
    girar('O', 11, 8, 'O');
    girar('S', 11, 10, 'S');
    const { dinero } = c.estado.jugador;
    c.hasta('E', () => c.eventos.some((e) => e.tipo === 'robado'));
    expect(dinero).toBeGreaterThan(100_000);
    expect(c.estado.jugador.dinero).toBe(0);
    c.hasta('E', () => c.estado.itemsSecretos.length === 1);
    expect(c.estado.jugador.dinero).toBe(100_000); // perdón por las molestias
    girar('O', 11, 10, 'O');
    girar('N', 11, 7, 'N');
    c.hasta('E', () => c.estado.jugador.bolsa.llaveN === 1);
    girar('O', 11, 7, 'O');
    girar('S', 11, 8, 'S');
    ir('E', 13, 8);
    centrar(13, 8, 'E');
    c.usarItem('llaveN', 'E');
    c.hasta('E', () => c.estado.fin !== null);

    expect(c.estado.fin).toBe('nivelCompleto');
    expect(c.estado.jugador).toMatchObject({ vidas: 3, energia: 3 });
    expect(c.estado.paso / PASOS_POR_SEGUNDO + leyendo / 1000).toBeLessThan(130);
  });
});

describe('hacerlo mal', () => {
  const ruta = analizar(nivel).ruta!;
  /** Conduce sin ton ni son: vuelve atrás, gasta lo que no toca, choca con todo. */
  const torpe = (serie: { azar: number }, pasos: number): Conductor => {
    const entero = (n: number): number => Math.floor(siguienteAzar(serie) * n);
    // Se tuerce en cualquier punto del camino: si no, casi nadie saldría de la primera zona.
    const c = new Conductor(nivel);
    seguirRuta(c, ruta.slice(0, 1 + entero(ruta.length - 3)), false);
    let lados = 'E';
    for (let n = 0, quedan = 0; n < pasos && !c.estado.fin; n++) {
      if (quedan-- <= 0) [lados, quedan] = [LADOS[entero(4)]! + (entero(3) ? '' : LADOS[entero(4)]!), 10 + entero(90)];
      c.paso({ ...hacia(lados), usarItem: entero(25) === 0, siguienteItem: entero(30) === 0, elegir: entero(40) ? null : SELECTOR[entero(5)]! });
      if (c.estado.reapareceEn !== null) throw new Error(`Muere en ${c.casilla}`); // no hay forma. Son casi un millón de pasos: `expect` tardaría de más
    }
    return c;
  };
  /** Lo que queda por hacer desde donde está, sabiendo lo que ya ha gastado y qué puerta tiene detrás. */
  const quedaRuta = (e: EstadoSim): boolean => {
    const cierra = e.puerta;
    const pistas = nivel.pistas.map((p, i) => ({
      ...p,
      item: (e.itemsGastados[i] && p.item !== 'tunelMeta') || (p.item === 'llaveN' && e.jugador.bolsa.llaveN > 0) ? undefined : p.item,
      brazos: cierra?.pista === i ? p.brazos.filter((l) => l !== cierra.lado) : p.brazos,
    }));
    const abierto = e.tunelesAbiertos.length > 0 || e.jugador.bolsa.llaveN > 0;
    // Con la llave encima o el túnel abierto, basta con llegar a su boca.
    const con = abierto ? pistas.map((p) => (p.item === 'tunelMeta' ? { ...p, item: 'pasarNivel' as const } : p.item === 'pasarNivel' ? { ...p, item: undefined } : p)) : pistas;
    const { x, y } = nivel.pistas[e.actual]!;
    return analizar({ ...nivel, inicio: { x, y }, pistas: con }).ruta !== undefined;
  };

  test('300 conductores torpes: pase lo que pase, siempre queda un camino hasta EUREKA', () => {
    const serie = { azar: 4 };
    const zonas = new Set<string>();
    let gastoSaltos = 0;
    let robados = 0;
    for (let i = 0; i < 300; i++) {
      const c = torpe(serie, 600 + (i % 6) * 900);
      zonas.add(c.estado.bloqueActivo);
      if (c.estado.fin) continue;
      if (c.estado.hallados.salto && !c.estado.jugador.bolsa.salto) gastoSaltos++;
      if (c.eventos.some((e) => e.tipo === 'robado')) robados++;
      if (!quedaRuta(c.mundo.estado)) throw new Error(`Atascado en ${c.casilla} (conductor ${i})`);
    }
    expect(zonas.size).toBe(5);
    expect(gastoSaltos).toBeGreaterThan(10);
    expect(robados).toBeGreaterThan(10);
  });

  test('sin saltar nunca, sin coger la sierra y cayendo en la trampa, también se llega', () => {
    const c = new Conductor(nivel);
    const boca = ruta.findIndex((p) => p.x === 11 && p.y === 8);
    // Va hasta el cruce, baja a por las monedas, y luego sigue como si nada.
    const abajo = [[11, 8], [11, 9], [11, 10], [12, 10], [13, 10], [14, 10], [15, 10]].map(([x, y]) => ({ x: x!, y: y! }));
    seguirRuta(c, [...ruta.slice(0, boca), ...abajo, ...[...abajo].reverse().slice(1), ...ruta.slice(boca + 1)]);
    expect(c.eventos.filter((e) => e.tipo === 'robado')).toHaveLength(1);
    expect(c.estado.fin).toBe('nivelCompleto');
  });
});
