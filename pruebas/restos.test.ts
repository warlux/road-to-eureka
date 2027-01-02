// Lo que queda tras el golpe, el ladrón y el agua (plan, T5.7): qué se ve en cada momento. No hay ninguna regla nueva.
import { describe, expect, test } from 'vitest';
import { hundirse } from '../src/juego/agua.ts';
import { LADRON, ROBO } from '../src/juego/ajustes.ts';
import { dibujoDe } from '../src/juego/CapaItems.ts';
import { Mensajes } from '../src/juego/mensajes.ts';
import { Asomo, restoDe } from '../src/juego/restos.ts';
import { botinDe, llegaEn, momentoDelRobo, poseDelRobo, saleEn, textoDelRobo, type Robado } from '../src/juego/robo.ts';
import { MUERTE_MS, PASILLO } from '../src/nucleo/constantes.ts';
import { esDanino, ITEMS, seGana, type ItemId } from '../src/nucleo/items.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { VEHICULO_V1 } from '../src/nucleo/vehiculos.ts';
import { Conductor } from './conductor.ts';
import { nivel, pista } from './niveles.ts';

const DANINOS = (Object.keys(ITEMS) as ItemId[]).filter(esDanino);

/** Un pasillo de ida por la zona 1, con el item en (1, 0), y la vuelta por la zona 2. */
const anillo = (item: ItemId) =>
  nivel([
    pista(0, 0, 'ES'), pista(1, 0, 'EO', { item }), pista(2, 0, 'EO'), pista(3, 0, 'OS'),
    ...[0, 1, 2, 3].map((x) => pista(x, 1, x === 0 ? 'NE' : x === 3 ? 'NO' : 'EO', { bloque: '2' })),
  ]);
const conVida = () => ({ ...jugadorInicial({ sierra: 2, llanta: 3 }, { ...VEHICULO_V1, energiaMax: 12 }), energia: 9, dinero: 90_000 });
const tocar = (item: ItemId) => {
  const c = new Conductor(anillo(item), conVida());
  return c.hasta('E', () => c.estado.itemsGastados[1] !== undefined);
};
const enCentro = (c: Conductor, x: number, y: number, lados: string) => c.hasta(lados, () => Math.abs(c.local(x, y).x - 40) < 4 && Math.abs(c.local(x, y).y - 40) < 4);

