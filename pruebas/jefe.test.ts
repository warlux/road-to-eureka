// El jefe (plan, T5.2, 6.1 y 6.3): por dónde va, cuándo ataca, cómo se le hiere y qué deja.
import { describe, expect, test } from 'vitest';
import { siguienteAzar } from '../src/nucleo/azar.ts';
import type { Nivel, PistaNivel } from '../src/nucleo/nivel.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { intersecta } from '../src/nucleo/geometria.ts';
import { aturdido } from '../src/nucleo/sim/choque.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial, type EstadoSim, type Evento, type Jefe, type Jugador } from '../src/nucleo/sim/estado.ts';
import { sierraActiva } from '../src/nucleo/sim/recoger.ts';
import { bajoTablero, rumbo } from '../src/nucleo/sim/jefe.ts';
import { pelear } from './botJefe.ts';
import { Conductor, despertar, hacia } from './conductor.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const V = 94 / 60;
interface Cambios extends Partial<Omit<Jugador, 'bolsa'>> {
  bolsa?: Partial<Jugador['bolsa']>;
}
const conductor = (pistas: PistaNivel[], { bolsa, ...resto }: Cambios = {}, extra: Partial<Nivel> = {}, semilla = 1): Conductor =>
  despertar(new Conductor(nivel(pistas, extra), { ...jugadorInicial(bolsa), ...resto }, semilla));
const jefe = (c: Conductor, i = 0): Jefe => c.estado.jefes[i] as Jefe;
/** Aplaza sus ataques para probar lo demás sin que estorben. */
const callar = (c: Conductor): Conductor => {
  for (const j of c.estado.jefes) Object.assign(j, { modo: 'despierto', laserEn: 1e9, bolaFuegoEn: 1e9, morteroEn: 1e9 });
  return c;
};
const de = <T extends Evento['tipo']>(c: Conductor, tipo: T) => c.eventos.filter((e): e is Extract<Evento, { tipo: T }> => e.tipo === tipo);
/** Una recta de `n` pistas con el jefe en la última. */
const recta = (n: number): PistaNivel[] =>
  Array.from({ length: n }, (_, x) => pista(x, 0, x === 0 ? 'E' : x === n - 1 ? 'O' : 'EO', x === n - 1 ? { item: 'jefe1' } : {}));
/** Pistas por las que pasa el centro del jefe en `pasos` pasos. */
const recorrido = (c: Conductor, pasos: number): string[] => {
  const vistas: string[] = [];
  for (let n = 0; n < pasos; n++) {
    c.paso();
    const { x, y } = jefe(c);
    const casilla = `${Math.floor((x + 20) / 100)},${Math.floor((y + 20) / 100)}`;
    if (vistas.at(-1) !== casilla) vistas.push(casilla);
  }
  return vistas;
};

describe('aparición', () => {
  test('uno por cada jefe1, en el centro de su pista y con 4 de vida, aunque su bloque no se conozca', () => {
    const c = conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'jefe1', bloque: '2' }), pista(2, 0, 'O', { item: 'jefe1', bloque: '3' })]);

    expect(c.estado.jefes).toHaveLength(2);
    expect(jefe(c, 0)).toMatchObject({ casa: 1, x: 130, y: 30, w: 40, h: 40, vida: 4, mira: 'N' });
    expect(jefe(c, 1)).toMatchObject({ casa: 2, x: 230, y: 30, vida: 4 });
    expect(c.estado.descubiertos).toEqual(['1']);
  });

  test('sin jefe1 no hay jefes ni se gasta azar', () => {
    const c = conductor([pista(0, 0, '')], {}, {}, 77);

    expect(c.estado).toMatchObject({ jefes: [], azar: 77 });
  });
});

