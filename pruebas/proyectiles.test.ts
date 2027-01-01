// Proyectiles (plan, T5.1, 6.1 y 6.3). Los del jefe se lanzan aquí a mano; quién y cuándo los lanza está en jefe.test.ts.
import { describe, expect, test } from 'vitest';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import type { Lado } from '../src/nucleo/pistas.ts';
import { aturdido } from '../src/nucleo/sim/choque.ts';
import { invencible, muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial, type Carga, type Disparo, type Jugador } from '../src/nucleo/sim/estado.ts';
import { centroDe, daniarJugador, dispararBolaFuego, dispararLaser, dispararMortero } from '../src/nucleo/sim/proyectiles.ts';
import { Conductor, hacia } from './conductor.ts';
import { nivel, original, pista, sinJefes } from './niveles.ts';

const V = 282 / 60;
const RECTA = [pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'EO'), pista(3, 0, 'O')];
const conductor = (bolsa: Partial<Jugador['bolsa']> = {}, pistas: PistaNivel[] = RECTA): Conductor => new Conductor(nivel(pistas), jugadorInicial(bolsa));
const golpes = (c: Conductor) => c.eventos.filter((e) => e.tipo === 'golpe');
const cargas = (c: Conductor) => c.estado.proyectiles as readonly Carga[];
const disparos = (c: Conductor) => c.estado.proyectiles as readonly Disparo[];

describe('TNT', () => {
  test('gasta una y la deja centrada en el carro', () => {
    const c = conductor({ tnt: 2 });
    const { x, y } = centroDe(c.estado.carro);
    c.usarItem('tnt');

    expect(c.estado.jugador.bolsa.tnt).toBe(1);
    expect(c.estado.proyectiles).toHaveLength(1);
    expect(cargas(c)[0]).toMatchObject({ tipo: 'tnt', x, y, radio: 22 });
    expect(c.tipos()).toEqual(['itemUsado']);
  });

  test('estalla a los 180 pasos justos, dura 90 y desaparece', () => {
    const c = conductor({ tnt: 1 });
    c.usarItem('tnt');
    const { paso } = c.estado;
    c.hasta('', () => c.tipos().includes('explosion'));
    expect(c.estado.paso - paso).toBe(180);
    expect(c.estado.jugador.energia).toBe(2); // daña en ese mismo paso
    c.hasta('', () => c.estado.proyectiles.length === 0);

    expect(c.estado.paso - paso).toBe(270);
    expect(golpes(c)).toEqual([{ tipo: 'golpe', origen: 'tnt', unidades: 1 }]);
  });

  test('sin tocarla no daña, y entrar tarde en la explosión sí', () => {
    const c = conductor({ tnt: 1 });
    c.usarItem('tnt');
    c.hastaPista('E', 1, 0).hasta('', () => c.tipos().includes('explosion'));
    c.mover('', 40);
    expect(c.estado.jugador.energia).toBe(3);
    c.hastaPista('O', 0, 0).mover('O', 20);

    expect(golpes(c)).toHaveLength(1);
  });

  test('sin ninguna, avisa y no pone nada', () => {
    const c = conductor();
    c.usarItem('tnt');

    expect(c.tipos()).toEqual(['usoVacio']);
    expect(c.estado.proyectiles).toEqual([]);
  });
});

test('las explosiones dañan en su círculo: ni en las esquinas del cuadrado ni un px más allá', () => {
  /** Energía perdida con el carro en `(x, y)` y una explosión activa en el origen. */
  const danio = (x: number, y: number): number => {
    const c = conductor();
    Object.assign(c.estado.carro, { x, y });
    const { paso } = c.estado;
    const carga: Carga = { tipo: 'mortero', x: 0, y: 0, radio: 22, puestoEn: paso, explotaEn: paso, acabaEn: paso + 9, haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true };
    c.mundo.estado.proyectiles.push(carga);
    daniarJugador(c.mundo);
    return 3 - c.estado.jugador.energia;
  };
  expect([danio(21.9, -10), danio(22.1, -10), danio(-10, -41.9), danio(-10, -42.1)]).toEqual([1, 0, 1, 0]);
  expect([danio(15.5, 15.5), danio(15.7, 15.7)]).toEqual([1, 0]); // en diagonal, a 22 px, no a 31
});