describe('restos', () => {
  test('todo lo que daña deja el suyo, también lo que rompe la sierra', () => {
    expect(DANINOS).toEqual(['bomba', 'muro', 'muroGrande', 'clavos', 'peaje', 'robaObjetos']);
    for (const item of DANINOS) {
      const c = tocar(item);
      expect(restoDe(c.nivel.pistas, c.estado, 1), item).not.toBeNull();
      if (!ITEMS[item].sierraLoDestruye) continue;

      const s = new Conductor(anillo(item), conVida());
      s.hasta('E', () => s.local(0, 0).x > 72).usarItem('sierra', 'E');
      s.hasta('E', () => s.estado.itemsGastados[1] !== undefined);
      expect(s.estado.itemsGastados[1], item).toBe('destruido');
      expect(restoDe(s.nivel.pistas, s.estado, 1), item).not.toBeNull();
      expect(dibujoDe(s.nivel.pistas, s.estado, 1), item).toBeNull();
    }
  });

  test('lo que se recoge no deja nada, ni al cogerlo ni al usarlo, y sin tocar tampoco hay restos', () => {
    for (const item of (Object.keys(ITEMS) as ItemId[]).filter(seGana)) expect(restoDe(anillo(item).pistas, tocar(item).estado, 1), item).toBeNull();
    const conTnt = tocar('tnt');
    conTnt.usarItem('tnt');
    conTnt.mover('', 400);
    expect(conTnt.tipos()).toContain('explosion');
    expect(conTnt.nivel.pistas.map((_, i) => restoDe(conTnt.nivel.pistas, conTnt.estado, i)).filter(Boolean)).toEqual([]);
    const c = new Conductor(anillo('clavos'));
    expect(restoDe(c.nivel.pistas, c.estado, 1)).toBeNull();
    expect(dibujoDe(c.nivel.pistas, c.estado, 1)).toBe('clavos');
  });

  test('un peaje cruza siempre el camino: en uno de norte a sur va tumbado, también ya pagado', () => {
    const c = new Conductor(nivel([pista(0, 0, 'S'), pista(0, 1, 'NS', { item: 'peaje' }), pista(0, 2, 'N')]), conVida());
    expect(dibujoDe(c.nivel.pistas, c.estado, 1)).toBe('peaje-V');
    c.hasta('S', () => c.estado.itemsGastados[1] !== undefined);
    expect(dibujoDe(c.nivel.pistas, c.estado, 1)).toBe('peajePagado-V');
  });

  test('las púas usadas dejan de verse, y el peaje pagado conserva sus postes', () => {
    const [clavos, peaje] = [tocar('clavos'), tocar('peaje')];
    expect(dibujoDe(clavos.nivel.pistas, clavos.estado, 1)).toBeNull();
    expect(dibujoDe(peaje.nivel.pistas, peaje.estado, 1)).toBe('peajePagado');
  });

  test.each(['clavos', 'peaje', 'bomba'] as const)('%s: el resto sigue al irse de la zona, y al volver solo se va el de lo que se rearma', (item) => {
    const c = tocar(item);
    c.mover('', 30);
    enCentro(c, 3, 0, 'E');
    enCentro(c, 3, 1, 'S');
    expect(c.estado.bloqueActivo).toBe('2');
    expect(restoDe(c.nivel.pistas, c.estado, 1)).not.toBeNull();
    enCentro(c, 0, 1, 'O');
    c.hasta('N', () => c.estado.bloqueActivo === '1');
    expect(restoDe(c.nivel.pistas, c.estado, 1) === null).toBe(ITEMS[item].permanente);
    expect(dibujoDe(c.nivel.pistas, c.estado, 1)).toBe(ITEMS[item].permanente ? item : null);
  });

  test('no delata nada en una zona sin descubrir', () => {
    const c = tocar('bomba');
    expect(restoDe(c.nivel.pistas, { ...c.estado, descubiertos: [] }, 1)).toBeNull();
  });

});

describe('púas que se recogen y vuelven a salir', () => {
  const pasar = (a: Asomo, ms: number): number[] => {
    const altos: number[] = [];
    for (let t = 0; t < ms; t += 10) {
      a.avanzar(10);
      altos.push(a.de(1));
    }
    return altos;
  };

  test('al empezar no se anima nada', () => {
    const a = new Asomo();
    expect(a.poner(1, true, 100)).toBe(false);
    expect([a.de(1), a.enMarcha]).toEqual([1, []]);
  });

  test('usadas, se hunden del todo; rearmadas, avisan una vez, esperan su turno y salen', () => {
    const a = new Asomo();
    a.poner(1, true, 0);
    expect(a.poner(1, false, 50)).toBe(false);
    expect(a.enMarcha).toEqual([1]);
    const baja = pasar(a, 600);
    expect(baja[3]).toBe(1); // todavía pinchan
    expect(baja).toEqual([...baja].sort((x, y) => y - x));
    expect([a.de(1), a.enMarcha]).toEqual([0, []]);

    expect(a.poner(1, true, 80)).toBe(true);
    expect(a.poner(1, true, 80)).toBe(false);
    const sube = pasar(a, 600);
    expect(sube[6]).toBe(0);
    expect(Math.max(...sube)).toBeGreaterThan(1); // se pasan un poco
    expect([a.de(1), a.enMarcha]).toEqual([1, []]);
  });
});