describe('persecución', () => {
  test('va a 94 px/s por el centro del pasillo, sin perder nada en las esquinas', () => {
    const c = callar(conductor([pista(0, 0, 'S'), pista(0, 1, 'NS'), pista(0, 2, 'NE'), pista(1, 2, 'EO'), pista(2, 2, 'O', { item: 'jefe1' })]));
    let total = 0;
    for (let n = 0; n < 180; n++) {
      c.paso();
      const { x, y, previa } = jefe(c);
      total += Math.abs(x - previa.x) + Math.abs(y - previa.y);
      expect(Math.min(Math.abs(x - 30), Math.abs(y - 230))).toBeLessThan(1e-9);
    }

    expect(total).toBeCloseTo(180 * V);
    expect(jefe(c)).toMatchObject({ x: 30, mira: 'N' });
  });

  test('para volver por donde venía da media vuelta parado, 300 ms, y no dispara hasta terminarla', () => {
    const c = callar(conductor([pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'EO', { item: 'jefe1' }), pista(3, 0, 'EO'), pista(4, 0, 'O')], {}, { inicio: { x: 0, y: 0 } }));
    Object.assign(c.estado.carro, { x: 440, y: 40 });
    c.mundo.estado.actual = 4;
    c.mover('', 40);
    expect(jefe(c).mira).toBe('E');
    // El carro aparece al otro lado: llega al centro de la pista siguiente y se vuelve.
    Object.assign(c.estado.carro, { x: 40, y: 40 });
    c.mundo.estado.actual = 0;
    c.hasta('', () => jefe(c).mira === 'O');
    const { x } = jefe(c);
    expect(x).toBe(330);
    jefe(c).laserEn = c.estado.paso;
    const antes = c.eventos.length;
    c.mover('', 17);
    expect(jefe(c).x).toBe(x);
    expect(c.eventos.slice(antes)).toEqual([]);
    c.paso();

    expect(jefe(c).x).toBeLessThan(x);
    expect(de(c, 'disparo')).toHaveLength(1);
    expect(c.estado.proyectiles[0]).toMatchObject({ tipo: 'laser', vx: -282 / 60 });
  });

  /** Distancia en pistas entre todas, calculada aparte con las reglas de 5.1 a 5.6. Solo sin puentes. */
  const distanciasA = ({ pistas }: Nivel, meta: PistaNivel): Map<string, number> => {
    const en = (x: number, y: number) => pistas.find((p) => p.x === x && p.y === y);
    const d = new Map([[`${meta.x},${meta.y}`, 0]]);
    for (const [clave, n] of d) {
      const [x, y] = clave.split(',').map(Number) as [number, number];
      const q = en(x, y)!;
      if (esHueco(q)) continue;
      for (const lado of q.brazos) {
        const p = en(x + VECINO[lado][0], y + VECINO[lado][1]);
        // De `p` a `q`: hacia el lado contrario.
        const sale = OPUESTO[lado];
        if (!p || esHueco(p) || !p.brazos.includes(sale) || p.flechas.includes(sale) || p.rampa === sale || q.rampa === lado) continue;
        const cierra = (p.item === 'tunelMeta' || p.item === 'tunel') && sale === 'E';
        if (cierra || (p.item === 'tunelSalida' && sale === 'O' && en(p.x - 2, p.y)?.item?.startsWith('tunel'))) continue;
        const otra = `${p.x},${p.y}`;
        if (!d.has(otra)) d.set(otra, n + 1);
      }
    }
    return d;
  };

  test('L9: desde cualquier sitio de n0 y de n1, la ruta más corta, respetando brazos y flechas', () => {
    const serie = { azar: 9 };
    let comprobadas = 0;
    for (const [id, metas] of [['n0', 40], ['n1', 25]] as const) {
      const base = original(id);
      // Todo en un solo bloque, porque no sale del suyo.
      const n = { ...base, pistas: base.pistas.filter((p) => p.tipo !== 'puente').map((p) => ({ ...p, bloque: '1' })) };
      const c = new Conductor(n);
      const estado = c.estado as EstadoSim;
      for (let k = 0; k < metas; k++) {
        const meta = n.pistas[id === 'n0' ? k : Math.floor(siguienteAzar(serie) * n.pistas.length)]!;
        Object.assign(estado.carro, { x: meta.x * 100 + 40, y: meta.y * 100 + 40 });
        const d = distanciasA(n, meta);
        n.pistas.forEach((p, i) => {
          const lejos = d.get(`${p.x},${p.y}`);
          if (!lejos || esHueco(p)) return;
          const lado = rumbo(c.mundo, { pista: i, mira: 'N' })!;
          expect(d.get(`${p.x + VECINO[lado][0]},${p.y + VECINO[lado][1]}`), `${id}: de ${p.x},${p.y} a ${meta.x},${meta.y}`).toBe(lejos - 1);
          comprobadas++;
        });
      }
    }
    expect(comprobadas).toBeGreaterThan(2500);
  });

  test('L9: rodea una flecha en contra aunque el atajo sea más corto', () => {
    const pistas = (flechas: Lado[]) => [
      pista(0, 0, 'SE'), pista(1, 0, 'EO', { flechas }), pista(2, 0, 'SO', { item: 'jefe1' }),
      pista(0, 1, 'NE'), pista(1, 1, 'EO'), pista(2, 1, 'NO'),
    ];

    expect(recorrido(callar(conductor(pistas([]))), 100)).toEqual(['2,0', '1,0', '0,0']);
    expect(recorrido(callar(conductor(pistas(['O']))), 200)).toEqual(['2,0', '2,1', '1,1', '0,1']);
  });

  test.each([
    ['abismo', pista(1, 0, 'NSEO', { tipo: 'abismo' })],
    ['agua', pista(1, 0, 'NSEO', { tipo: 'agua' })],
    ['extremo de salida de una rampa', pista(1, 0, 'EO', { tipo: 'rampa', rampa: 'E' })],
    ['muro', pista(1, 0, 'O')],
  ])('no pasa por: %s', (_, estorbo) => {
    const c = callar(conductor([pista(0, 0, 'E'), estorbo, pista(2, 0, 'EO', { item: 'jefe1' }), pista(3, 0, 'O')]));

    expect(recorrido(c, 300)).toEqual(['2,0']);
  });

  test('tampoco se lanza por una rampa', () => {
    const c = callar(conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { tipo: 'rampa', rampa: 'O' }), pista(2, 0, 'O', { item: 'jefe1' })]));

    expect(recorrido(c, 300)).toEqual(['2,0', '1,0']);
  });

  test('un túnel cerrado lo detiene, y abierto lo deja pasar', () => {
    const c = callar(conductor([pista(0, 0, 'E'), ...eureka(1, 0), pista(4, 0, 'O', { item: 'jefe1' })]));
    expect(recorrido(c, 300)).toEqual(['4,0', '3,0']);
    (c.estado as EstadoSim).tunelesAbiertos.push(1);

    expect(recorrido(c, 150)).toEqual(['3,0', '2,0', '1,0']);
  });

  test('sin ruta va a la pista alcanzable más cercana, y ahí espera', () => {
    const c = callar(conductor([pista(0, 0, ''), pista(3, 0, 'E', { item: undefined }), pista(4, 0, 'EO'), pista(5, 0, 'O', { item: 'jefe1' })]));

    expect(recorrido(c, 400)).toEqual(['5,0', '4,0', '3,0']);
    expect(jefe(c)).toMatchObject({ x: 330, destino: null });
  });

  test('con el carro en un brazo de su misma pista, va a por él', () => {
    const c = callar(conductor([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'jefe1' })]));
    c.hasta('E', () => c.tipos().includes('golpe'));

    expect(jefe(c).x).toBeLessThan(130);
  });

  describe('puentes', () => {
    const CRUCE = [
      pista(1, 0, 'S'), pista(0, 1, 'E'), pista(1, 1, 'NSEO', { tipo: 'puente', tablero: 'H' }), pista(2, 1, 'O'), pista(1, 2, 'N', { item: 'jefe1' }),
    ];

    test('los cruza de frente, por debajo del tablero si le toca', () => {
      const c = callar(conductor(CRUCE, {}, { inicio: { x: 1, y: 0 } }));
      expect(recorrido(c, 80)).toEqual(['1,2', '1,1']);
      expect(bajoTablero(c.laberinto, c.estado, jefe(c))).toBe(true);
      // Con el carro en otro eje no dobla en mitad del puente: se queda en el centro.
      const otro = callar(conductor(CRUCE, {}, { inicio: { x: 0, y: 1 } }));

      expect(recorrido(otro, 300)).toEqual(['1,2', '1,1']);
    });

    test('a distinta altura no chocan', () => {
      const c = callar(conductor(CRUCE, {}, { inicio: { x: 0, y: 1 } }));
      c.mover('', 200).hastaPista('E', 2, 1);

      expect(c.tipos()).not.toContain('golpe');
    });

    test('no pasa por el tablero roto', () => {
      const pistas = CRUCE.map((p) => (p.x === 1 && p.y === 2 ? { ...p, item: undefined } : p.x === 2 ? { ...p, item: 'jefe1' as const } : p));
      const c = callar(conductor(pistas, {}, { inicio: { x: 0, y: 1 } }));
      (c.estado as EstadoSim).puentesRotos.push(2);

      expect(recorrido(c, 200)).toEqual(['2,1']);
    });
  });
});

