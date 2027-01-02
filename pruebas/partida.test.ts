// Lo que se conserva entre niveles (plan, 6.6).
import { describe, expect, test } from 'vitest';
import { abandonar, anotarSecretos, cocheNuevo, completar, costoGrua, jugadorDe, llamarGrua, partidaNueva, practicar, secretosDe, trasGameOver, usarCoche, type Partida } from '../src/nucleo/partida.ts';
import { cocheRegalado } from '../src/juego/cochePrueba.ts';
import { cocheDe, vehiculoCon } from '../src/nucleo/coches.ts';
import { recibirDanio } from '../src/nucleo/sim/danio.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';
import { Conductor } from './conductor.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

const nueva = partidaNueva('p0');
const n1 = original('n1');
const con = (cambios: Partial<Partida>): Partida => ({ ...nueva, ...cambios });
/** Como acaba un nivel quien ha recogido y perdido cosas en él. */
const alAcabar = { ...jugadorInicial({ salto: 3, tnt: 1, llanta: 2 }), vidas: 1, dinero: 120_000, energia: 1 };

test('una partida nueva empieza como dice 6.1, y se entra a los niveles con ella', () => {
  expect(jugadorDe(nueva)).toEqual(jugadorInicial());
});

test('practicar solo apunta que se ha hecho: ni vidas, ni dinero, ni bolsa', () => {
  const antes = con({ vidas: 1, dinero: 5000, completados: ['n1'] });
  expect(practicar(antes, 'autoescuela')).toEqual({ ...antes, completados: ['n1', 'autoescuela'] });
  const hecha = practicar(antes, 'autoescuela');
  expect(practicar(hecha, 'autoescuela')).toBe(hecha);
});

describe('completar', () => {
  test('la primera vez se conserva todo lo que se lleva, y la energía se rellena', () => {
    const p = completar(nueva, 'n1', alAcabar);
    expect(p).toMatchObject({ vidas: 1, dinero: 120_000, completados: ['n1'], bolsa: { salto: 3, tnt: 1, llanta: 2 } });
    expect(jugadorDe(p)).toEqual({ ...alAcabar, energia: 3, bolsa: { ...alAcabar.bolsa, llanta: 4 } }); // y las llantas pinchadas se cambian
    // De cuando se podían llevar repuestos: este coche no lleva más de cuatro.
    expect(jugadorDe({ ...nueva, bolsa: { ...nueva.bolsa, llanta: 6 } }).bolsa.llanta).toBe(4);
    expect(nueva.completados).toEqual([]);
  });

  test('repetir un nivel, tantas veces como se quiera, no da ni quita nada', () => {
    let p = completar(nueva, 'n0', alAcabar);
    const antes = structuredClone(p);
    for (let i = 0; i < 5; i++) p = completar(p, 'n0', { ...jugadorDe(p), vidas: 0, dinero: p.dinero + 10_000, bolsa: { ...p.bolsa, tnt: 9 } });
    expect(p).toEqual(antes);
  });
});

test('jugar un nivel no toca la partida: salir a medias, reiniciar o cerrar la pestaña no dan ni quitan nada', () => {
  const p = con({ bolsa: { ...nueva.bolsa, salto: 1 } });
  const antes = structuredClone(p);
  const jugador = jugadorDe(p);
  const sim = new Simulacion(nivel([pista(0, 0, 'E', { item: 'salto' }), pista(1, 0, 'O')]), jugador, 1);
  for (let i = 0; i < 5; i++) sim.paso({ dx: 1, dy: 0, mira: 'E', usarItem: i === 3, siguienteItem: false, elegir: null });
  jugador.bolsa.salto = 99;
  expect(p).toEqual(antes);
});

