import { describe, expect, test } from 'vitest';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { actualizarPista, murosCerca } from '../src/nucleo/sim/laberinto.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';
import { aVelocidad, Conductor, murosMoviles } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

/** Avance por paso a la velocidad normal. */
const V = 188 / 60;

const conductor = (pistas: PistaNivel[], extra: Partial<Nivel> = {}): Conductor => new Conductor(nivel(pistas, extra));

/** Dos pistas en horizontal, de bloques distintos. */
const DOS = [pista(0, 0, 'E'), pista(1, 0, 'EO', { bloque: '2' }), pista(2, 0, 'EO', { bloque: '3' })];

/**
 * Anillo de 2×2 con un ramal al este de (1,0), a la que se entra por una flecha en O.
 * La fila de abajo es de otro bloque: cada vuelta cruza la flecha desde fuera.
 */
const ANILLO = [
  pista(0, 0, 'SE'),
  pista(1, 0, 'SEO', { bloque: '2', flechas: ['O'] }),
  pista(2, 0, 'O', { bloque: '2' }),
  pista(0, 1, 'NE', { bloque: '3' }),
  pista(1, 1, 'NO', { bloque: '3' }),
];

describe('estado inicial', () => {
  test('el carro empieza en (+40, +40) de la casilla de inicio, con su bloque descubierto y sin puerta', () => {
    const { estado } = conductor([pista(3, 2, 'E', { bloque: '7' })], { inicio: { x: 3, y: 2 } });

    expect(estado.carro).toMatchObject({ x: 340, y: 240, w: 20, h: 20 });
    expect(estado).toMatchObject({ actual: 0, bloqueActivo: '7', fase: 'activo', puerta: null, descubiertos: ['7'] });
  });

  test.each([
    ['sin inicio', { inicio: undefined }],
    ['con el inicio en una casilla vacía', { inicio: { x: 5, y: 5 } }],
  ])('un nivel %s no se puede jugar', (_, extra) => {
    expect(() => conductor(DOS, extra)).toThrow('no tiene una pista de inicio');
  });

  test('no modifica al jugador que recibe', () => {
    const jugador = jugadorInicial({ salto: 2 });
    const sim = new Simulacion(nivel(DOS), jugador, 1);

    expect(sim.estado.jugador).toEqual(jugador);
    expect(sim.estado.jugador).not.toBe(jugador);
    expect(sim.estado.jugador.bolsa).not.toBe(jugador.bolsa);
  });
});

describe('movimiento (5.7)', () => {
  const cruce = [pista(0, 0, 'NSEO')];

  test('avanza 188 px/s por eje, sin normalizar la diagonal', () => {
    const c = conductor(cruce).mover('SE', 1);

    expect(c.estado.carro.x).toBeCloseTo(40 + V);
    expect(c.estado.carro.y).toBeCloseTo(40 + V);
    expect(c.estado.carro.previa).toEqual({ x: 40, y: 40 });
  });

  test('la velocidad sale del vehículo', () => {
    const c = new Conductor(nivel(cruce), aVelocidad(60)).mover('E', 5);

    expect(c.estado.carro.x).toBeCloseTo(45);
  });

  test('la mira sigue a la última dirección y se conserva al soltar', () => {
    const c = conductor(cruce);

    expect(c.estado.carro.mira).toBe('N');
    c.paso({ mira: 'E' });
    c.paso();
    expect(c.estado.carro.mira).toBe('E');
  });

  test('C3: empujar contra la pared no frena el otro eje, avanza los 80 px completos', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO')]);
    c.mover('N', 10);
    const antes = c.estado.carro.x;
    const pasos = Math.ceil(80 / V);

    c.mover('NE', pasos);

    expect(c.estado.carro.x - antes).toBeCloseTo(pasos * V);
    expect(c.estado.carro.x - antes).toBeGreaterThanOrEqual(80);
    expect(c.estado.carro.y).toBe(30);
  });

  test('L8: un brazo que da a un hueco es una pared, sin excepciones', () => {
    for (const [lado, x, y] of [['N', 40, 0], ['S', 40, 80], ['E', 80, 40], ['O', 0, 40]] as const) {
      const c = conductor(cruce).mover(lado, 100);

      expect([c.estado.carro.x, c.estado.carro.y]).toEqual([x, y]);
      expect(c.eventos).toEqual([]);
    }
  });

  test('a cualquier velocidad, el carro no se salta un cruce si ya pulsa hacia él', () => {
    // Con avances de 25 px, solo unos pocos puntos de partida caerían en los 20 px que permiten girar.
    for (let inicio = 0; inicio < 25; inicio++) {
      const c = new Conductor(
        nivel([pista(0, 0, 'E'), pista(1, 0, 'NEO'), pista(2, 0, 'O')], { inicio: { x: 0, y: 0 } }),
        aVelocidad(60 * inicio),
      );
      c.mover('E', 1); // desplaza el punto de partida
      const { jugador } = c.estado;
      (jugador.vehiculo as { velocidad: number }).velocidad = 1500;

      c.mover('NE', 20);

      expect(c.local(1, 0).y, `partiendo de ${40 + inicio}`).toBe(0);
    }
  });
});