describe('ataques', () => {
  /** El carro en una isla y el jefe en otra: se ve cada ataque sin que nada termine. */
  const ISLAS = [pista(0, 0, ''), pista(9, 9, '', { item: 'jefe1' })];
  const pasosDe = (semilla: number, pasos: number, vida: number) => {
    const c = conductor(ISLAS, { vidas: 1000, energia: 1000 }, {}, semilla);
    jefe(c).vida = vida;
    const cuando: Record<'laser' | 'bolaFuego' | 'mortero', number[]> = { laser: [], bolaFuego: [], mortero: [] };
    for (let n = 0; n < pasos; n++) {
      for (const e of c.paso()) {
        if (e.tipo === 'disparo') cuando[e.arma].push(c.estado.paso);
        if (e.tipo === 'morteroAviso') cuando.mortero.push(c.estado.paso);
      }
    }
    return cuando;
  };
  /** Despierta en el paso 1. */
  const esperas = (pasos: readonly number[]): number[] => pasos.map((p, i) => p - (pasos[i - 1] ?? 1));

  test.each([[4, 192], [3, 192], [2, 120], [1, 66]])('con %i de vida, un láser cada %i pasos, también el primero', (vida, cada) => {
    expect(new Set(esperas(pasosDe(1, 3000, vida).laser))).toEqual(new Set([cada]));
  });

  test('el láser va hacia donde mira', () => {
    const c = conductor(recta(6));
    c.hasta('', () => c.tipos().includes('disparo'));
    const laser = c.estado.proyectiles.find((p) => p.tipo === 'laser')!;

    expect(laser).toMatchObject({ vx: -282 / 60, vy: 0 });
    expect(laser.y + 6).toBe(50);
  });

  test.each([[4, 570, 312], [2, 336, 192], [1, 192, 102]])('con %i de vida, bola de fuego y mortero esperan de un cuarto a %i y %i pasos', (vida, bola, morteros) => {
    const { bolaFuego, mortero } = pasosDe(3, 60_000, vida);
    for (const [pasos, max] of [[bolaFuego, bola], [mortero, morteros]] as const) {
      const e = esperas(pasos);
      expect(Math.min(...e)).toBeGreaterThanOrEqual(Math.floor(max / 4));
      expect(Math.max(...e)).toBeLessThanOrEqual(max);
      const media = e.reduce((a, b) => a + b) / e.length;
      expect(media).toBeGreaterThan(max * 0.55);
      expect(media).toBeLessThan(max * 0.7);
    }
  });

  test.each([[4, 3], [3, 3], [2, 5], [1, 7]])('con %i de vida, %i morteros por ráfaga', (vida, cuantos) => {
    const c = conductor(ISLAS);
    jefe(c).vida = vida;
    c.hasta('', () => c.tipos().includes('morteroAviso'), 700);

    expect(c.estado.proyectiles.filter((p) => p.tipo === 'mortero')).toHaveLength(cuantos);
  });

  test('con el jugador muerto o el nivel terminado nadie ataca ni se mueve', () => {
    const c = conductor(recta(8), { energia: 1, vidas: 0, bolsa: { tnt: 1 } });
    c.usarItem('tnt');
    c.hasta('', () => muerto(c.estado));
    const [{ x }, antes] = [jefe(c), c.eventos.length];
    c.mover('', 200);
    expect(c.estado.fin).toBe('gameOver');

    expect(jefe(c).x).toBe(x);
    expect(jefe(c).previa.x).toBe(x);
    expect(c.eventos.slice(antes).filter((e) => e.tipo === 'disparo' || e.tipo === 'morteroAviso')).toEqual([]);
  });

  test('mientras el carro vuela, el jefe y los proyectiles siguen (pendiente de T2.2)', () => {
    const c = conductor(recta(9), { bolsa: { salto: 1 } });
    c.hasta('', () => c.estado.proyectiles.some((p) => p.tipo === 'laser'));
    const [x, laser] = [jefe(c).x, c.estado.proyectiles.find((p) => p.tipo === 'laser')!];
    const lx = laser.x;
    c.usarItem('salto', 'E');
    const { paso } = c.estado;
    const n = c.aterrizar();

    expect(n).toBe(45);
    expect(jefe(c).x).toBeCloseTo(x - V * (c.estado.paso - paso + 1));
    expect(laser.x).toBeCloseTo(lx - (282 / 60) * (c.estado.paso - paso + 1));
  });
});