describe('ladrón', () => {
  const robado = (dinero: number, items: Robado['items'] = {}): Robado => ({ tipo: 'robado', dinero, items });
  const todo = robado(1_230_000, { salto: 5, escudo: 4, sierra: 3, tnt: 9, llaveFantasma: 1 });

  test('de cada cosa que se lleva dice cuánto, una vez', () => {
    expect(botinDe(robado(20_000, { salto: 2 }))).toEqual([
      { item: 'moneda', texto: '−20.000' }, { item: 'moneda', texto: '' }, { item: 'moneda', texto: '' },
      { item: 'salto', texto: '−2' }, { item: 'salto', texto: '' },
    ]);
    const textos = botinDe(todo).filter((p) => p.texto);
    expect(textos.map((p) => p.item)).toEqual(['moneda', 'salto', 'escudo', 'sierra', 'tnt', 'llaveFantasma']);
    expect(textos.map((p) => p.texto)).toEqual(['−1.230.000', '−5', '−4', '−3', '−9', '−1']);
    expect(botinDe(todo).length).toBeLessThanOrEqual(9);
    expect(botinDe(robado(0))).toEqual([]);
  });

  test('se lo traga todo antes de huir, y lo perdido se lee después', () => {
    for (let total = 1; total <= 9; total++) {
      expect(saleEn(0, total)).toBeGreaterThanOrEqual(ROBO.saltaMs);
      expect(llegaEn(total - 1, total)).toBeLessThan(ROBO.huyeMs - 200);
      expect(textoDelRobo(total)).toBeGreaterThanOrEqual(llegaEn(total - 1, total));
    }
  });

  test.each([[5, false], [5, true], [0, false], [0, true]])('con %i piezas (movimiento reducido: %s) empieza en su sitio, va sin saltos y acaba desapareciendo', (piezas, quieto) => {
    const poses = Array.from({ length: 200 }, (_, n) => poseDelRobo((n * 1000) / 60, piezas, quieto));
    expect(poses[0]).toMatchObject({ encima: 0, ancho: expect.closeTo(1), alto: expect.closeTo(1), huye: 0, opacidad: 1, acabado: false });
    const fin = poses.findIndex((p) => p.acabado);
    expect(fin).toBeGreaterThan((momentoDelRobo(piezas) * 60) / 1000); // sigue a la vista cuando el juego continúa
    expect(poses[fin - 1]!.opacidad).toBeLessThan(0.2);
    for (let i = 1; i < fin; i++) {
      expect(Math.abs(poses[i]!.ancho - poses[i - 1]!.ancho)).toBeLessThan((i * 1000) / 60 < ROBO.saltaMs + 17 ? 0.7 : 0.35);
      expect(Object.values(poses[i]!).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true);
    }
    if (quieto) expect(Math.max(...poses.slice(0, fin).map((p) => p.huye))).toBe(0);
  });

  test('un mensaje puede esperar a que se le vea', () => {
    const m = new Mensajes();
    m.agregar({ lineas: ['−1 salto'], pierde: true }, 500);
    expect(m.lista[0]!.t).toBe(-500);
    m.avanzar(1900);
    expect(m.lista).toHaveLength(1);
    m.avanzar(200);
    expect(m.lista).toHaveLength(0);
  });
});

describe('caer al agua', () => {
  test.each([false, true])('cae al centro, flota y desaparece antes de que acabe la muerte (movimiento reducido: %s)', (quieto) => {
    expect(hundirse(0, quieto)).toMatchObject({ alCentro: 0, escala: 1, opacidad: 1, hundido: 0 });
    expect(hundirse(600, quieto)).toMatchObject({ alCentro: 1, opacidad: 1 });
    expect(hundirse(1200, quieto).opacidad).toBeLessThan(0.8);
    expect(hundirse(MUERTE_MS, quieto).opacidad).toBe(0);
    expect(hundirse(1500, quieto).hundido).toBe(1);
    if (quieto) for (let t = 0; t < MUERTE_MS; t += 50) expect(hundirse(t, true).giro).toBe(0);
  });
});

test('el ladrón cabe en la pista mientras espera, también al acecho', () => {
  // Lo que ocupan sus fotogramas con el manto agitado, medidos desde el centro de la imagen.
  const manto = { x: [-37.25, 43.75], y: [-34.75, 32] } as const;
  const crece = 1 + LADRON.acecha;
  for (const borde of manto.x) expect(Math.abs(borde - LADRON.centro.x) * LADRON.ancho * crece).toBeLessThan(PASILLO / 2);
  for (const borde of manto.y) expect(Math.abs(borde - LADRON.centro.y) * LADRON.alto * crece).toBeLessThan(PASILLO / 2);
  // Y es algo menos ancho que en el dibujo.
  expect(LADRON.ancho).toBeLessThan(LADRON.alto);
});
