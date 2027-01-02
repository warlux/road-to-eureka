// Mensajes sobre el carro (plan, 5.17) y final del nivel (5.18).
import { describe, expect, test } from 'vitest';
import { FINAL, MENSAJE } from '../src/juego/ajustes.ts';
import { columnas, dineroEn, guion, listaHallados, type DatosFinal } from '../src/juego/final.ts';
import { animo, ANIMOS, BIENVENIDA, DESPEDIDA, elogio, ELOGIOS, GRUA, ofreceGrua, REPASO } from '../src/juego/frases.ts';
import { Mensajes, textoDe } from '../src/juego/mensajes.ts';
import type { ItemId } from '../src/nucleo/items.ts';
import type { PistaNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial, type Evento, type Jugador } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { eureka, nivel, pista, tunel } from './niveles.ts';

const recta = (...items: (ItemId | undefined)[]): PistaNivel[] => [
  pista(0, 0, 'E'), ...items.map((item, i) => pista(i + 1, 0, 'EO', item && { item })), pista(items.length + 1, 0, 'O'),
];
const con = (pistas: PistaNivel[], bolsa: Partial<Jugador['bolsa']> = {}, dinero = 0): Conductor => new Conductor(nivel(pistas), { ...jugadorInicial(bolsa), dinero });
const textos = (eventos: readonly Evento[]): string[] => eventos.flatMap((e) => textoDe(e)?.lineas ?? []);

describe('usar una llave donde no abre lo dice, y no la gasta', () => {
  const conTunel = [pista(0, 0, 'E'), pista(1, 0, 'EO'), ...eureka(2, 0)];

  test('llave lejos de cualquier túnel', () => {
    const c = con(conTunel, { llaveN: 1 });
    expect(textos(c.usarItem('llaveN'))).toEqual(['Necesitas un túnel']);
    expect(c.estado.jugador.bolsa.llaveN).toBe(1);
  });

  test('en la boca, sin haber llegado a su centro; en él, abre; después, ya está abierto', () => {
    const c = con(conTunel, { llaveN: 2 }).hastaPista('E', 2, 0);
    expect(textos(c.usarItem('llaveN'))).toEqual(['Entra en la boca del túnel']);
    c.hasta('E', () => c.local(2, 0).x >= 30);
    expect(textos(c.usarItem('llaveN'))).toEqual([]);
    expect(c.tipos()).toContain('tunelAbierto');
    expect(textos(c.usarItem('llaveN'))).toEqual(['Ya está abierto']);
    expect(c.estado.jugador.bolsa.llaveN).toBe(1);
  });

  test('por dentro de un túnel, también está abierto', () => {
    const c = con([pista(0, 0, 'E'), tunel(1, 0, 'tunel'), tunel(2, 0), tunel(3, 0, 'tunelSalida'), pista(4, 0, 'O')], { llaveN: 2 });
    c.hasta('E', () => c.local(1, 0).x >= 30);
    c.usarItem('llaveN');
    c.hastaPista('E', 2, 0);
    expect(textos(c.usarItem('llaveN'))).toEqual(['Ya está abierto']);
  });

  test('con solo la llave fantasma', () => {
    expect(textos(con(conTunel, { llaveFantasma: 1 }).usarItem('llaveN'))).toEqual(['Esta llave no abre aquí']);
  });
});

describe('lo que se pierde', () => {
  test.each([[0, 'Sin monedas', false], [3000, '−3.000 monedas', true], [20_000, '−5.000 monedas', true]] as const)('peaje con %i de dinero: «%s»', (dinero, texto, pierde) => {
    const c = con(recta('peaje'), {}, dinero).hastaPista('E', 2, 0);
    expect(c.eventos.map(textoDe).filter(Boolean)).toEqual([{ lineas: [texto], pierde }]);
  });

  test('ladrón: solo lo que se lleva de verdad', () => {
    const c = con(recta('moneda', 'moneda', 'peaje', 'salto', 'salto', 'tnt', 'escudo', 'llaveN', 'robaObjetos'), { sierra: 4 }).hastaPista('E', 7, 0);
    c.usarItem('tnt');
    c.hastaPista('E', 10, 0);
    // La TNT ya se ha usado, la llave normal no la toca, y del dinero queda lo que dejó el peaje.
    expect(c.eventos.find((e) => e.tipo === 'robado')).toEqual({ tipo: 'robado', dinero: 15_000, items: { salto: 2, escudo: 1 } });
    expect(textos(c.eventos.filter((e) => e.tipo === 'robado'))).toEqual(['−15.000 monedas', '−2 saltos  −1 escudo']);
    expect(c.estado.jugador.bolsa).toMatchObject({ sierra: 4, llaveN: 1, salto: 0, escudo: 0 });
  });

  test('ladrón sin nada que llevarse', () => {
    expect(textos(con(recta('robaObjetos'), { salto: 2 }, 500).hastaPista('E', 2, 0).eventos)).toEqual(['Nada que robar']);
  });
});