describe('herirlo', () => {
  /** El jefe llega al carro, que lo espera con `tnt` cargas ya puestas a la vez. */
  const emboscada = (tnt: number, largo = 5): Conductor => {
    const c = callar(conductor(recta(largo), { bolsa: { tnt, escudo: 0 }, energia: 1000 }));
    c.hastaPista('E', 1, 0);
    c.usarItem('tnt');
    for (let i = 1; i < tnt; i++) c.usar();
    c.hastaPista('O', 0, 0);
    return c;
  };

  test('C5: una TNT le quita exactamente 1, y mientras lo toca no crece nada', () => {
    const c = emboscada(1);
    let tocando = 0;
    /** Datos que hay en total en el estado, a cualquier profundidad. */
    const datos = (v: unknown): number => (typeof v === 'object' && v !== null ? Object.values(v).reduce((n: number, x) => n + 1 + datos(x), 0) : 0);
    const cuantos = new Set<number>();
    while (c.estado.proyectiles.length) {
      c.paso();
      if (jefe(c).vida === 3 && c.estado.proyectiles.length) cuantos.add(datos(c.estado));
      expect(c.estado.proyectiles.length).toBeLessThanOrEqual(1);
      expect(c.estado.jefes).toHaveLength(1);
      if (de(c, 'explosion').length && jefe(c).x < 190) tocando++;
    }

    expect(tocando).toBeGreaterThan(60);
    expect(cuantos.size).toBe(1);
    expect(jefe(c).vida).toBe(3);
    expect(de(c, 'jefeHerido')).toMatchObject([{ casa: 4, vida: 3 }]);
  });

  test('tras un golpe es invulnerable 186 pasos: varias TNT a la vez quitan 1', () => {
    const c = emboscada(3);
    c.hasta('', () => jefe(c).vida === 3);
    expect(jefe(c).invulnerableHasta - c.estado.paso).toBe(186);
    c.hasta('', () => c.estado.proyectiles.length === 0);

    expect(jefe(c).vida).toBe(3);
  });

  test('pasada la invulnerabilidad, otra TNT vuelve a quitar 1', () => {
    const c = emboscada(1);
    c.hasta('', () => jefe(c).vida === 3);
    c.hasta('', () => c.estado.paso >= jefe(c).invulnerableHasta - 180);
    (c.estado as EstadoSim).jugador.bolsa.tnt = 1;
    c.usarItem('tnt');
    c.hasta('', () => jefe(c).vida === 2);

    expect(de(c, 'jefeHerido').map((e) => e.vida)).toEqual([3, 2]);
  });

  test('sus propios proyectiles no lo hieren', () => {
    const c = conductor(recta(4), { energia: 1000 });
    for (let n = 0; n < 3000; n++) c.paso({ mira: 'E' });

    expect(c.tipos()).toContain('explosion');
    expect(jefe(c).vida).toBe(4);
  });

  describe('con la sierra (5.14)', () => {
    /** Espera al jefe de frente, con la sierra encendida cuando ya está cerca. */
    const cara = (vida = 4, sierra = 2): Conductor => {
      const c = callar(conductor(recta(5), { bolsa: { sierra } }));
      jefe(c).vida = vida;
      c.paso({ mira: 'E' });
      c.hasta('', () => jefe(c).x - c.estado.carro.x < 70);
      c.usarItem('sierra', 'E');
      return c;
    };
    const cortado = (c: Conductor) => c.hasta('', () => c.tipos().some((t) => t === 'jefeHerido' || t === 'jefeDerrotado'));

    test('le quita exactamente 1, se apaga, y el carro rebota sin daño ni aturdimiento', () => {
      const c = cortado(cara());
      const { x } = c.estado.carro;
      expect(de(c, 'jefeHerido')).toMatchObject([{ con: 'sierra', vida: 3 }]);
      expect(sierraActiva(c.estado)).toBe(false);
      expect(jefe(c).invulnerableHasta - c.estado.paso).toBe(186);
      c.mover('E', 6);
      expect(x - c.estado.carro.x).toBeCloseTo(8);
      expect(aturdido(c.estado)).toBe(false);
      c.mover('E', 1);
      expect(x - c.estado.carro.x).toBeCloseTo(8 - 188 / 60); // ya obedece

      expect(c.estado.jugador).toMatchObject({ energia: 3, bolsa: { sierra: 1 } });
      expect(jefe(c).vida).toBe(3);
    });

    test('durante un segundo tocarlo no golpea; después, sí', () => {
      const c = cortado(cara());
      let encima = 0;
      for (let n = 0; n < 59; n++) {
        c.paso(hacia(n < 9 ? 'E' : ''));
        if (intersecta(jefe(c), c.estado.carro)) encima++;
      }
      expect(encima).toBeGreaterThan(15);
      expect(c.tipos()).not.toContain('golpe');
      Object.assign(jefe(c), { x: c.estado.carro.x, pista: 1, destino: 0, avance: 90 });
      c.paso();

      expect(c.tipos()).toContain('golpe');
    });

    test('si aún es invulnerable, saltan chispas y la sierra sigue encendida', () => {
      const c = cortado(cara());
      jefe(c).contactoDesde = 1e9;
      c.usarItem('sierra', 'E');
      const { paso } = c.estado;
      c.mover('E', 60);

      expect(de(c, 'jefeHerido')).toHaveLength(1);
      expect(de(c, 'sierraChispas').length).toBeGreaterThan(0);
      expect(de(c, 'sierraChispas').length).toBeLessThanOrEqual(5);
      expect(sierraActiva(c.estado)).toBe(true);
      expect(c.estado.sierraHasta).toBe(paso + 90);
    });

    test('puede derrotarlo, y suelta su llave', () => {
      const c = cortado(cara(1));

      expect(de(c, 'jefeDerrotado')).toMatchObject([{ con: 'sierra' }]);
      expect(c.estado.sueltos).toHaveLength(1);
    });

    test('un solo daño por uso: si corta al jefe, el muro de detrás sigue en pie', () => {
      const pistas = recta(5).map((p) => (p.x === 1 ? { ...p, item: 'muro' as const } : p));
      const c = callar(conductor(pistas, { bolsa: { sierra: 1 } }));
      c.usarItem('sierra', 'E');
      c.hasta('E', () => c.tipos().includes('itemDestruido')); // al revés: primero el muro
      expect(sierraActiva(c.estado)).toBe(false);
      c.hasta('E', () => c.tipos().includes('golpe'));

      expect(jefe(c).vida).toBe(4);
    });
  });

  test('al morir desaparece y suelta una llave de 40×40 donde estaba, que abre la meta', () => {
    const c = callar(conductor([pista(0, 0, 'E'), ...eureka(1, 0), pista(4, 0, 'EO'), pista(5, 0, 'EO'), pista(6, 0, 'EO'), pista(7, 0, 'O', { item: 'jefe1' })], { bolsa: { tnt: 1 } }, { inicio: { x: 4, y: 0 } }));
    jefe(c).vida = 1;
    c.usarItem('tnt');
    c.hastaPista('O', 3, 0);
    c.hasta('', () => c.tipos().includes('jefeDerrotado'));
    const { x, y } = de(c, 'jefeDerrotado')[0]!;
    expect(c.estado.jefes).toEqual([]);
    expect(c.estado.sueltos).toEqual([{ item: 'llaveN', x: x - 20, y: y - 20, w: 40, h: 40 }]);
    c.hasta('', () => c.estado.proyectiles.length === 0);
    c.hasta('E', () => c.estado.sueltos.length === 0);
    // Basta con tocar su caja: no hace falta llegar al centro de la pista.
    expect(c.estado.carro.x + 20).toBeLessThan(x - 20 + 188 / 60 + 1e-6);
    expect(c.estado.jugador.bolsa.llaveN).toBe(1);
    expect(de(c, 'itemRecogido')).toEqual([{ tipo: 'itemRecogido', item: 'llaveN', x, y }]);
    c.hastaPista('O', 3, 0).hasta('O', () => c.local(3, 0).x <= 45);
    c.usarItem('llaveN');
    c.hasta('O', () => c.estado.fin !== null);

    expect(c.estado.fin).toBe('nivelCompleto');
  });

  test('dos jefes: cada uno con su vida, y cada uno suelta su llave', () => {
    const c = callar(conductor([pista(0, 0, 'E', { item: 'jefe1' }), pista(1, 0, 'EO'), pista(2, 0, 'EO'), pista(3, 0, 'EO'), pista(4, 0, 'O', { item: 'jefe1' })], { energia: 1000, bolsa: { tnt: 1 } }, { inicio: { x: 2, y: 0 } }));
    jefe(c, 0).vida = 1;
    jefe(c, 1).vida = 1;
    c.usarItem('tnt');
    c.hasta('', () => c.estado.jefes.length === 0);

    expect(de(c, 'jefeDerrotado').map((e) => e.casa).sort()).toEqual([0, 4]);
    c.mover('', 60);
    expect(c.estado.jugador.bolsa.llaveN).toBe(2);
  });
});