describe('mortero', () => {
  test('cinco a ±100 px del carro; avisa 90 pasos y dura 42', () => {
    const c = conductor();
    const carro = centroDe(c.estado.carro);
    const { paso } = c.estado;
    dispararMortero(c.mundo, 5);
    expect(c.eventos).toEqual([{ tipo: 'morteroAviso', ...carro }]);
    expect(c.estado.proyectiles).toHaveLength(5);
    for (const p of cargas(c)) {
      expect(p).toMatchObject({ tipo: 'mortero', radio: 22, explotaEn: paso + 90, acabaEn: paso + 132 });
      expect(Math.abs(p.x - carro.x)).toBeLessThanOrEqual(100);
      expect(Math.abs(p.y - carro.y)).toBeLessThanOrEqual(100);
    }
    c.mover('', 89);
    expect(c.tipos()).not.toContain('explosion');
    c.paso();
    expect(c.tipos().filter((t) => t === 'explosion')).toHaveLength(5);
    c.mover('', 41);
    expect(c.estado.proyectiles).toHaveLength(5);
    c.paso();

    expect(c.estado.proyectiles).toEqual([]);
  });

  test('caen por todo el cuadrado, no en un rincón', () => {
    const c = conductor();
    const carro = centroDe(c.estado.carro);
    for (let i = 0; i < 200; i++) dispararMortero(c.mundo, 5);
    const cuadrantes = [0, 0, 0, 0];
    for (const p of cargas(c)) cuadrantes[(p.x > carro.x ? 1 : 0) + (p.y > carro.y ? 2 : 0)]!++;

    for (const n of cuadrantes) expect(n).toBeGreaterThan(200);
  });
});