describe('pinchar', () => {
  test('dice lo que ha perdido y que va más lento; sin llantas, que no quedan', () => {
    const al = (llanta: number) => textoDe(con(recta('clavos'), { llanta }).hasta('E', (c) => c.tipos().includes('pinchazo')).eventos.find((e) => e.tipo === 'pinchazo')!);
    expect(al(4)).toEqual({ lineas: ['−1 llanta', 'Vas más lento'], pierde: true });
    expect(al(0)).toEqual({ lineas: ['Sin llantas'], pierde: false });
  });

  test('con el carro entero, la reparación se queda donde está, y se dice', () => {
    expect(textos(con(recta('reparacion')).hastaPista('E', 2, 0).eventos)).toEqual(['Tu carro está entero']);
  });

  test('sin que falte ninguna, una llanta se queda donde está, y se dice', () => {
    expect(textos(con(recta('llanta')).hastaPista('E', 2, 0).eventos)).toEqual(['Ya llevas 4 llantas']);
  });

  test('lo que no cabe en el maletero, también, sin decir de qué: lo dice su casilla', () => {
    const al = (item: 'salto' | 'escudo' | 'sierra' | 'tnt') => textos(con(recta(item), { [item]: 3 }).hastaPista('E', 2, 0).eventos);
    expect([al('salto'), al('escudo'), al('sierra'), al('tnt')].flat()).toEqual(Array(4).fill('Ya no cabe'));
  });
});

describe('cómo conviven', () => {
  test('uno nuevo empuja al anterior, y todos se van a su hora', () => {
    const m = new Mensajes();
    m.agregar({ lineas: ['a'], pierde: true });
    m.avanzar(100);
    m.agregar({ lineas: ['b', 'c'], pierde: true });
    expect(m.lista.map((x) => x.empuje)).toEqual([2, 0]);
    m.avanzar(MENSAJE.ms - 50);
    expect(m.lista.map((x) => x.lineas[0])).toEqual(['b']);
  });

  test('insistir con una tecla no los amontona; dos pérdidas iguales sí se ven las dos', () => {
    const m = new Mensajes();
    for (let i = 0; i < 9; i++) {
      m.agregar({ lineas: ['Necesitas un túnel'], pierde: false });
      m.avanzar(200);
    }
    expect(m.lista).toHaveLength(1);
    m.limpiar();
    for (let i = 0; i < 2; i++) m.agregar({ lineas: ['−5.000 monedas'], pierde: true });
    expect(m.lista).toHaveLength(2);
  });
});

test('lo que no se repite enseguida: una vez, y otra pasado su tiempo, aunque el primero ya se haya ido', () => {
  const m = new Mensajes();
  const noCabe = textoDe({ tipo: 'noCabe', item: 'tnt', lleva: 3 })!;
  let veces = 0;
  for (let t = 0; t < 2 * MENSAJE.noCabeCadaMs; t += 100) {
    const antes = m.lista.at(-1);
    m.agregar(noCabe);
    if (m.lista.at(-1) !== antes) veces++;
    m.avanzar(100);
  }
  expect(veces).toBe(2);
  // En otra partida se dice otra vez.
  m.limpiar();
  m.agregar(noCabe);
  expect(m.lista).toHaveLength(1);
});