describe('coches', () => {
  const conCoche = (id: string, cambios: Partial<Partida> = {}): Partida => con({ coche: id, coches: { ...nueva.coches, [id]: cocheNuevo(id) }, ...cambios });

  test('se entra con el que se lleva: sus mejoras, todas sus llantas y la coraza que le quede', () => {
    const mejoras = { energia: 1, coraza: 1, velocidad: 2, maletero: 0 };
    const p = conCoche('todoterreno', { coches: { ...nueva.coches, todoterreno: { coraza: 1, mejoras } } });
    const vehiculo = vehiculoCon(cocheDe('todoterreno')!, mejoras);
    expect(jugadorDe(p)).toEqual({ ...jugadorInicial({}, vehiculo), coraza: 1 });
    expect(jugadorDe(p)).toMatchObject({ energia: 5, bolsa: { llanta: 6 }, vehiculo: { corazaMax: 3 } });
  });

  test('un golpe solo gasta coraza de verdad al completar el nivel', () => {
    const p = conCoche('todoterreno');
    const antes = structuredClone(p);
    const jugar = () => new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'EO', { item: 'llaveN' }), ...eureka(2, 0)]), jugadorDe(p));
    // Sale a medias, o pierde: la coraza sigue ahí, también al entrar otra vez.
    const c = jugar();
    recibirDanio(c.mundo, 1, 'muro');
    expect(c.estado.jugador.coraza).toBe(1);
    expect(p).toEqual(antes);
    expect(trasGameOver(p).coches).toEqual(antes.coches);
    expect(jugar().estado.jugador.coraza).toBe(2);
    // Lo completa.
    const otra = jugar();
    recibirDanio(otra.mundo, 1, 'muro');
    const luego = completar(p, 'n1', otra.estado.jugador);
    expect(luego.coches).toEqual({ ...antes.coches, todoterreno: { ...antes.coches.todoterreno, coraza: 1 } });
    expect(jugadorDe(luego)).toMatchObject({ coraza: 1, energia: 4 });
    // Repetirlo no la gasta.
    expect(completar(luego, 'n1', { ...otra.estado.jugador, coraza: 0 })).toBe(luego);
  });

  test('al cambiar de coche, lo que no cabe se queda en el de antes, y espera ahí hasta que se vuelve a él', () => {
    const coches = { ...nueva.coches, familiar: cocheNuevo('familiar') };
    const p = con({ coche: 'familiar', coches, bolsa: { ...nueva.bolsa, salto: 4, tnt: 2, llaveFantasma: 7 } });
    const conInicial = usarCoche(p, 'inicial');
    expect(conInicial).toEqual({ ...p, coche: 'inicial', bolsa: { ...p.bolsa, salto: 3 }, coches: { ...coches, familiar: { ...coches.familiar, guarda: { salto: 1 } } } });
    expect(usarCoche(conInicial, 'familiar')).toEqual(p);
    // Pasar por otro no se lo lleva: sigue en el familiar.
    const conTres = { ...conInicial, coches: { ...conInicial.coches, utilitario: cocheNuevo('utilitario') } };
    const enOtro = usarCoche(conTres, 'utilitario');
    expect(enOtro.bolsa.salto).toBe(3);
    expect(enOtro.coches.familiar!.guarda).toEqual({ salto: 1 });
    // Si por el camino se han gastado, al volver están los que quedan y el que esperaba.
    expect(usarCoche({ ...enOtro, bolsa: { ...enOtro.bolsa, salto: 1 } }, 'familiar')).toMatchObject({ bolsa: { salto: 2 }, coche: 'familiar' });
  });

  test('a uno que no se tiene, o al que ya se lleva, no se cambia', () => {
    expect(usarCoche(nueva, 'llamas')).toBe(nueva);
    expect(usarCoche(nueva, 'inicial')).toBe(nueva);
    expect(usarCoche(nueva, 'toString')).toBe(nueva);
  });

  test('el coche de prueba se regala una vez: después es suyo, con lo que le quede', () => {
    expect(cocheRegalado('?dev')).toBeNull();
    expect(cocheRegalado('?dev&coche=nave')).toBeNull();
    const regalar = cocheRegalado('?dev&coche=todoterreno')!;
    const p = regalar(nueva);
    expect(p).toEqual(conCoche('todoterreno'));
    const gastado = completar(p, 'n1', { ...jugadorDe(p), coraza: 0 });
    expect(regalar(gastado)).toBe(gastado);
    // Pedirlo mejorado le pone las mejoras, pero no lo repara.
    const mejorado = cocheRegalado('?dev&coche=todoterreno&mejorado')!;
    expect(jugadorDe(mejorado(nueva))).toMatchObject({ coraza: 4, energia: 5 });
    expect(jugadorDe(mejorado(gastado))).toMatchObject({ coraza: 0, energia: 5 });
    expect(mejorado(mejorado(gastado))).toEqual(mejorado(gastado));
  });
});

test('tras un GAME OVER se vuelve con tres vidas, o con las que hubiera si eran más, y con la misma bolsa', () => {
  const p = con({ vidas: 0, dinero: 5000 });
  expect(trasGameOver(p)).toEqual({ ...p, vidas: 3 });
  expect(trasGameOver(con({ vidas: 5 })).vidas).toBe(5);
});

