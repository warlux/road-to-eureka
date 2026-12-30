// Secretos (plan, 5.11) y muerte que se puede saltar (5.9).
import { describe, expect, test } from 'vitest';
import { analizar, type PasoRuta } from '../src/nucleo/analisis.ts';
import { MUERTE_MS, MUERTE_SALTABLE_MS, pasos } from '../src/nucleo/constantes.ts';
import type { Casilla, PistaNivel } from '../src/nucleo/nivel.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { recuentoSecretos } from '../src/nucleo/sim/secretos.ts';
import { radioIris } from '../src/juego/CapaMuerte.ts';
import { Conductor, seguirRuta } from './conductor.ts';
import { nivel, original, pista } from './niveles.ts';

const conductor = (pistas: PistaNivel[], bolsa = {}): Conductor => new Conductor(nivel(pistas), jugadorInicial(bolsa));
const hallazgos = (c: Conductor) => c.eventos.filter((e) => e.tipo === 'secretoEncontrado');
const [secreto, itemSecreto] = [true, true] as const;

describe('cuándo se encuentra', () => {
  test('sin item, al entrar en la pista, y una sola vez', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { secreto })]).hastaPista('E', 1, 0);
    expect(hallazgos(c)).toEqual([{ tipo: 'secretoEncontrado', de: 'pista', pista: 1, x: 1, y: 0 }]);
    c.hastaPista('O', 0, 0).hastaPista('E', 1, 0);

    expect(hallazgos(c)).toHaveLength(1);
    expect(c.estado.secretos).toEqual([1]);
  });

  test('con un item que se gana, al recogerlo y después de él', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { itemSecreto, item: 'moneda' })]).hastaPista('E', 1, 0);
    expect(c.estado.itemsSecretos).toEqual([]);
    c.hasta('E', () => c.estado.itemsSecretos.length > 0);

    expect(c.tipos()).toEqual(['itemRecogido', 'secretoEncontrado']);
  });

  test('la pista y su objeto son dos: uno al entrar y otro al recoger, y el recuento dice 2 de 2', () => {
    const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO', { secreto, itemSecreto, item: 'moneda' })];
    const c = conductor(pistas).hastaPista('E', 1, 0);
    expect(recuentoSecretos(pistas, c.estado)).toEqual({ encontrados: 1, total: 2 });
    c.hasta('E', () => c.estado.itemsSecretos.length > 0);

    expect(hallazgos(c).map((e) => e.tipo === 'secretoEncontrado' && e.de)).toEqual(['pista', 'item']);
    expect(c.tipos()).toEqual(['secretoEncontrado', 'itemRecogido', 'secretoEncontrado']);
    expect(recuentoSecretos(pistas, c.estado)).toEqual({ encontrados: 2, total: 2 });
  });

  test('si solo es secreta la pista, coger su objeto no cuenta', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { secreto, item: 'moneda' })]).hasta('E', (d) => d.estado.jugador.dinero > 0);
    expect([c.estado.secretos, c.estado.itemsSecretos]).toEqual([[1], []]);
  });

  test('un obstáculo no se gana: basta con entrar, y romperlo con la sierra no lo pierde', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { secreto, item: 'muro' })]).hastaPista('E', 1, 0);

    expect(c.tipos()).toEqual(['secretoEncontrado']);
  });

  test('saltar por encima del item no lo encuentra', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { itemSecreto, item: 'moneda' }), pista(2, 0, 'O')], { salto: 1 });
    c.hasta('E', () => c.local(1, 0).x >= 5);
    c.usar('E');
    c.aterrizar();

    expect(c.local(1, 0).x).toBeGreaterThanOrEqual(70);
    expect(c.estado.itemsSecretos).toEqual([]);
  });

  test('aterrizando en la pista, y no al pasar volando sobre otra', () => {
    const rampa = pista(1, 0, 'EO', { tipo: 'rampa', rampa: 'E' });
    const c = conductor([pista(0, 0, 'E'), rampa, pista(2, 0, 'EO', { secreto }), pista(3, 0, 'O', { secreto })], { salto: 1 });
    c.hasta('E', () => c.local(1, 0).x > 35);
    c.usar('E');
    c.aterrizar();

    expect(c.casilla).toEqual([3, 0]);
    expect(c.estado.secretos).toEqual([3]);
  });

  test('ni un ladrón ni la muerte lo quitan', () => {
    const c = conductor([
      pista(0, 0, 'E'),
      pista(1, 0, 'EO', { itemSecreto, item: 'llaveFantasma' }),
      pista(2, 0, 'EO', { item: 'robaObjetos' }),
      pista(3, 0, 'NSEO', { tipo: 'abismo' }),
    ]);
    c.hasta('E', () => muerto(c.estado)).hasta('', () => !muerto(c.estado));

    expect(c.estado.jugador.bolsa.llaveFantasma).toBe(0);
    expect(c.estado.itemsSecretos).toEqual([1]);
  });
});