describe('herido se queda aturdido, y después sigue invulnerable', () => {
  const herido = (): Conductor => {
    const c = conductor(recta(5), { energia: 1000, bolsa: { tnt: 1 } });
    c.hastaPista('E', 1, 0);
    c.usarItem('tnt');
    c.hastaPista('O', 0, 0);
    return c.hasta('', () => jefe(c).vida === 3);
  };

  test('30 pasos justos sin moverse, sin atacar y con el reloj de sus ataques parado', () => {
    const c = herido();
    const { x, laserEn, bolaFuegoEn, morteroEn } = jefe(c);
    const { paso } = c.estado;
    const antes = c.eventos.length;
    c.mover('', 30);
    expect(jefe(c).x).toBe(x);
    expect(jefe(c)).toMatchObject({ laserEn: laserEn + 30, bolaFuegoEn: bolaFuegoEn + 30, morteroEn: morteroEn + 30 });
    expect(c.eventos.slice(antes).filter((e) => e.tipo === 'disparo' || e.tipo === 'morteroAviso')).toEqual([]);
    c.paso();
    expect(jefe(c).x).toBeLessThan(x);

    expect(jefe(c).invulnerableHasta - paso).toBe(186);
  });

  test('tocarlo entonces no golpea', () => {
    const c = herido();
    Object.assign(c.estado.carro, { x: jefe(c).x + 10, y: 40 });
    c.mover('', 30);

    expect(de(c, 'golpe').some((e) => e.origen === 'jefe')).toBe(false);
  });
});