describe('láser y bola de fuego', () => {
  test('C6: tienen su caja desde el paso en que nacen', () => {
    const c = conductor();
    dispararLaser(c.mundo, { x: 1000, y: 1000 }, 'E');
    dispararLaser(c.mundo, { x: 1000, y: 1000 }, 'N');
    dispararBolaFuego(c.mundo, { x: 1000, y: 1000 }, 'N');

    expect(disparos(c).map(({ w, h }) => [w, h])).toEqual([[70, 12], [12, 70], [30, 30]]);
    // Uno que nace encima del carro daña en ese mismo paso.
    const { x, y } = centroDe(c.estado.carro);
    dispararLaser(c.mundo, { x: x - 45, y }, 'E');
    c.paso();
    expect(golpes(c)).toEqual([{ tipo: 'golpe', origen: 'laser', unidades: 1 }]);
  });

  test.each([['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['O', -1, 0]] as [Lado, number, number][])('el láser va recto hacia %s a 282 px/s', (lado, dx, dy) => {
    const c = conductor();
    dispararLaser(c.mundo, { x: 1000, y: 1000 }, lado);
    c.mover('', 60);

    expect(centroDe(disparos(c)[0]!).x).toBeCloseTo(1000 + dx * (45 + 282));
    expect(centroDe(disparos(c)[0]!).y).toBeCloseTo(1000 + dy * (45 + 282));
  });

  test('la bola va hacia donde estaba el carro, a 282 px/s en el eje mayor, y no lo persigue', () => {
    const c = conductor();
    const carro = centroDe(c.estado.carro);
    dispararBolaFuego(c.mundo, { x: carro.x + 400, y: carro.y + 200 }, 'N');
    expect(disparos(c)[0]!.vx).toBeCloseTo(-V);
    expect(disparos(c)[0]!.vy).toBeCloseTo(-V / 2);
    c.mover('E', 40);

    expect(disparos(c)[0]!.vy).toBeCloseTo(-V / 2);
  });

  test('disparada justo encima del carro sale hacia el lado del jefe', () => {
    const c = conductor();
    dispararBolaFuego(c.mundo, centroDe(c.estado.carro), 'S');

    expect(disparos(c)[0]).toMatchObject({ vx: 0, vy: V });
  });

  test('ignoran los muros y desaparecen al salir del nivel', () => {
    const c = conductor();
    dispararLaser(c.mundo, { x: 350, y: 1950 }, 'N'); // sube por donde no hay pistas
    c.mover('', Math.floor((1950 - 45 + 35) / V));
    expect(c.estado.proyectiles).toHaveLength(1);
    c.mover('', 2);

    expect(c.estado.proyectiles).toEqual([]);
  });
});

describe('daño al jugador (6.3)', () => {
  const lanzar = (c: Conductor): void => dispararLaser(c.mundo, { x: centroDe(c.estado.carro).x - 90, y: 50 }, 'E');

  test('cada proyectil daña una sola vez aunque siga encima, y detiene 6 pasos sin rebote', () => {
    const c = conductor();
    lanzar(c);
    let encima = 0;
    let parado = 0;
    for (let n = 0; n < 60; n++) {
      c.paso(hacia('E'));
      if (aturdido(c.estado)) parado++;
      if (disparos(c).some((p) => p.x < c.estado.carro.x + 20 && p.x + p.w > c.estado.carro.x)) encima++;
    }

    expect(encima).toBeGreaterThan(20);
    expect(golpes(c)).toHaveLength(1);
    expect(parado).toBe(7); // el paso del golpe y seis más
    expect(c.estado.carro.x).toBeCloseTo(40 + (54 * 188) / 60);
  });

  test('la invencibilidad tras un golpe de jefe dura 66 pasos, y es solo contra ellos', () => {
    for (const escudo of [0, 1]) {
      const c = conductor({ escudo });
      if (escudo) c.usarItem('escudo');
      const { x, y } = centroDe(c.estado.carro);
      const pegar = () => dispararLaser(c.mundo, { x: x - 45, y }, 'E');
      pegar();
      c.paso();
      const { paso } = c.estado;
      const golpeado = () => c.eventos.filter((e) => e.tipo === 'golpe' || e.tipo === 'escudoGastado').length;
      expect(golpeado()).toBe(1);
      expect(invencible(c.estado)).toBe(true);
      expect(aturdido(c.estado)).toBe(!escudo);
      while (golpeado() === 1) {
        pegar();
        c.paso();
      }
      expect(c.estado.paso - paso).toBe(67);
      // Recién golpeado otra vez, la TNT propia sí daña, y no protege de la siguiente.
      c.mundo.estado.jugador.energia = 9;
      for (let i = 0; i < 2; i++) {
        c.mundo.estado.proyectiles.push({ tipo: 'tnt', x, y, radio: 22, puestoEn: 0, explotaEn: c.estado.paso, acabaEn: c.estado.paso + 9, haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true });
        c.paso();
      }
      expect(c.estado.jugador.energia).toBe(7);
    }
  });

  test('invencible, los obstáculos y los abismos siguen haciendo lo suyo', () => {
    const c = conductor({}, [pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'muro' }), pista(2, 0, 'NSEO', { tipo: 'abismo' })]);
    c.mundo.estado.invencibleHasta = 1e9;
    c.hasta('E', () => c.estado.jugador.energia === 2);
    c.hasta('E', () => muerto(c.estado));

    expect(c.tipos()).toContain('muerte');
  });

  test('un disparo que lo atraviesa invencible no se gasta: el fuego que sigue ahí daña al acabarse', () => {
    const c = conductor();
    c.mundo.estado.invencibleHasta = c.estado.paso + 10;
    const { x, y } = centroDe(c.estado.carro);
    c.mundo.estado.proyectiles.push({ tipo: 'mortero', x, y, radio: 22, puestoEn: 0, explotaEn: 0, acabaEn: 100, haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true });
    c.mover('', 9);
    expect(golpes(c)).toHaveLength(0);
    c.paso();

    expect(golpes(c)).toHaveLength(1);
  });

  test('el escudo absorbe uno; el siguiente, pasada la invencibilidad, no', () => {
    const c = conductor({ escudo: 1 });
    c.usarItem('escudo');
    lanzar(c);
    c.mover('', 130);
    expect(c.estado.jugador).toMatchObject({ energia: 3, bolsa: { escudo: 0 } });
    expect(c.eventos).toContainEqual({ tipo: 'escudoGastado', origen: 'laser' });
    lanzar(c);
    c.mover('', 60);

    expect(c.estado.jugador.energia).toBe(2);
  });

  test('en vuelo no daña, el mundo sigue, y puede dar al aterrizar', () => {
    const c = conductor({ salto: 1, tnt: 1 }).hasta('E', (c) => c.local(1, 0).x > 40);
    c.usarItem('tnt');
    c.mover('', 170);
    dispararBolaFuego(c.mundo, { x: 1500, y: 1500 }, 'N');
    c.usarItem('salto', 'E');
    const [antes, bola] = [c.estado.paso, disparos(c)[1]!.x];
    c.hasta('', () => c.tipos().includes('explosion'));
    expect(c.estado.vuelo).not.toBeNull();
    expect(disparos(c)[1]!.x).toBeCloseTo(bola + disparos(c)[1]!.vx * (c.estado.paso - antes));
    expect(c.estado.jugador.energia).toBe(3);
    c.aterrizar();
    expect(c.estado.jugador.energia).toBe(3); // ha salido de la explosión
    c.mover('O', 30);

    expect(c.estado.jugador.energia).toBe(2);
  });

  test('muerto no recibe más, y al reaparecer no queda ninguno', () => {
    const c = new Conductor(nivel(RECTA), { ...jugadorInicial({ tnt: 4 }), energia: 1 });
    c.usarItem('tnt');
    c.usar();
    c.mover('', 100);
    c.usar(); // a esta le quedará mecha al reaparecer
    c.hasta('', () => muerto(c.estado));
    expect(golpes(c)).toHaveLength(1);
    c.mover('', 131);
    expect(c.estado.proyectiles.length).toBeGreaterThan(0);
    c.paso();

    expect(muerto(c.estado)).toBe(false);
    expect(c.estado.proyectiles).toEqual([]);
    expect(golpes(c)).toHaveLength(1);
  });
});

