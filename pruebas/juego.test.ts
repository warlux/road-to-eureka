// Partes de la vista que no necesitan Phaser.
import { describe, expect, test } from 'vitest';
import { describirPista } from '../src/nucleo/descripcion.ts';
import { indexar } from '../src/nucleo/nivel.ts';
import { areaDeJuego } from '../src/juego/ajustes.ts';
import { Bucle } from '../src/juego/bucle.ts';
import { claridad, estadoPista, jefeALaVista } from '../src/juego/vision.ts';
import { resumenMapa } from '../src/nucleo/mapa.ts';
import { menuAbandonar, menuGameOver, menuGrua, menuTerminar, pantallaSegun, siguientePantalla, type Aviso, type Pantalla } from '../src/juego/pantallas.ts';
import { resumenHud, textoDinero } from '../src/juego/resumenHud.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Conductor } from './conductor.ts';
import { nivel, original, pista, tunel } from './niveles.ts';

describe('bucle de paso fijo', () => {
  test('C9: da 60 pasos por segundo con cualquier frecuencia de pantalla', () => {
    for (const hz of [30, 60, 75, 144, 240]) {
      const bucle = new Bucle();
      let pasos = 0;
      for (let i = 0; i < hz * 10; i++) pasos += bucle.avanzar(1000 / hz);
      expect(Math.abs(pasos - 600)).toBeLessThanOrEqual(1);
      expect(bucle.alfa).toBeGreaterThanOrEqual(0);
      expect(bucle.alfa).toBeLessThan(1);
    }
  });

  test('tras una pausa larga no hay avalancha', () => {
    expect(new Bucle().avanzar(60_000)).toBeLessThanOrEqual(6);
  });
});