describe('entrada a pista y a bloque (5.3)', () => {
  test('la pista cambia con el carro entero dentro y a 3 px del borde', () => {
    const c = new Conductor(nivel(DOS), aVelocidad(60));

    c.hasta('E', () => c.estado.carro.x > 101.5);
    expect(c.casilla).toEqual([0, 0]);
    c.mover('E', 1);
    expect(c.estado.carro.x).toBeCloseTo(103);
    expect(c.casilla).toEqual([1, 0]);
  });

  test('por un brazo normal: se descubre al instante y la puerta se cierra detrás', () => {
    const c = conductor(DOS).hastaPista('E', 1, 0);

    expect(c.estado).toMatchObject({ bloqueActivo: '2', fase: 'activo', puerta: { pista: 1, lado: 'O' } });
    expect(c.estado.descubiertos).toEqual(['1', '2']);
    expect(c.eventos).toEqual([
      { tipo: 'puertaCerrada', pista: 1, lado: 'O' },
      { tipo: 'bloqueDescubierto', bloque: '2' },
    ]);
    c.mover('O', 50);
    expect(c.local(1, 0).x).toBe(2);
  });

  test('entrar por cada lado cierra la puerta de ese lado', () => {
    const cruz = [
      pista(1, 1, 'NSEO'),
      pista(1, 0, 'S', { bloque: '2' }),
      pista(1, 2, 'N', { bloque: '2' }),
      pista(2, 1, 'O', { bloque: '2' }),
      pista(0, 1, 'E', { bloque: '2' }),
    ];
    for (const [lado, x, y, puerta] of [['N', 1, 0, 'S'], ['S', 1, 2, 'N'], ['E', 2, 1, 'O'], ['O', 0, 1, 'E']] as const) {
      const c = conductor(cruz, { inicio: { x: 1, y: 1 } }).hastaPista(lado, x, y);

      expect(c.estado.puerta?.lado).toBe(puerta);
    }
  });

  test('solo hay una puerta: al cambiar de bloque se abre la anterior', () => {
    const c = conductor(DOS).hastaPista('E', 2, 0);

    expect(c.estado.puerta).toEqual({ pista: 2, lado: 'O' });
    expect(murosMoviles(c, 1)).toEqual([]);
  });

  test('pasar a otra pista del mismo bloque no toca la puerta', () => {
    const c = conductor([...DOS, pista(3, 0, 'O', { bloque: '3' })]).hastaPista('E', 3, 0);

    expect(c.estado.puerta).toEqual({ pista: 2, lado: 'O' });
  });

  test('volver a un bloque descubierto no repite el evento', () => {
    // Una vuelta completa por cuatro bloques.
    const c = conductor([
      pista(0, 0, 'SE'),
      pista(1, 0, 'SO', { bloque: '2' }),
      pista(1, 1, 'NO', { bloque: '3' }),
      pista(0, 1, 'NE', { bloque: '4' }),
    ]);
    c.hastaPista('E', 1, 0).hastaPista('SE', 1, 1).hastaPista('OS', 0, 1).hastaPista('NO', 0, 0);

    expect(c.estado).toMatchObject({ bloqueActivo: '1', descubiertos: ['1', '2', '3', '4'] });
    expect(c.tipos().filter((t) => t === 'bloqueDescubierto')).toHaveLength(3);
    expect(c.tipos().filter((t) => t === 'puertaCerrada')).toHaveLength(4);
  });
});