describe('recuento al completar n1', () => {
  const n1 = original('n1');
  const tramo = (de: Casilla, a: Casilla | null): readonly PasoRuta[] => {
    const pistas = !a ? n1.pistas : n1.pistas.map(({ item, ...p }): PistaNivel => (p.x === a.x && p.y === a.y ? { ...p, item: 'pasarNivel' } : { ...p, ...(item && item !== 'pasarNivel' && { item }) }));
    return analizar({ ...n1, inicio: de, pistas }).ruta!;
  };
  /** Ruta que pasa por cada casilla y acaba en la meta. */
  const pasandoPor = (...casillas: Casilla[]): PasoRuta[] => {
    const puntos = [n1.inicio!, ...casillas, null];
    return puntos.slice(1).flatMap((a, i) => tramo(puntos[i]!, a).slice(i ? 1 : 0));
  };
  const LLAVE = { x: 9, y: 24 };
  const ATERRIZAJE = { x: 6, y: 17 };

  test.each([
    ['ninguno', analizar({ ...n1, pistas: n1.pistas.filter((p) => p.tipo !== 'rampa') }).ruta!, 0],
    ['solo el aterrizaje', pasandoPor(ATERRIZAJE), 1],
    ['solo la llave fantasma', pasandoPor(LLAVE, { x: 6, y: 22 }), 1],
    ['los dos', pasandoPor(LLAVE, ATERRIZAJE), 2],
  ] as const)('%s', (_, ruta, encontrados) => {
    const c = new Conductor(n1, jugadorInicial({ salto: 3 }));
    seguirRuta(c, ruta);

    expect(c.estado.fin).toBe('nivelCompleto');
    expect(recuentoSecretos(n1.pistas, c.estado)).toEqual({ encontrados, total: 2 });
  });

  test('n0 no tiene ninguno', () => {
    const n0 = original('n0');

    expect(recuentoSecretos(n0.pistas, new Conductor(n0).estado).total).toBe(0);
  });
});

describe('saltar la muerte', () => {
  const morir = (vidas = 3): Conductor =>
    new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'NSEO', { tipo: 'abismo' })]), { ...jugadorInicial({ salto: 1 }), vidas }).hasta('E', (c) => muerto(c.estado));

  test('sin tocar nada dura MUERTE_MS', () => {
    const c = morir();
    for (let n = 1; n < pasos(MUERTE_MS); n++) expect(c.paso()).toEqual([]);

    expect(c.paso()).toEqual([{ tipo: 'reaparicion' }]);
  });

  test('antes de un segundo no se puede; justo después, sí, y no gasta el item', () => {
    const c = morir();
    for (let n = 1; n < pasos(MUERTE_SALTABLE_MS); n++) expect(c.usar()).toEqual([]);
    expect(c.usar()).toEqual([{ tipo: 'reaparicion' }]);

    expect(c.estado.jugador).toMatchObject({ vidas: 2, energia: 3, bolsa: { salto: 1 } });
  });

  test('las demás teclas no la saltan', () => {
    const c = morir().mover('E', pasos(MUERTE_SALTABLE_MS) + 10);
    c.paso({ siguienteItem: true });

    expect(muerto(c.estado)).toBe(true);
  });

  test('sin vidas, saltarla lleva a GAME OVER', () => {
    const c = morir(0).mover('', pasos(MUERTE_SALTABLE_MS));

    expect(c.usar()).toEqual([{ tipo: 'gameOver' }]);
  });
});

test('el círculo de la muerte empieza abierto, se cierra sin volver atrás y acaba cerrado justo al reaparecer', () => {
  let anterior = radioIris(0);
  expect(anterior).toBeGreaterThan(Math.hypot(5.5, 5) / 2);
  for (let t = 10; t <= MUERTE_MS; t += 10) {
    expect(radioIris(t)).toBeLessThanOrEqual(anterior + 1e-9);
    anterior = radioIris(t);
  }
  expect(anterior).toBeCloseTo(0);
});