describe('vista fija', () => {
  test.each([
    [1280, 720, 144],
    [1920, 1080, 216],
    [2560, 1080, 216],
    [850, 890, 154],
    [980, 890, 178], // la ventana del autor
    [400, 1200, 72],
  ])('en una ventana de %i × %i, la casilla mide %i px y el área está centrada', (ancho, alto, lado) => {
    const area = areaDeJuego(ancho, alto);

    expect(area).toMatchObject({ lado, ancho: 5.5 * lado, alto: 5 * lado });
    expect(Math.abs(ancho - area.ancho - 2 * area.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(alto - area.alto - 2 * area.y)).toBeLessThanOrEqual(1);
  });

  test('siempre son 5,5 × 5 casillas de px enteros, tan grandes como quepan', () => {
    for (let ancho = 200; ancho < 2600; ancho += 37) {
      for (let alto = 200; alto < 1500; alto += 41) {
        const area = areaDeJuego(ancho, alto);
        expect(Object.values(area).every(Number.isInteger)).toBe(true);
        expect([area.ancho / area.lado, area.alto / area.lado]).toEqual([5.5, 5]);
        expect(area.x + area.ancho <= ancho && area.y + area.alto <= alto).toBe(true);
        expect(5.5 * (area.lado + 2) > ancho || 5 * (area.lado + 2) > alto).toBe(true);
      }
    }
  });
});

test('texto de una casilla', () => {
  const n1 = original('n1');
  const en = (x: number, y: number) => describirPista(n1.pistas[indexar(n1.pistas)(x, y)!]!);

  expect(en(6, 19)).toBe('G20 · zona 25 · rampa norte');
  expect(en(17, 34)).toBe('R35 · zona 13 · puente horizontal');
  expect(en(11, 19)).toBe('L20 · zona 34 · pista · solo entrar: sur y oeste · llaveN');
  expect(describirPista(tunel(3, 4))).toBe('D5 · zona 1 · túnel');
});

describe('lo que se ve de cada pista', () => {
  test('una flecha hacia otro bloque: antes, durante y después de cruzarla', () => {
    const pistas = [pista(0, 0, 'EO'), pista(1, 0, 'NEO', { bloque: '2', flechas: ['O'] }), pista(1, -1, 'S', { bloque: '2' })];
    const c = new Conductor(nivel(pistas));
    const ver = (i: number) => estadoPista(pistas, indexar(pistas), c.estado, i);

    expect(ver(0).centro).toBe('activo');
    expect(ver(1)).toMatchObject({ centro: 'oculto', brazos: { O: 'activo', N: 'oculto', E: 'oculto' } });

    c.hasta('E', () => c.estado.fase === 'entrando');
    expect(ver(0).centro).toBe('descubierto');
    expect(ver(1)).toMatchObject({ centro: 'oculto', brazos: { O: 'descubierto', E: 'oculto' } });

    c.hasta('E', () => c.estado.fase === 'activo');
    expect(ver(1)).toMatchObject({ centro: 'activo', brazos: { O: 'descubierto', N: 'activo', E: 'activo' } });
  });

  test('el brazo de entrada desde un bloque sin descubrir se ve apagado', () => {
    const pistas = [pista(0, 0, 'EO', { flechas: ['O'] }), pista(-1, 0, 'E', { bloque: '2' })];
    const c = new Conductor(nivel(pistas));
    const ver = (i: number) => estadoPista(pistas, indexar(pistas), c.estado, i);

    expect(ver(0)).toMatchObject({ centro: 'activo', brazos: { O: 'descubierto', E: 'activo' } });
    expect(ver(1).centro).toBe('oculto');
  });

  test('una flecha del mismo bloque o que no da a nada va con su pista', () => {
    const pistas = [pista(0, 0, 'EO', { flechas: ['O'] }), pista(1, 0, 'EO', { flechas: ['O'] })];
    const c = new Conductor(nivel(pistas));

    for (const i of [0, 1]) expect(estadoPista(pistas, indexar(pistas), c.estado, i).brazos.O).toBe('activo');
  });

  test('un puente se enciende entero: al cruzarlo, ningún brazo cambia de color', () => {
    const pistas = [pista(0, 0, 'EO'), pista(1, 0, 'NSEO', { tipo: 'puente', tablero: 'H' })];
    const c = new Conductor(nivel(pistas));
    const ver = () => estadoPista(pistas, indexar(pistas), c.estado, 1);
    expect(ver().brazos).toEqual({ N: 'activo', S: 'activo', E: 'activo', O: 'activo' });

    c.hastaPista('E', 1, 0);
    expect(c.estado.ejePuente).toBe('H');
    expect(ver()).toEqual({ centro: 'activo', brazos: { N: 'activo', S: 'activo', E: 'activo', O: 'activo' } });
  });
});

describe('HUD', () => {
  test('todos los contadores cambian al recoger y al usar', () => {
    const items = ['moneda', 'salto', 'escudo', 'sierra', 'tnt', 'llanta', 'llaveN', 'llaveFantasma'] as const;
    const pistas = [
      pista(0, 0, 'E'),
      ...items.map((item, i) => pista(i + 1, 0, 'EO', { item })),
      pista(9, 0, 'EO', { item: 'muro' }),
      pista(10, 0, 'EO', { item: 'clavos' }),
      tunel(11, 0, 'tunel'),
      tunel(12, 0),
      tunel(13, 0, 'tunelSalida'),
    ];
    const c = new Conductor(nivel(pistas), { ...jugadorInicial(), dinero: 500 });
    const cantidades = () => Object.fromEntries(resumenHud(c.estado).items.map((i) => [i.item, i.cantidad]));
    expect(resumenHud(c.estado)).toMatchObject({ vidas: 3, energia: 3, energiaMax: 3, dinero: 500, llantas: 4, cojo: false, elegido: null });
    expect(cantidades()).toEqual({ salto: 0, escudo: 0, sierra: 0, tnt: 0, llaveN: 0 });
    expect(resumenHud(c.estado).fantasmas).toBeNull();

    c.hastaPista('E', 9, 0);
    expect(resumenHud(c.estado)).toMatchObject({ dinero: 10_500, llantas: 4, cojo: false, fantasmas: 1 });
    expect(cantidades()).toEqual({ salto: 1, escudo: 1, sierra: 1, tnt: 1, llaveN: 1 });

    c.usarItem('escudo');
    expect(resumenHud(c.estado)).toMatchObject({ escudoActivo: true, elegido: null });
    expect(cantidades()).toMatchObject({ escudo: 0 });
    c.hastaPista('E', 11, 0);
    expect(resumenHud(c.estado)).toMatchObject({ escudoActivo: false, energia: 3, llantas: 3, cojo: true });
    c.hasta('E', () => c.local(11, 0).x >= 30);
    for (const item of ['llaveN', 'sierra', 'salto'] as const) c.usarItem(item, 'O');
    expect(cantidades()).toEqual({ salto: 0, escudo: 0, sierra: 0, tnt: 1, llaveN: 0 });
    expect(resumenHud(c.estado).fantasmas).toBe(1);
  });

  test('dice de qué no cabe más: nunca de las llaves', () => {
    const llenos = (jugador: ReturnType<typeof jugadorInicial>) => resumenHud(new Conductor(nivel([pista(0, 0, 'E'), pista(1, 0, 'O')]), jugador).estado).items.filter((i) => i.lleno).map((i) => i.item);
    expect(llenos(jugadorInicial({ salto: 2, escudo: 3, tnt: 4, llaveN: 9 }))).toEqual(['escudo', 'tnt']);
    const sinLimite = jugadorInicial({ tnt: 99 });
    expect(llenos({ ...sinLimite, vehiculo: { ...sinLimite.vehiculo, maletero: Infinity } })).toEqual([]);
  });

  test('el dinero lleva puntos de millar', () => {
    expect([0, 500, 5000, 110_000, 1_000_000].map(textoDinero)).toEqual(['0', '500', '5.000', '110.000', '1.000.000']);
  });
});

describe('pantallas', () => {
  test('Escape abre y cierra la pausa; perder el foco solo la abre', () => {
    expect(siguientePantalla('juego', 'pausa')).toBe('pausa');
    expect(siguientePantalla('pausa', 'pausa')).toBe('juego');
    expect(siguientePantalla('juego', 'sinFoco')).toBe('pausa');
    expect(siguientePantalla('pausa', 'sinFoco')).toBe('pausa');
  });

  test('M abre el mapa y lo cierra, igual que Escape', () => {
    expect(siguientePantalla('juego', 'mapa')).toBe('mapa');
    expect(siguientePantalla('mapa', 'mapa')).toBe('juego');
    expect(siguientePantalla('mapa', 'pausa')).toBe('juego');
    expect(siguientePantalla('mapa', 'sinFoco')).toBe('mapa'); // ya está en pausa
    expect(siguientePantalla('pausa', 'mapa')).toBe('pausa');
  });

  test('L4: de un final solo se sale empezando otra partida', () => {
    for (const fin of ['gameOver', 'nivelCompleto'] as const) {
      expect(pantallaSegun('juego', fin)).toBe(fin);
      for (const aviso of ['pausa', 'mapa', 'sinFoco'] satisfies Aviso[]) expect(siguientePantalla(fin, aviso)).toBe(fin);
      expect(pantallaSegun(fin, null)).toBe('juego');
    }
  });

  test('L4: GAME OVER ofrece reintentar y volver al menú, y las dos se pueden elegir', () => {
    const elegidas: string[] = [];
    const { opciones } = menuGameOver({ reintentar: () => elegidas.push('reintentar'), volverAlMenu: () => elegidas.push('menú') });
    for (const { accion } of opciones) accion!();

    expect(opciones.map((o) => o.texto)).toEqual(['Reintentar', 'Volver al menú']);
    expect(elegidas).toEqual(['reintentar', 'menú']);
  });

  test('antes de dejar el nivel a medias se dice lo que cuesta, y cuántas vidas quedarán', () => {
    const lineas = (que: 'reiniciar' | 'salir', vidas: number) => menuAbandonar(que, vidas, { seguir: () => {}, dejar: () => {} }).lineas!.join(' ');
    expect(lineas('reiniciar', 3)).toBe('Te cuesta una vida. Te quedarán 2.');
    expect(lineas('reiniciar', 2)).toBe('Te cuesta una vida. Te quedará 1.');
    expect(lineas('reiniciar', 1)).toBe('Te cuesta una vida. Te quedarás con la última.');
    expect(lineas('reiniciar', 0)).toBe('Es tu última vida.');
    expect(lineas('salir', 3)).toBe('Pierdes lo de este intento y una vida. Te quedarán 2.');
    expect(lineas('salir', 0)).toBe('Es tu última vida.');
    // Con la última, el botón que se la lleva lo dice.
    const notas = (que: 'reiniciar' | 'salir', vidas: number) => menuAbandonar(que, vidas, { seguir: () => {}, dejar: () => {} }).opciones.map((o) => o.nota);
    for (const que of ['reiniciar', 'salir'] as const) expect([notas(que, 0), notas(que, 1)]).toEqual([[undefined, 'GAME OVER'], [undefined, undefined]]);
    // Lo primero que sale elegido es no perder nada.
    for (const que of ['reiniciar', 'salir'] as const) expect(menuAbandonar(que, 1, { seguir: () => {}, dejar: () => {} }).opciones.map((o) => [o.texto, o.tono])).toEqual([['Seguir jugando', undefined], [que === 'salir' ? 'Salir al mapa' : 'Reiniciar', 'peligro']]);
  });

  test('en el GAME OVER, continuar dice lo que cobra la grúa antes de elegirlo, y terminar la partida pide confirmación', () => {
    const hecho: string[] = [];
    const grua = (cobra: number) => menuGrua(cobra, { llamar: () => hecho.push('grúa'), terminar: () => hecho.push('preguntar') });
    expect(grua(24_000).opciones.map((o) => [o.texto, o.detalle])).toEqual([['Continuar', '24.000 monedas'], ['Terminar la partida', undefined]]);
    expect(grua(0).opciones[0]).toEqual({ texto: 'Continuar', icono: 'grua', tono: 'principal', accion: expect.any(Function) });
    for (const { accion } of grua(0).opciones) accion!();
    const seguro = menuTerminar({ volver: () => hecho.push('volver'), terminar: () => hecho.push('borrar') });
    for (const { accion } of seguro.opciones) accion!();
    expect(hecho).toEqual(['grúa', 'preguntar', 'volver', 'borrar']);
    expect(seguro.opciones[0]!.vuelve).toBe(true);
  });

  test('mientras se juega, la pantalla abierta se conserva', () => {
    for (const p of ['juego', 'pausa', 'mapa'] satisfies Pantalla[]) expect(pantallaSegun(p, null)).toBe(p);
  });
});

test('L5: reiniciar deja el nivel como nuevo y la bolsa como al entrar', () => {
  const n1 = original('n1');
  const jugador = { ...jugadorInicial({ salto: 1, sierra: 1, escudo: 1 }), dinero: 700 };
  const nuevo = JSON.stringify(new Conductor(n1, jugador).estado);
  const c = new Conductor(n1, jugador);
  for (const lados of ['N', 'O', 'N', 'E', 'N', 'O', 'S']) {
    c.usarItem('escudo');
    c.usarItem('sierra');
    c.usarItem('salto');
    c.mover(lados, 90);
  }
  expect(JSON.stringify(c.estado)).not.toBe(nuevo);

  // Es lo que hace `EscenaNivel.empezar`: otra simulación con el mismo jugador.
  expect(JSON.stringify(new Conductor(n1, jugador).estado)).toBe(nuevo);
});

describe('lo que se ve del combate sin delatar pistas ocultas', () => {
  // El bloque 2 está sin descubrir; en (0, 3) no hay nada.
  const pistas = [pista(0, 0, 'E'), pista(1, 0, 'EO'), pista(2, 0, 'EO', { bloque: '2' }), pista(3, 0, 'O', { bloque: '2', item: 'jefe1' })];
  const c = new Conductor(nivel(pistas));
  const lejos = { x: -9, y: -9 };

  test('un disparo se ve según lo lejos que esté de lo descubierto, haya debajo una pista oculta o césped', () => {
    const ver = (x: number, y: number, carro = lejos) => claridad(c.laberinto, c.estado, x, y, carro);
    expect(ver(1.5, 0.5)).toBe(1);
    expect(ver(2.9, 0.5)).toBe(1);
    expect(ver(3.6, 0.5)).toBe(0);
    for (const d of [0.2, 0.9, 1.1, 1.3, 1.6]) expect(ver(2 + d, 0.5)).toBeCloseTo(ver(0.5, 1 + d)); // oculta y césped, igual
    expect(ver(3.6, 0.5, { x: 3.4, y: 0.5 })).toBe(1); // junto al carro, siempre
  });

  test('un jefe solo se ve si toca una pista descubierta o está a punto de tocar al carro', () => {
    const ver = (x: number, carro = c.estado.carro) => jefeALaVista(c.laberinto, { ...c.estado, carro }, { x, y: 30, w: 40, h: 40 });
    expect([330, 230, 200].map((x) => ver(x))).toEqual([false, false, false]);
    expect([199, 130].map((x) => ver(x))).toEqual([true, true]);
    expect(ver(230, { ...c.estado.carro, x: 195 })).toBe(true);
  });

  test('el minimapa no dice nada de jefes, proyectiles ni llaves sueltas', () => {
    expect(JSON.stringify(resumenMapa(c.laberinto, c.estado))).not.toMatch(/jefe|proyectil|suelto|llave/i);
  });
});