describe('flechas', () => {
  test('entrar por una flecha: el bloque se descubre al llegar al centro y entonces no queda puerta', () => {
    const c = conductor(ANILLO).hastaPista('E', 1, 0);

    expect(c.estado).toMatchObject({ bloqueActivo: '2', fase: 'entrando', puerta: { pista: 1, lado: 'O' } });
    expect(c.estado.descubiertos).toEqual(['1']);

    c.hasta('E', () => c.estado.fase === 'activo');
    expect(c.local(1, 0).x).toBeGreaterThanOrEqual(30);
    expect(c.local(1, 0).x).toBeLessThan(30 + V);
    expect(c.estado).toMatchObject({ puerta: null, descubiertos: ['1', '2'] });
  });

  test('mientras entra no puede volver: le cierra la puerta; y después, la flecha', () => {
    const c = conductor(ANILLO).hastaPista('E', 1, 0).mover('O', 20);
    expect(c.local(1, 0).x).toBe(2);
    expect(c.estado.fase).toBe('entrando');

    c.hasta('E', () => c.estado.fase === 'activo').mover('O', 20);
    expect(c.local(1, 0).x).toBe(30);
  });

  test('cortar la esquina en diagonal también descubre el bloque', () => {
    // De un paso a otro el carro sale del brazo O y entra en el S: nunca está entero en el centro.
    const c = conductor(ANILLO).hastaPista('E', 1, 0);
    c.mover('S', 10).hasta('E', () => c.local(1, 0).x > 30 - V);
    expect(c.estado.fase).toBe('entrando');

    c.mover('SE', 1);

    expect(c.local(1, 0).y).toBeGreaterThan(50);
    expect(c.estado).toMatchObject({ fase: 'activo', puerta: null, descubiertos: ['1', '2'] });
  });

  test('C1: se puede entrar por la misma flecha una y otra vez', () => {
    const c = conductor(ANILLO);
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      // Entra por O, se asoma al ramal y sale por S.
      c.hastaPista('EN', 1, 0).hastaPista('E', 2, 0).hastaPista('O', 1, 0);
      c.hasta('O', () => c.local(1, 0).x <= 50);
      c.hastaPista('S', 1, 1).hastaPista('OS', 0, 1).hastaPista('NO', 0, 0);
      c.hasta('N', () => c.local(0, 0).y <= 30);
    }

    expect(c.tipos().filter((t) => t === 'puertaCerrada')).toHaveLength(9);
  });

  test('C1: tampoco se tapia dando vueltas sin salir del bloque', () => {
    const c = conductor(ANILLO.map((p) => ({ ...p, bloque: '1' })));
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      c.hastaPista('EN', 1, 0).hasta('E', () => c.local(1, 0).x >= 40);
      c.hastaPista('S', 1, 1).hastaPista('OS', 0, 1).hastaPista('NO', 0, 0);
      c.hasta('N', () => c.local(0, 0).y <= 30);
    }

    expect(c.eventos).toEqual([]);
  });

  test('dentro del mismo bloque, la flecha frena al que sale y no al que entra', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'NEO', { flechas: ['O'] }), pista(2, 0, 'O')]);
    c.hastaPista('E', 2, 0).mover('O', 200);

    expect(c.casilla).toEqual([1, 0]);
    expect(c.local(1, 0).x).toBe(30);
    expect(c.eventos).toEqual([]);
  });
});

describe('la puerta que se ve es la que frena', () => {
  /** Sólidos sin sentido que no vienen de la forma de la pista. */
  const solidos = (c: Conductor) => c.nivel.pistas.flatMap((_, i) => murosMoviles(c, i).filter((m) => !m.solo));

  test('C2: al entrar por una flecha, la puerta deja de verse y de frenar a la vez', () => {
    const c = conductor(ANILLO);
    for (let i = 0; i < 60; i++) {
      c.mover('E', 1);
      expect(solidos(c)).toHaveLength(c.estado.puerta ? 1 : 0);
    }

    expect(c.eventos.map((e) => e.tipo)).toEqual(['puertaCerrada', 'bloqueDescubierto']);
    expect(solidos(c)).toEqual([]);
  });

  test('C2: al entrar por un brazo normal, sigue visible y sólida hasta salir del bloque', () => {
    const c = conductor(DOS).hastaPista('E', 1, 0);

    while (c.casilla[0] === 1) {
      expect(c.estado.puerta).toEqual({ pista: 1, lado: 'O' });
      expect(solidos(c)).toEqual([{ x: 100, y: 30, w: 2, h: 40 }]);
      c.mover('E', 1);
    }
  });

  test('C7: quieto en el centro de un cruce con flechas, ni crecen los muros ni cambia nada', () => {
    const c = conductor(ANILLO).hasta('E', (c) => c.local(1, 0).x >= 40);
    const foto = () => {
      const { paso, carro, ...resto } = c.estado;
      return JSON.stringify([resto, carro.x, carro.y, c.nivel.pistas.map((_, i) => murosMoviles(c, i))]);
    };
    const antes = foto();
    // Todo lo que frena, también lo que la pista tiene por su forma. `mundo` comparte el laberinto con la ayuda de pruebas.
    const muros = () => murosCerca(c.laberinto, c.estado, { x: 0, y: 0, w: 300, h: 200 }).length;
    const cuantos = muros();

    for (let i = 0; i < 300; i++) {
      expect(c.paso()).toEqual([]);
      actualizarPista(c.mundo);
    }

    expect(foto()).toBe(antes);
    expect(muros()).toBe(cuantos);
  });
});

test('tocar el centro de la meta completa el nivel y la partida se detiene', () => {
  const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'EO', { item: 'pasarNivel' })]);
  c.hasta('E', () => c.estado.fin !== null);

  expect(c.estado.fin).toBe('nivelCompleto');
  expect(c.tipos()).toEqual(['nivelCompleto']);
  expect(c.local(2, 0).x).toBeGreaterThan(10);
  expect(c.local(2, 0).x).toBeLessThan(10 + V);

  const final = JSON.stringify(c.estado);
  expect(c.paso({ dx: 1 })).toEqual([]);
  expect(JSON.stringify(c.estado)).toBe(final);
});
