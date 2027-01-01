// Coraza, resistencias y tipos de daño (plan de la etapa 2, 3.1).
import { describe, expect, test } from 'vitest';
import { textoDe } from '../src/juego/mensajes.ts';
import { resumenHud } from '../src/juego/resumenHud.ts';
import { cocheDePrueba } from '../src/juego/cochePrueba.ts';
import { ITEMS, type ItemId } from '../src/nucleo/items.ts';
import { invencible, muerto, recibirDanio, TIPO_DE_DANIO } from '../src/nucleo/sim/danio.ts';
import { aturdido } from '../src/nucleo/sim/choque.ts';
import { jugadorInicial, type Jugador, type Origen } from '../src/nucleo/sim/estado.ts';
import { RESISTENCIAS, VEHICULO_V1, type Resistencia } from '../src/nucleo/vehiculos.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

const coche = (corazaMax: number, resistencias: readonly Resistencia[] = [], bolsa: Partial<Jugador['bolsa']> = {}): Jugador =>
  jugadorInicial(bolsa, { ...VEHICULO_V1, corazaMax, resistencias });
/** Una recta con `items` en las pistas de en medio. */
const recta = (jugador: Jugador, ...items: ItemId[]): Conductor =>
  new Conductor(nivel([pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })), pista(items.length + 1, 0, 'O')]), jugador);
/** Golpe directo, sin nada en la pista. */
const golpear = (jugador: Jugador, unidades: number, origen: Origen) => {
  const c = recta(jugador, 'moneda');
  const siente = recibirDanio(c.mundo, unidades, origen);
  return { c, siente, eventos: c.mundo.eventos, jugador: c.estado.jugador };
};

describe('orden del daño', () => {
  test('la coraza se gasta antes que la energía', () => {
    expect(golpear(coche(2), 1, 'bomba').jugador).toMatchObject({ coraza: 1, energia: 3 });
  });

  test('lo que la coraza no cubre va a la energía', () => {
    const { jugador, eventos } = golpear(coche(1), 2, 'muroGrande');
    expect(jugador).toMatchObject({ coraza: 0, energia: 2 });
    expect(eventos).toEqual([{ tipo: 'golpe', origen: 'muroGrande', unidades: 2, coraza: 1 }]);
  });

  test('sin coraza, el golpe es el de siempre, también en su evento', () => {
    const { jugador, eventos } = golpear(jugadorInicial(), 2, 'muroGrande');
    expect(jugador).toMatchObject({ coraza: 0, energia: 1 });
    expect(eventos).toEqual([{ tipo: 'golpe', origen: 'muroGrande', unidades: 2 }]);
  });

  test('la resistencia resta uno antes que la coraza, y solo a los de su tipo', () => {
    expect(golpear(coche(3, ['fuego']), 2, 'bolaFuego').jugador).toMatchObject({ coraza: 2, energia: 3 });
    expect(golpear(coche(3, ['fuego']), 2, 'mortero').jugador).toMatchObject({ coraza: 1, energia: 3 });
  });

  test('un golpe resistido entero no quita, ni sacude, ni da invencibilidad', () => {
    const { c, siente, jugador, eventos } = golpear(coche(1, ['fuego']), 1, 'bolaFuego');
    expect(jugador).toMatchObject({ coraza: 1, energia: 3 });
    expect(eventos).toEqual([{ tipo: 'resistido', origen: 'bolaFuego' }]);
    expect([siente, invencible(c.estado), aturdido(c.estado)]).toEqual([false, false, false]);
  });

  test('«Daño evitado» sale solo si la resistencia deja el golpe en nada', () => {
    const dice = (jugador: Jugador, unidades: number) => golpear(jugador, unidades, 'bolaFuego').eventos.map((e) => textoDe(e)?.lineas.join() ?? null);
    expect(dice(coche(1, ['fuego']), 1)).toEqual(['Daño evitado']);
    expect(dice(coche(1, ['fuego']), 2)).toEqual([null]);
    expect(dice(coche(1), 1)).toEqual([null]);
  });

  test('el escudo encendido va primero, y no resiste: se gasta con cualquier golpe', () => {
    const c = recta(coche(2, ['fuego'], { escudo: 1 }), 'moneda');
    c.usarItem('escudo');
    recibirDanio(c.mundo, 1, 'bolaFuego');
    expect(c.estado.jugador).toMatchObject({ coraza: 2, energia: 3, bolsa: { escudo: 0 } });
    expect(c.estado.escudoActivo).toBe(false);
  });

  test('con coraza un golpe sacude igual: solo cambia quién lo paga', () => {
    const [sin, con] = [jugadorInicial(), coche(3)].map((j) => recta(j, 'muro').hasta('E', (c) => c.tipos().includes('golpe')));
    expect(aturdido(con!.estado)).toBe(true);
    expect(con!.estado.carro).toEqual(sin!.estado.carro);
    expect([sin!, con!].map((c) => [c.estado.jugador.energia, c.estado.jugador.coraza])).toEqual([[2, 0], [3, 2]]);
  });
});

