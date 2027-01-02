// La primera visita a una tienda o a un taller (etapa 2, sección 4): cómo abre y que solo pase una vez.
import { describe, expect, test } from 'vitest';
import { escribirPartida, leerPartida } from '../src/juego/guardado.ts';
import { inauguracion, OBRA, obra } from '../src/juego/inauguracion.ts';
import { MUNDO_DEV } from '../src/juego/niveles.ts';
import { partidaNueva, visitar } from '../src/nucleo/partida.ts';
import { ABIERTA, CERRADA } from '../src/pintor/casa.ts';
import { CATALOGO, duracion } from '../src/sonido/catalogo.ts';

/** Cada fotograma, hasta que acaba. */
function entera(atiende: boolean) {
  const momentos = [];
  for (let t = 0; t < 5000; t += 1000 / 60) {
    momentos.push(inauguracion(t, atiende));
    if (momentos.at(-1)!.acaba) return momentos;
  }
  throw new Error('no acaba');
}

describe.each([['con quien atienda', true], ['el taller, en el que no sale nadie', false]] as const)('abrir: %s', (_, atiende) => {
  const momentos = entera(atiende);

  test('empieza cerrada, acaba abierta y dura menos de dos segundos', () => {
    expect(momentos[0]!.casa).toEqual(CERRADA);
    expect(momentos.at(-1)!.casa).toEqual(ABIERTA);
    expect((momentos.length * 1000) / 60).toBeLessThan(2000);
  });

  test('las luces se encienden con la puerta ya arriba', () => {
    for (const { casa: { puerta, luz } } of momentos) {
      if (luz > 0) expect(puerta).toBeGreaterThan(0.9);
      expect(puerta).toBeGreaterThanOrEqual(0);
      expect(puerta).toBeLessThan(1.1);
    }
  });

  test('no se corta nada a medias: el polvo y el brillo ya se han ido', () => {
    expect(momentos.some((m) => m.polvo !== null) && momentos.some((m) => m.brillo !== null)).toBe(true);
    for (const cual of ['polvo', 'brillo'] as const) expect(momentos.at(-1)![cual] ?? 1, cual).toBeGreaterThan(0.9);
  });

  test('sale de la puerta, abierta, y llega a su sitio', () => {
    const pasos = momentos.flatMap(({ sale, casa }) => (sale === null ? [] : [{ sale, puerta: casa.puerta }]));
    if (!atiende) return expect(pasos).toEqual([]);
    expect(pasos[0]!.sale).toBeLessThan(0.05);
    expect(pasos.at(-1)!.sale).toBe(1);
    for (const { puerta } of pasos) expect(puerta).toBe(1);
  });
});

test('en la escuela, el poste del taller sale cuando la vista ya ha llegado, y se queda un rato a la vista', () => {
  const momentos = [];
  for (let t = 0; !momentos.at(-1)?.acaba; t += 1000 / 60) momentos.push({ t, ...obra(t) });
  for (const { t, poste } of momentos) {
    if (t < OBRA.vaMs) expect(poste, `${t}`).toBe(0);
    if (t > OBRA.vaMs + OBRA.clavaMs) expect(poste, `${t}`).toBe(1);
    expect(poste).toBeGreaterThanOrEqual(0);
    expect(poste).toBeLessThan(1.2);
  }
  expect(momentos.at(-1)).toMatchObject({ polvo: null, brillo: null });
  expect(momentos.at(-1)!.t).toBeLessThan(3000);
  // El mecánico habla con el poste ya clavado y brillando, y antes de que la vista se vaya.
  expect(OBRA.hablaMs).toBeGreaterThan(OBRA.vaMs + OBRA.clavaMs + 800);
  expect(OBRA.hablaMs).toBeLessThan(OBRA.vaMs + OBRA.clavaMs + OBRA.miraMs);
  expect(duracion(CATALOGO.ponTaller)).toBeLessThan(OBRA.clavaMs + OBRA.miraMs);
});

test('solo se abre la primera vez, y se recuerda al guardar', () => {
  const nueva = partidaNueva('cruce');
  expect(nueva.visitados).toEqual([]);
  const una = visitar(nueva, 'items');
  expect(una.visitados).toEqual(['items']);
  expect(visitar(una, 'items')).toBe(una);
  const dos = visitar(una, 'coches');
  expect(leerPartida(escribirPartida(dos), MUNDO_DEV)).toEqual({ estado: 'valida', partida: dos });
});

test('en una partida guardada antes de que hubiera puertas, están cerradas', () => {
  const { visitados: _, ...antigua } = JSON.parse(escribirPartida(partidaNueva('cruce')));
  expect(leerPartida(JSON.stringify(antigua), MUNDO_DEV)).toMatchObject({ estado: 'valida', partida: { visitados: [] } });
  expect(leerPartida(JSON.stringify({ ...antigua, visitados: [3] }), MUNDO_DEV)).toEqual({ estado: 'ilegible' });
});

test('su sonido acompaña a la animación, sin durar más que ella', () => {
  expect(duracion(CATALOGO.abreTienda)).toBeLessThan((entera(true).length * 1000) / 60);
});