describe('perder (etapa 2)', () => {
  const p = con({ vidas: 3, dinero: 12_345, completados: ['n1'], secretos: { n1: ['item 9,24'] }, bolsa: { ...nueva.bolsa, salto: 2, llaveFantasma: 1 } });

  test('reiniciar o salir a medias quita una vida de las que quedaban dentro, y nada más', () => {
    expect(abandonar(p, 3)).toEqual({ ...p, vidas: 2 });
    // Había perdido dos en el intento: esas no se recuperan.
    expect(abandonar(p, 1)).toEqual({ ...p, vidas: 0 });
  });

  test('la grúa se lleva la quinta parte del dinero, da tres vidas y lo lleva a casa; lo demás, como al entrar', () => {
    expect(costoGrua(p)).toBe(2469);
    expect(llamarGrua({ ...p, nodo: 'n1', vidas: 0 }, 'cruce')).toEqual({ ...p, nodo: 'cruce', vidas: 3, dinero: 9876 });
    // Cobra lo que anuncia, y nunca más de lo que hay.
    for (const dinero of [0, 1, 4, 5, 500, 110_000, 4_300_000]) {
      const antes = con({ dinero });
      expect(llamarGrua(antes, 'cruce').dinero).toBe(dinero - costoGrua(antes));
      expect(costoGrua(antes)).toBeLessThanOrEqual(dinero / 5);
    }
    expect(costoGrua(con({ dinero: 0 }))).toBe(0);
  });

  test('en cada nivel se empieza sin llaves negras; la fantasma sí va con uno', () => {
    const conLlaves = { ...p, bolsa: { ...p.bolsa, llaveN: 4 } };
    expect(jugadorDe(conLlaves).bolsa).toMatchObject({ llaveN: 0, llaveFantasma: 1, salto: 2 });
  });

  test('rendirse es perder la vida ahí mismo, también volando; con la última, es un GAME OVER', () => {
    const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'O')];
    const c = new Conductor(nivel(pistas), { ...jugadorDe(p), vidas: 1 });
    c.hastaPista('E', 1, 0).usarItem('salto', 'E');
    c.mover('', 5);
    expect(c.estado.vuelo).not.toBeNull();
    c.sim.rendirse();
    expect(c.paso().map((e) => e.tipo)).toEqual(['muerte']);
    c.sim.rendirse(); // ya la está perdiendo: no pierde otra
    c.hasta('', () => c.tipos().includes('reaparicion'), 200);
    expect(c.estado).toMatchObject({ vuelo: null, fin: null, jugador: { vidas: 0, energia: 3 } });
    c.sim.rendirse();
    c.hasta('', () => c.estado.fin !== null, 200);
    expect(c.estado.fin).toBe('gameOver');
    expect(c.tipos().filter((t) => t === 'muerte')).toHaveLength(2);
    c.sim.rendirse();
    expect(c.paso()).toEqual([]);
  });
});

describe('secretos', () => {
  const [llave, salto] = [n1.pistas.findIndex((p) => p.x === 9 && p.y === 24), n1.pistas.findIndex((p) => p.x === 6 && p.y === 17)] as [number, number];

  test('se suman los de todos los intentos, una vez cada uno, y se guardan por su casilla', () => {
    let p = anotarSecretos(nueva, n1, { secretos: [], itemsSecretos: [llave] });
    p = anotarSecretos(p, n1, { secretos: [], itemsSecretos: [llave] });
    expect(p.secretos).toEqual({ n1: ['item 9,24'] });
    expect(anotarSecretos(p, n1, { secretos: [], itemsSecretos: [] })).toBe(p);
    expect(anotarSecretos(p, n1, { secretos: [salto], itemsSecretos: [] }).secretos).toEqual({ n1: ['item 9,24', 'pista 6,17'] });
  });

  test('una partida de antes conserva los suyos: valen lo mismo y no se apuntan dos veces', () => {
    const vieja = con({ completados: ['n1'], secretos: { n1: ['9,24', '6,17'] } });
    expect(secretosDe(vieja, n1)).toEqual({ encontrados: 2, total: 2 });
    expect(anotarSecretos(vieja, n1, { secretos: [salto], itemsSecretos: [llave] })).toBe(vieja);
    expect(anotarSecretos(con({ secretos: { n1: ['9,24'] } }), n1, { secretos: [salto], itemsSecretos: [llave] }).secretos.n1).toEqual(['9,24', 'pista 6,17']);
  });

  test('si a esa casilla se le añade el otro secreto, el de antes sigue siendo el del objeto', () => {
    const dos = { ...n1, pistas: n1.pistas.map((p, i) => (i === llave ? { ...p, secreto: true as const } : p)) };
    const vieja = con({ completados: ['n1'], secretos: { n1: ['9,24'] } });
    expect(secretosDe(vieja, dos)).toEqual({ encontrados: 1, total: 3 });
    const luego = anotarSecretos(vieja, dos, { secretos: [llave], itemsSecretos: [llave] });
    expect(luego.secretos.n1).toEqual(['9,24', 'pista 9,24']);
    expect(secretosDe(luego, dos).encontrados).toBe(2);
  });

  test('cuántos hay solo se dice con el nivel completado', () => {
    const p = anotarSecretos(nueva, n1, { secretos: [], itemsSecretos: [llave] });
    expect(secretosDe(nueva, n1)).toEqual({ encontrados: 0, total: null });
    expect(secretosDe(p, n1)).toEqual({ encontrados: 1, total: null });
    expect(secretosDe(completar(p, 'n1', alAcabar), n1)).toEqual({ encontrados: 1, total: 2 });
  });

  test('si el nivel cambia, uno que ya no existe no cuenta', () => {
    expect(secretosDe(con({ completados: ['n1'], secretos: { n1: ['0,0', '9,24'] } }), n1)).toEqual({ encontrados: 1, total: 2 });
  });
});