describe('perder una vida', () => {
  test('la energía vuelve entera y la coraza, no', () => {
    const c = recta(coche(1), 'muroGrande', 'muroGrande', 'moneda').hasta('E', (c) => muerto(c.estado));
    c.hasta('', () => !muerto(c.estado));
    expect(c.estado.jugador).toMatchObject({ vidas: 2, energia: 3, coraza: 0 });
  });

  test('del abismo no protege nada', () => {
    const c = new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'NSEO', { tipo: 'abismo' })]), coche(6, RESISTENCIAS)).hasta('E', (c) => muerto(c.estado));
    expect(c.estado.jugador).toMatchObject({ energia: 3, coraza: 6 });
  });
});

describe('tipos de daño', () => {
  test('todo lo que quita energía tiene el suyo', () => {
    const items = (Object.keys(ITEMS) as ItemId[]).filter((i) => ITEMS[i].efecto.tipo === 'danio');
    for (const origen of [...items, 'tnt', 'mortero', 'bolaFuego', 'laser', 'jefe'] as Origen[]) expect(TIPO_DE_DANIO[origen], origen).toBeDefined();
  });

  test('cada resistencia frena los suyos, y al láser no lo frena ninguna', () => {
    for (const [origen, tipo] of Object.entries(TIPO_DE_DANIO) as [Origen, string][]) {
      for (const r of RESISTENCIAS) expect(golpear(coche(0, [r]), 1, origen).jugador.energia, `${origen} con ${r}`).toBe(r === tipo ? 3 : 2);
      expect(golpear(coche(0, RESISTENCIAS), 1, origen).jugador.energia, origen).toBe(origen === 'laser' ? 2 : 3);
    }
  });
});

test('el marcador dice cuánta coraza queda y cuánta cabe', () => {
  expect(resumenHud(golpear(coche(3), 1, 'muro').c.estado)).toMatchObject({ coraza: 2, corazaMax: 3, energia: 3 });
  expect(resumenHud(recta(jugadorInicial(), 'moneda').estado)).toMatchObject({ coraza: 0, corazaMax: 0 });
});

describe('coche de prueba, desde la dirección', () => {
  test('sin pedirlo no hay ninguno, tampoco con valores que no valen', () => {
    for (const d of ['', '?dev', '?dev&coraza=0', '?dev&coraza=-2', '?dev&coraza=mucha', '?dev&resiste=laser', '?dev&resiste=']) expect(cocheDePrueba(d), d).toBeNull();
  });

  test('con coraza y resistencias, sin pasar del tope', () => {
    expect(cocheDePrueba('?dev&coraza=3&resiste=fuego,hielo')!(jugadorInicial({ salto: 2 }))).toEqual({
      ...jugadorInicial({ salto: 2 }), coraza: 3, vehiculo: { ...VEHICULO_V1, corazaMax: 3, resistencias: ['fuego', 'hielo'] },
    });
    expect(cocheDePrueba('?coraza=99')!(jugadorInicial()).coraza).toBe(6);
  });
});