describe('tocarlo', () => {
  const encuentro = (cambios: Cambios = {}): Conductor => {
    const c = callar(conductor(recta(4), cambios));
    return c.hasta('E', () => c.tipos().some((t) => t === 'golpe' || t === 'escudoGastado'));
  };

  test('quita 1, aturde y rebota alejándose; no vuelve a golpear hasta 120 pasos después', () => {
    const c = encuentro();
    const { paso, carro } = c.estado;
    const { x } = carro;
    expect(c.estado).toMatchObject({ jugador: { energia: 2 }, rebote: 'O' });
    expect(aturdido(c.estado)).toBe(true);
    c.mover('E', 12);
    expect(x - c.estado.carro.x).toBeCloseTo(8);
    expect(aturdido(c.estado)).toBe(true);
    c.paso(hacia('E')); // 12 pasos justos
    expect(aturdido(c.estado)).toBe(false);
    c.hasta('', () => de(c, 'golpe').length === 2);

    expect(c.estado.paso - paso).toBe(120);
    expect(de(c, 'golpe')[0]).toEqual({ tipo: 'golpe', origen: 'jefe', unidades: 1 });
  });

  test('con el escudo no hay daño ni aturdimiento, y también cuenta la espera', () => {
    const c = callar(conductor(recta(4), { bolsa: { escudo: 1 } }));
    c.usarItem('escudo');
    c.hasta('E', () => c.tipos().includes('escudoGastado'));

    expect(c.estado).toMatchObject({ jugador: { energia: 3, bolsa: { escudo: 0 } }, aturdidoHasta: 0 });
    c.mover('', 119);
    expect(de(c, 'golpe')).toHaveLength(0);
    c.paso();
    expect(de(c, 'golpe')).toHaveLength(1);
  });

  test('en vuelo se pasa por encima', () => {
    const c = callar(conductor(recta(5), { bolsa: { salto: 1 } }));
    c.hasta('E', () => jefe(c).x - c.estado.carro.x < 30);
    c.usarItem('salto', 'E');
    c.aterrizar();
    c.mover('E', 5);

    expect(c.tipos()).not.toContain('golpe');
    expect(c.estado.carro.x).toBeGreaterThan(jefe(c).x + 40);
  });

  test('arrinconado, un salto en el sitio deja pasar los disparos y el mortero por debajo', () => {
    for (const ataque of ['laser', 'bolaFuego', 'mortero'] as const) {
      for (const salta of [true, false]) {
        const c = callar(conductor(recta(9), { bolsa: { salto: 1 } }));
        c.mover('O', 40);
        const { x, y } = c.estado.carro;
        const { proyectiles, paso } = c.mundo.estado;
        // Llega cuando el carro está en lo alto, y se ha ido antes de que caiga.
        if (ataque === 'mortero') proyectiles.push({ tipo: 'mortero', x: x + 10, y: y + 10, radio: 22, puestoEn: paso, explotaEn: paso + 3, acabaEn: paso + 40, haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true });
        else proyectiles.push({ tipo: ataque, x: x + 60, y: y - 5, w: 30, h: 30, previa: { x: x + 60, y: y - 5 }, vx: -282 / 60, vy: 0, haDaniado: false, apagadoEn: null, vivo: true });
        if (salta) c.usarItem('salto', 'O');
        c.mover('', 60);

        expect(c.estado.carro.x).toBeCloseTo(x);
        expect(de(c, 'golpe').length, `${ataque}, ${salta ? 'saltando' : 'quieto'}`).toBe(salta ? 0 : 1);
      }
    }
  });

  test('el rebote a medio cruzar entre dos pistas no da tirones', () => {
    for (let espera = 0; espera < 64; espera += 3) {
      const c = callar(conductor(recta(5)));
      c.mover('', espera);
      c.hasta('E', () => c.tipos().includes('golpe'));
      for (let n = 0; n < 12; n++) {
        const { x } = c.estado.carro;
        c.paso(hacia('E'));
        expect(Math.abs(c.estado.carro.x - x)).toBeLessThan(3.2);
      }
    }
  });
});