describe('final del nivel', () => {
  test('cuenta lo encontrado aunque se gaste, se robe o se muera, y empieza de cero en otro intento', () => {
    const pistas = recta('salto', 'moneda', 'moneda', 'llaveFantasma', 'robaObjetos', 'muroGrande', 'muro', 'diamante');
    const c = con(pistas);
    c.hastaPista('E', 2, 0).usarItem('salto', 'E');
    c.aterrizar();
    c.hasta('E', () => c.tipos().includes('reaparicion'), 900);
    c.hastaPista('E', 9, 0);
    expect(c.estado.jugador.bolsa).toMatchObject({ salto: 0, llaveFantasma: 0 });
    expect(c.estado.hallados.salto).toBe(1);
    expect(c.estado.hallados).toMatchObject({ llaveFantasma: 1, diamante: 1 });
    expect(c.estado.hallados.moneda).toBeGreaterThan(0);
    expect(Object.keys(c.estado.hallados)).not.toContain('muro');
    expect(con(pistas).estado.hallados).toEqual({});
  });

  test('en su orden, y sin nombrar lo que no se ha encontrado', () => {
    expect(listaHallados({ tnt: 1, moneda: 2, diamante: 2, salto: 1 })).toEqual([
      { item: 'diamante', cantidad: 2 }, { item: 'moneda', cantidad: 2 }, { item: 'salto', cantidad: 1 }, { item: 'tnt', cantidad: 1 },
    ]);
    expect(listaHallados({})).toEqual([]);
  });

  test('ninguna fila se queda con un solo objeto', () => {
    for (let n = 2; n <= 9; n++) expect(n % columnas(n), String(n)).not.toBe(1 % columnas(n));
  });

  test('todo sale por orden, y con el nivel vacío no se hace esperar', () => {
    const lleno = guion({ hallados: { moneda: 3, salto: 1, tnt: 1 }, dinero: 30_000, secretos: { encontrados: 1, total: 2 } });
    const orden = [...lleno.objetos, lleno.dinero, lleno.contado, lleno.secretos, lleno.fin];
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
    const vacio = guion({ hallados: {}, dinero: 0, secretos: { encontrados: 0, total: 0 } });
    expect(vacio.fin).toBeLessThan(FINAL.empiezaMs + 1000);
    const todo = guion({ hallados: { moneda: 1, diamante: 1, salto: 1, escudo: 1, sierra: 1, tnt: 1, llanta: 1, llaveN: 1, llaveFantasma: 1 }, dinero: 1, secretos: { encontrados: 2, total: 2 } });
    expect(todo.fin).toBeLessThan(4500);
  });

  test('el dinero sube sin retroceder y acaba en la cifra exacta', () => {
    const g = guion({ hallados: {}, dinero: 123_456, secretos: { encontrados: 0, total: 0 } });
    let antes = 0;
    for (let t = 0; t <= g.contado; t += 10) {
      const ahora = dineroEn(t, g, 123_456);
      expect(ahora).toBeGreaterThanOrEqual(antes);
      antes = ahora;
    }
    expect(dineroEn(g.contado, g, 123_456)).toBe(123_456);
    expect(dineroEn(g.dinero, g, 123_456)).toBe(0);
  });
});

describe('lo que dice el mecánico', () => {
  const con = (cambios: Partial<DatosFinal> = {}): DatosFinal => ({ hallados: {}, dinero: 0, secretos: { encontrados: 1, total: 2 }, ...cambios });
  const todas = [...Object.values(ELOGIOS).flat(), ...Object.values(ANIMOS).flat(), ...Object.values(GRUA).flat()];

  test('al completar un nivel felicita, y según cómo haya ido', () => {
    for (const suerte of [0, 0.3, 0.7, 0.999, 1]) {
      expect(ELOGIOS.bien).toContain(elogio(con(), suerte));
      expect(ELOGIOS.porPoco).toContain(elogio(con({ porPoco: true }), suerte));
      expect(ELOGIOS.todosLosSecretos).toContain(elogio(con({ porPoco: true, secretos: { encontrados: 2, total: 2 } }), suerte));
      // Sin secretos no hay nada que celebrar de ellos.
      expect(ELOGIOS.bien).toContain(elogio(con({ secretos: { encontrados: 0, total: 0 } }), suerte));
    }
  });

  test('al perder anima a volver a intentarlo, y con un jefe habla de él', () => {
    for (const suerte of [0, 0.4, 0.999, 1]) {
      expect(ANIMOS.otraVez).toContain(animo(false, suerte));
      expect(ANIMOS.jefe).toContain(animo(true, suerte));
    }
  });

  test('al ofrecer la grúa, sin dinero no habla de cobrar', () => {
    for (const suerte of [0, 0.5, 1]) {
      expect(GRUA.cobra).toContain(ofreceGrua(1000, suerte));
      expect(GRUA.gratis).toContain(ofreceGrua(0, suerte));
    }
  });

  test('no dice dos veces seguidas lo mismo, y en la escuela tiene su propia despedida', () => {
    for (const anterior of todas) for (const suerte of [0, 0.5, 1]) {
      expect(elogio(con(), suerte, anterior)).not.toBe(anterior);
      expect(elogio(con({ porPoco: true }), suerte, anterior)).not.toBe(anterior);
      expect(animo(false, suerte, anterior)).not.toBe(anterior);
      expect(animo(true, suerte, anterior)).not.toBe(anterior);
      expect(ofreceGrua(500, suerte, anterior)).not.toBe(anterior);
      expect(ofreceGrua(0, suerte, anterior)).not.toBe(anterior);
    }
    expect(elogio(con({ nota: 'Adiós' }), 0)).toBe('Adiós');
  });

  test('habla como una persona: frases cortas y sin dos puntos', () => {
    for (const t of [...todas, BIENVENIDA, REPASO, DESPEDIDA]) expect(t).not.toContain(':');
    for (const t of todas) expect(t.length).toBeLessThan(65);
  });
});