test('C4: tras 10 minutos de fuego constante en n0 no queda nada más allá de su tiempo', () => {
  const c = new Conductor(sinJefes(original('n0')), { ...jugadorInicial({ tnt: 200 }), vidas: 1000 });
  const serie = { azar: 5 };
  const nacidos = new Map<object, number>();
  let maximo = 0;
  for (let n = 0; n < 36_000; n++) {
    const suerte = siguienteAzar(serie);
    const desde = { x: 100 + 600 * siguienteAzar(serie), y: 200 + 700 * siguienteAzar(serie) };
    if (suerte < 1 / 150) dispararMortero(c.mundo, 5);
    else if (suerte < 2 / 150) dispararLaser(c.mundo, desde, 'E');
    else if (suerte < 3 / 150) dispararBolaFuego(c.mundo, desde, 'E');
    if (n % 200 === 0) c.usarItem('tnt');
    c.paso();
    const { paso, proyectiles } = c.estado;
    for (const p of proyectiles) {
      if (!nacidos.has(p)) nacidos.set(p, paso);
      const vida = p.tipo === 'tnt' ? 270 : p.tipo === 'mortero' ? 132 : Math.ceil(1100 / V);
      expect(paso - nacidos.get(p)!).toBeLessThanOrEqual(vida);
    }
    maximo = Math.max(maximo, proyectiles.length);
  }
  expect(nacidos.size).toBeGreaterThan(1500);
  expect(maximo).toBeLessThan(60);
  c.mover('', 360);

  expect(c.estado.proyectiles).toEqual([]);
});