test('al reaparecer, cada jefe vuelve a su casilla con la vida que le quede y sus ataques empiezan de cero', () => {
  const c = conductor(recta(6), { energia: 1, bolsa: { tnt: 1 } });
  jefe(c).vida = 2;
  jefe(c).invulnerableHasta = 1e9;
  c.usarItem('tnt');
  c.hasta('', () => muerto(c.estado));
  expect(jefe(c).x).toBeLessThan(500);
  c.hasta('', () => !muerto(c.estado));
  const { paso } = c.estado;

  expect(c.estado.jefes).toHaveLength(1);
  // El inicio está en la arena: vuelve a despertar, sin la presentación entera.
  expect(jefe(c)).toMatchObject({ casa: 5, x: 530, vida: 2, invulnerableHasta: 0, contactoDesde: 0, modo: 'entrando', despiertaEn: paso + 30 });
  expect(c.estado.proyectiles).toEqual([]);
});

describe('la pelea de n0', () => {
  /** Con lo que hay en el nivel y la bolsa vacía, como en una partida real. */
  const partida = (semilla: number): Conductor => new Conductor(original('n0'), jugadorInicial(), semilla);

  test('se puede ganar: un bot lo derrota con TNT, coge la llave y completa el nivel', () => {
    const c = partida(7919);
    const { gana, tnt } = pelear(c);

    expect(gana).toBe(true);
    expect(tnt).toBeGreaterThanOrEqual(4);
    expect(tnt).toBeLessThanOrEqual(8);
    expect(de(c, 'jefeHerido').map((e) => e.vida)).toEqual([3, 2, 1]);
    expect(de(c, 'jefeDerrotado')).toHaveLength(1);
    expect(c.estado.jugador.bolsa.llaveN).toBe(0);
  });

  test('misma semilla, misma pelea; con otra, otra', () => {
    const pelea = (semilla: number): string => {
      const c = partida(semilla);
      pelear(c);
      return JSON.stringify([c.estado, c.eventos]);
    };
    const una = pelea(31);

    expect(pelea(31)).toBe(una);
    expect(pelea(32)).not.toBe(una);
  });

  test('en cualquier momento, el estado sobrevive a JSON', () => {
    const c = partida(5);
    pelear(c, { limite: 900 });

    expect(c.estado.jefes.length + c.estado.proyectiles.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(c.estado))).toEqual(c.estado);
  });

  test('un paso cuesta muy por debajo de los 2 ms de T9.2', () => {
    const c = new Conductor(original('n0'), { ...jugadorInicial(), vidas: 1000 }, 3);
    const [desde, pasos] = [performance.now(), 20_000];
    for (let n = 0; n < pasos; n++) c.paso(hacia(LADOS[Math.floor(n / 40) % 4]!));
    const ms = (performance.now() - desde) / pasos;

    expect(c.estado.fin).toBeNull();
    expect(ms).toBeLessThan(0.5);
  });
});
